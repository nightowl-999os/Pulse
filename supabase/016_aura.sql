-- =========================================================================
-- Pulse Aura: the paid membership.
--   • Aura ring + badge (everyone sees it)
--   • Message effects (confetti, fireworks, hearts, screen shake)
--   • Ghost mode (hide read receipts, typing and online status)
--   • Scheduled messages + edit any message any time
--   • Moments Pro (48-hour moments, pinned moments, rewatch counts)
--   • Exclusive chat themes
-- Run AFTER 001–015 (SQL Editor → New query → paste all of this → Run).
-- =========================================================================

-- ---------- 1. MEMBERSHIP ----------
-- Only the server sets this (from Google Play purchases, through the "aura" Edge Function).
-- The app can't write it: profiles updates are limited to specific columns.
alter table public.profiles add column if not exists aura_until timestamptz;

create or replace function public.is_aura(p_uid uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select coalesce((select p.aura_until > now() from public.profiles p where p.id = p_uid), false);
$$;
grant execute on function public.is_aura(uuid) to authenticated;

-- ---------- 2. GHOST MODE (private settings) ----------
create table if not exists public.aura_settings (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  ghost_receipts boolean not null default false,
  ghost_typing boolean not null default false,
  ghost_online boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.aura_settings enable row level security;

drop policy if exists "See your own Aura settings" on public.aura_settings;
create policy "See your own Aura settings" on public.aura_settings
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Create your own Aura settings" on public.aura_settings;
create policy "Create your own Aura settings" on public.aura_settings
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Change your own Aura settings" on public.aura_settings;
create policy "Change your own Aura settings" on public.aura_settings
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Your real "read up to" time, kept private. chat_members.last_read_at is what others see
-- (the blue ✓✓); with ghost read receipts on, only this private one moves.
create table if not exists public.read_state (
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);
alter table public.read_state enable row level security;
drop policy if exists "See your own read state" on public.read_state;
create policy "See your own read state" on public.read_state
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.ghost_receipts_on(p_uid uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select public.is_aura(p_uid)
     and coalesce((select s.ghost_receipts from public.aura_settings s where s.user_id = p_uid), false);
$$;

create or replace function public.mark_read(p_chat uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(p_chat) then return; end if;
  insert into public.read_state (chat_id, user_id, seen_at) values (p_chat, auth.uid(), now())
    on conflict (chat_id, user_id) do update set seen_at = excluded.seen_at;
  if not public.ghost_receipts_on(auth.uid()) then
    update public.chat_members set last_read_at = now()
    where chat_id = p_chat and user_id = auth.uid();
  end if;
end;
$$;

-- Chat list: unread counts now use your private read time too (same columns as before).
create or replace function public.get_my_chats()
returns table (
  chat_id uuid,
  is_group boolean,
  group_name text,
  group_photo text,
  member_count bigint,
  president_id uuid,
  other_id uuid,
  other_username text,
  other_display_name text,
  other_avatar_url text,
  other_last_seen timestamptz,
  other_last_read timestamptz,
  other_mood text,
  other_mood_until timestamptz,
  other_free_until timestamptz,
  other_badge text,
  last_message_at timestamptz,
  last_message_preview text,
  last_message_sender uuid,
  unread_count bigint,
  streak integer
)
language sql security definer set search_path = '' stable as $$
  select
    c.id, c.is_group, c.name, c.photo_url,
    (select count(*) from public.chat_members x where x.chat_id = c.id),
    c.president_id,
    p.id, p.username, p.display_name, p.avatar_url, p.last_seen, o.last_read_at,
    p.mood, p.mood_until, p.free_until, p.badge,
    c.last_message_at, c.last_message_preview, c.last_message_sender,
    (select count(*) from public.messages m
       where m.chat_id = c.id and m.sender_id <> me.user_id
         and m.created_at > greatest(me.last_read_at, coalesce(rs.seen_at, me.last_read_at))),
    case when c.is_group then null else (select g.streak from public.garden_of(c.id) g) end
  from public.chat_members me
  join public.chats c on c.id = me.chat_id
  left join public.read_state rs on rs.chat_id = c.id and rs.user_id = me.user_id
  left join lateral (
    select x.user_id, x.last_read_at from public.chat_members x
    where x.chat_id = c.id and x.user_id <> me.user_id and not c.is_group
    limit 1
  ) o on true
  left join public.profiles p on p.id = o.user_id
  where me.user_id = auth.uid()
    and c.last_message_sender is not null
    and (c.is_group or p.id is not null)
  order by c.last_message_at desc;
$$;

-- ---------- 3. MESSAGE EFFECTS ----------
alter table public.messages add column if not exists effect text;
alter table public.messages drop constraint if exists messages_effect_check;
alter table public.messages add constraint messages_effect_check
  check (effect is null or effect in ('confetti', 'fireworks', 'hearts', 'shake'));

-- Effects are an Aura perk: anyone else's effect is quietly dropped.
create or replace function public.messages_effect_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.effect is not null and (new.type <> 'text' or not public.is_aura(new.sender_id)) then
    new.effect := null;
  end if;
  return new;
end;
$$;
drop trigger if exists messages_effect_guard on public.messages;
create trigger messages_effect_guard before insert on public.messages
  for each row execute function public.messages_effect_guard();

-- ---------- 4. EDIT ANY TIME (Aura) ----------
create or replace function public.edit_message(p_message uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_msg public.messages; v_body text := trim(coalesce(p_body, '')); v_group boolean; v_name text; v_preview text;
begin
  select * into v_msg from public.messages where id = p_message;
  if v_msg.id is null or v_msg.sender_id <> auth.uid() then raise exception 'You can only edit your own messages'; end if;
  if v_msg.deleted then raise exception 'This message was deleted'; end if;
  if v_msg.type not in ('text', 'image', 'video') then raise exception 'This kind of message can’t be edited'; end if;
  if v_msg.created_at < now() - interval '15 minutes' and not public.is_aura(auth.uid()) then
    raise exception 'Messages can only be edited for 15 minutes after sending';
  end if;
  if v_msg.type = 'text' and v_body = '' then raise exception 'A message can’t be empty'; end if;
  if char_length(v_body) > 4000 then raise exception 'That’s too long'; end if;
  if public.chat_has_block(v_msg.chat_id) then raise exception 'You can’t message this person'; end if;

  update public.messages set body = v_body, edited_at = now() where id = p_message;

  if exists (select 1 from public.chats where id = v_msg.chat_id and last_message_at = v_msg.created_at) then
    v_preview := public.message_preview(v_msg.type, v_body, v_msg.media_kind, v_msg.together_only);
    select is_group into v_group from public.chats where id = v_msg.chat_id;
    if v_group then
      select display_name into v_name from public.profiles where id = v_msg.sender_id;
      v_preview := coalesce(v_name, 'Someone') || ': ' || v_preview;
    end if;
    update public.chats set last_message_preview = v_preview where id = v_msg.chat_id;
  end if;
end;
$$;

-- ---------- 5. SCHEDULED MESSAGES (Aura) ----------
create table if not exists public.scheduled_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 4000),
  effect text check (effect is null or effect in ('confetti', 'fireworks', 'hearts', 'shake')),
  send_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  failed_reason text,
  sent_message uuid,
  created_at timestamptz not null default now()
);
create index if not exists scheduled_due_idx on public.scheduled_messages (status, send_at);
alter table public.scheduled_messages enable row level security;
drop policy if exists "See your own scheduled messages" on public.scheduled_messages;
create policy "See your own scheduled messages" on public.scheduled_messages
  for select to authenticated using (sender_id = (select auth.uid()));
-- No insert/update/delete policies: the functions below do that.

create or replace function public.schedule_message(p_chat uuid, p_body text, p_send_at timestamptz, p_effect text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_body text := trim(coalesce(p_body, ''));
begin
  if not public.is_aura(auth.uid()) then raise exception 'Scheduling messages is a Pulse Aura feature'; end if;
  if not public.is_member(p_chat) then raise exception 'Not allowed'; end if;
  if public.chat_has_block(p_chat) then raise exception 'You can’t message this person'; end if;
  if v_body = '' then raise exception 'A message can’t be empty'; end if;
  if char_length(v_body) > 4000 then raise exception 'That’s too long'; end if;
  if p_send_at < now() + interval '1 minute' then raise exception 'Pick a time at least a minute from now'; end if;
  if p_send_at > now() + interval '365 days' then raise exception 'You can schedule up to a year ahead'; end if;
  if p_effect is not null and p_effect not in ('confetti', 'fireworks', 'hearts', 'shake') then raise exception 'Unknown effect'; end if;
  if (select count(*) from public.scheduled_messages where sender_id = auth.uid() and status = 'pending') >= 50 then
    raise exception 'You have 50 messages waiting already. Cancel some first.';
  end if;

  insert into public.scheduled_messages (chat_id, sender_id, body, effect, send_at)
    values (p_chat, auth.uid(), v_body, p_effect, p_send_at)
    returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.cancel_scheduled(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.scheduled_messages where id = p_id and sender_id = auth.uid() and status = 'pending';
$$;

create or replace function public.my_scheduled(p_chat uuid)
returns table (id uuid, body text, effect text, send_at timestamptz)
language sql security definer set search_path = '' stable as $$
  select s.id, s.body, s.effect, s.send_at from public.scheduled_messages s
  where s.chat_id = p_chat and s.sender_id = auth.uid() and s.status = 'pending'
  order by s.send_at;
$$;

-- Runs every minute (pg_cron, below). Sends whatever is due.
create or replace function public.deliver_scheduled_messages()
returns integer language plpgsql security definer set search_path = '' as $$
declare r public.scheduled_messages; v_id uuid; v_sent integer := 0;
begin
  for r in
    select * from public.scheduled_messages
    where status = 'pending' and send_at <= now()
    order by send_at
    limit 200
    for update skip locked
  loop
    if not exists (select 1 from public.chat_members where chat_id = r.chat_id and user_id = r.sender_id) then
      update public.scheduled_messages set status = 'failed', failed_reason = 'Not in the chat any more' where id = r.id;
    elsif public.chat_has_block(r.chat_id) then
      update public.scheduled_messages set status = 'failed', failed_reason = 'Can’t message this person' where id = r.id;
    else
      insert into public.messages (chat_id, sender_id, client_id, type, body, effect)
        values (r.chat_id, r.sender_id, 'sched-' || r.id::text, 'text', r.body, r.effect)
        on conflict (sender_id, client_id) do nothing
        returning id into v_id;
      update public.scheduled_messages set status = 'sent', sent_message = v_id where id = r.id;
      v_sent := v_sent + 1;
    end if;
  end loop;
  -- Tidy up: forget sent/failed ones after a week.
  delete from public.scheduled_messages where status <> 'pending' and send_at < now() - interval '7 days';
  return v_sent;
end;
$$;
revoke execute on function public.deliver_scheduled_messages() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.unschedule(jobid) from cron.job where jobname = 'pulse-scheduled-messages';
select cron.schedule('pulse-scheduled-messages', '* * * * *', 'select public.deliver_scheduled_messages();');

-- ---------- 6. MOMENTS PRO (Aura) ----------
alter table public.moments add column if not exists hours integer not null default 24;
alter table public.moments drop constraint if exists moments_hours_check;
alter table public.moments add constraint moments_hours_check check (hours in (24, 48));
alter table public.moments add column if not exists pinned boolean not null default false;

-- 48-hour moments only for Aura members; everyone else gets 24 hours, whatever the app sends.
create or replace function public.moments_set_times()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.created_at := now();
  new.hours := case when new.hours = 48 and public.is_aura(new.user_id) then 48 else 24 end;
  new.expires_at := now() + make_interval(hours => new.hours);
  new.pinned := false;
  return new;
end;
$$;

-- Pinned moments stay on your profile after they expire, while you're an Aura member.
drop policy if exists "See live moments of people you chat with (and all your own)" on public.moments;
create policy "See live moments of people you chat with (and all your own)"
  on public.moments for select to authenticated
  using (
    user_id = (select auth.uid())
    or ((expires_at > now() or (pinned and public.is_aura(user_id))) and public.can_see_moments(user_id))
  );

create or replace function public.pin_moment(p_moment uuid, p_pin boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.moments where id = p_moment and user_id = auth.uid()) then
    raise exception 'Not allowed';
  end if;
  if p_pin then
    if not public.is_aura(auth.uid()) then raise exception 'Pinning moments is a Pulse Aura feature'; end if;
    if (select count(*) from public.moments where user_id = auth.uid() and pinned and id <> p_moment) >= 3 then
      raise exception 'You can pin up to 3 moments. Unpin one first.';
    end if;
  end if;
  update public.moments set pinned = p_pin where id = p_moment;
end;
$$;

-- Rewatch counts.
alter table public.moment_views add column if not exists watch_count integer not null default 1;
alter table public.moment_views add column if not exists last_viewed_at timestamptz not null default now();

create or replace function public.view_moment(p_moment uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.moments m
    where m.id = p_moment and m.user_id <> auth.uid()
      and (m.expires_at > now() or (m.pinned and public.is_aura(m.user_id)))
      and public.can_see_moments(m.user_id)
  ) then return; end if;

  insert into public.moment_views (moment_id, viewer_id) values (p_moment, auth.uid())
  on conflict (moment_id, viewer_id) do update
    set watch_count = public.moment_views.watch_count + 1, last_viewed_at = now()
    where public.moment_views.last_viewed_at < now() - interval '20 seconds';
end;
$$;

drop function if exists public.moments_of(uuid);
create function public.moments_of(p_user uuid)
returns table (
  id uuid, user_id uuid, kind text, media_path text, thumb_path text, body text, bg text,
  duration_ms integer, created_at timestamptz, expires_at timestamptz, seen boolean, views bigint,
  replays bigint, pinned boolean, hours integer
)
language sql security definer set search_path = '' stable as $$
  select
    m.id, m.user_id, m.kind, m.media_path, m.thumb_path, m.body, m.bg, m.duration_ms, m.created_at, m.expires_at,
    exists (select 1 from public.moment_views v where v.moment_id = m.id and v.viewer_id = auth.uid()),
    case when m.user_id = auth.uid()
      then (select count(*) from public.moment_views v where v.moment_id = m.id) end,
    case when m.user_id = auth.uid() and public.is_aura(auth.uid())
      then (select coalesce(sum(v.watch_count - 1), 0) from public.moment_views v where v.moment_id = m.id) end,
    m.pinned, m.hours
  from public.moments m
  where m.user_id = p_user and m.expires_at > now() and public.can_see_moments(p_user)
  order by m.created_at asc;
$$;

-- Someone's pinned moments (shown on their profile card).
create or replace function public.pinned_moments(p_user uuid)
returns table (
  id uuid, user_id uuid, kind text, media_path text, thumb_path text, body text, bg text,
  duration_ms integer, created_at timestamptz, expires_at timestamptz, seen boolean, views bigint,
  replays bigint, pinned boolean, hours integer
)
language sql security definer set search_path = '' stable as $$
  select
    m.id, m.user_id, m.kind, m.media_path, m.thumb_path, m.body, m.bg, m.duration_ms, m.created_at, m.expires_at,
    exists (select 1 from public.moment_views v where v.moment_id = m.id and v.viewer_id = auth.uid()),
    case when m.user_id = auth.uid()
      then (select count(*) from public.moment_views v where v.moment_id = m.id) end,
    case when m.user_id = auth.uid() and public.is_aura(auth.uid())
      then (select coalesce(sum(v.watch_count - 1), 0) from public.moment_views v where v.moment_id = m.id) end,
    m.pinned, m.hours
  from public.moments m
  where m.user_id = p_user and m.pinned and public.is_aura(p_user) and public.can_see_moments(p_user)
  order by m.created_at desc;
$$;

drop function if exists public.moment_viewers(uuid);
create function public.moment_viewers(p_moment uuid)
returns table (id uuid, username text, display_name text, avatar_url text, badge text, viewed_at timestamptz, watch_count integer)
language sql security definer set search_path = '' stable as $$
  select p.id, p.username, p.display_name, p.avatar_url, p.badge, v.viewed_at,
    case when public.is_aura(auth.uid()) then v.watch_count end
  from public.moment_views v
  join public.moments m on m.id = v.moment_id
  join public.profiles p on p.id = v.viewer_id
  where v.moment_id = p_moment and m.user_id = auth.uid()
  order by v.viewed_at desc;
$$;

-- ---------- 7. EXCLUSIVE CHAT THEMES ----------
create or replace function public.set_chat_theme(p_chat uuid, p_theme text, p_label text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_theme text := nullif(lower(trim(coalesce(p_theme, ''))), 'default');
begin
  if not public.is_member(p_chat) then raise exception 'Not allowed'; end if;
  if public.chat_has_block(p_chat) then raise exception 'You can’t change this chat'; end if;
  if v_theme is not null and v_theme !~ '^[a-z0-9_-]{1,30}$' then raise exception 'Unknown theme'; end if;
  if v_theme in ('borealis', 'diamond') and not public.is_aura(auth.uid()) then
    raise exception 'That theme is for Pulse Aura members';
  end if;
  if (select theme from public.chats where id = p_chat) is not distinct from v_theme then return; end if;

  update public.chats set theme = v_theme where id = p_chat;
  perform public.group_system_message(
    p_chat, auth.uid(),
    (select display_name from public.profiles where id = auth.uid()) ||
      case when v_theme is null then ' reset the chat theme'
           else ' changed the chat theme to ' || left(coalesce(nullif(trim(p_label), ''), v_theme), 40) end
  );
end;
$$;
