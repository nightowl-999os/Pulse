-- =========================================================================
-- Pulse signature features: pulses, mood rings, "free to talk", time capsules,
-- together-only snaps, chat garden. (Moments albums need no database changes.)
-- Run AFTER 001–004 (SQL Editor → New query → paste → Run).
-- =========================================================================

-- ---------- MOOD RINGS + FREE TO TALK (on profiles) ----------
alter table public.profiles
  add column if not exists mood text check (mood in ('chill', 'happy', 'hyped', 'love', 'focus', 'busy', 'low')),
  add column if not exists mood_until timestamptz,
  add column if not exists free_until timestamptz;

grant update (mood, mood_until, free_until) on public.profiles to authenticated;

-- ---------- NEW MESSAGE KINDS ----------
alter table public.messages
  add column if not exists pulse_pattern jsonb
    check (pulse_pattern is null or (case when jsonb_typeof(pulse_pattern) = 'array' then jsonb_array_length(pulse_pattern) <= 40 else false end)),
  add column if not exists unlock_at timestamptz,
  add column if not exists together_only boolean not null default false;

alter table public.messages drop constraint if exists messages_type_check;
alter table public.messages
  add constraint messages_type_check check (type in ('text', 'image', 'video', 'snap', 'pulse', 'capsule'));

-- Time capsules are only sent through send_capsule(), so their content stays sealed.
drop policy if exists "Members can send messages as themselves" on public.messages;
create policy "Members can send messages as themselves"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_member(chat_id)
    and not public.chat_has_block(chat_id)
    and type <> 'capsule'
    and reactions = '{}'::jsonb
    and viewed_at is null
    and deleted = false
  );

-- Chat list preview text for the new kinds.
create or replace function public.on_message_inserted()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.chats set
    last_message_at = new.created_at,
    last_message_sender = new.sender_id,
    last_message_preview = case
      when new.type = 'pulse' then '💓 Pulse'
      when new.type = 'capsule' then '⏳ Time capsule'
      when new.type = 'snap' and new.together_only then '✨ Together snap'
      when new.type = 'snap' and new.media_kind = 'video' then '📸 Video snap'
      when new.type = 'snap' then '📸 Snap'
      when new.type = 'video' then '🎥 ' || coalesce(nullif(new.body, ''), 'Video')
      when new.type = 'image' then '📷 ' || coalesce(nullif(new.body, ''), 'Photo')
      else left(new.body, 120)
    end
  where id = new.chat_id;

  update public.chat_members set last_read_at = new.created_at
  where chat_id = new.chat_id and user_id = new.sender_id;
  return new;
end;
$$;

-- ---------- TIME CAPSULES ----------
-- The sealed content lives here. Nobody can read this table directly.
create table if not exists public.capsules (
  message_id uuid primary key references public.messages(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 4000),
  image_path text
);
alter table public.capsules enable row level security;

create or replace function public.send_capsule(
  p_chat uuid, p_client_id text, p_body text, p_image_path text, p_unlock_at timestamptz, p_reply_to uuid default null
)
returns public.messages language plpgsql security definer set search_path = '' as $$
declare v_msg public.messages;
begin
  if auth.uid() is null or not public.is_member(p_chat) then raise exception 'Not allowed'; end if;
  if public.chat_has_block(p_chat) then raise exception 'You can’t message this person'; end if;
  if p_unlock_at < now() + interval '1 minute' or p_unlock_at > now() + interval '5 years' then
    raise exception 'Pick an opening time between a minute and 5 years from now';
  end if;
  if coalesce(char_length(p_body), 0) > 4000 then raise exception 'That message is too long'; end if;
  if nullif(trim(coalesce(p_body, '')), '') is null and p_image_path is null then
    raise exception 'Add a message or a photo';
  end if;

  insert into public.messages (chat_id, sender_id, client_id, type, body, unlock_at, reply_to)
  values (p_chat, auth.uid(), p_client_id, 'capsule', '', p_unlock_at, p_reply_to)
  on conflict (sender_id, client_id) do nothing
  returning * into v_msg;

  if v_msg.id is null then  -- already sent (retry)
    select * into v_msg from public.messages where sender_id = auth.uid() and client_id = p_client_id;
    return v_msg;
  end if;

  insert into public.capsules (message_id, body, image_path) values (v_msg.id, coalesce(p_body, ''), p_image_path);
  return v_msg;
end;
$$;

-- Returns the sealed content: always for the sender, for the recipient only once it has opened.
create or replace function public.open_capsule(p_message uuid)
returns table (body text, image_path text)
language plpgsql security definer set search_path = '' as $$
declare v_chat uuid; v_sender uuid; v_unlock timestamptz; v_deleted boolean;
begin
  select m.chat_id, m.sender_id, m.unlock_at, m.deleted into v_chat, v_sender, v_unlock, v_deleted
    from public.messages m where m.id = p_message and m.type = 'capsule';
  if v_chat is null or not public.is_member(v_chat) then raise exception 'Not allowed'; end if;
  if v_deleted then raise exception 'This capsule was deleted'; end if;
  if v_sender <> auth.uid() and now() < v_unlock then raise exception 'Still locked'; end if;
  return query select c.body, c.image_path from public.capsules c where c.message_id = p_message;
end;
$$;

-- Capsules waiting for me, so the app can remind me the moment one opens.
create or replace function public.my_upcoming_capsules()
returns table (message_id uuid, chat_id uuid, unlock_at timestamptz, sender_id uuid, sender_name text, sender_username text, sender_avatar text)
language sql security definer set search_path = '' stable as $$
  select m.id, m.chat_id, m.unlock_at, p.id, p.display_name, p.username, p.avatar_url
  from public.messages m
  join public.chat_members me on me.chat_id = m.chat_id and me.user_id = auth.uid()
  join public.profiles p on p.id = m.sender_id
  where m.type = 'capsule' and m.deleted = false and m.sender_id <> auth.uid() and m.unlock_at > now()
  order by m.unlock_at
  limit 50;
$$;

-- Deleting a message also deletes a capsule's sealed content. Returns a file to remove, if any.
create or replace function public.delete_message(p_message uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_path text; v_capsule_path text;
begin
  select image_path into v_path from public.messages
    where id = p_message and sender_id = auth.uid();
  if not found then raise exception 'Not allowed'; end if;

  select image_path into v_capsule_path from public.capsules where message_id = p_message;
  delete from public.capsules where message_id = p_message;

  update public.messages
    set deleted = true, body = '', image_path = null, thumb_path = null, reactions = '{}'::jsonb
    where id = p_message;
  return coalesce(v_path, v_capsule_path);
end;
$$;

-- ---------- CHAT GARDEN ----------
-- A day "counts" when both people sent at least one message that day (UTC).
create or replace function public.garden_of(p_chat uuid)
returns table (streak integer, active_days_30 integer, total_messages bigint, last_active date)
language sql security definer set search_path = '' stable as $$
  with days as (
    select (m.created_at at time zone 'utc')::date as d
    from public.messages m
    where m.chat_id = p_chat and m.deleted = false
      and m.created_at > now() - interval '120 days'
      and public.is_member(p_chat)
    group by 1
    having count(distinct m.sender_id) >= 2
  ),
  ordered as (select d, d - (row_number() over (order by d))::integer as grp from days),
  runs as (select max(d) as last_d, count(*) as len from ordered group by grp)
  select
    coalesce((select len from runs
              where last_d >= (now() at time zone 'utc')::date - 1
              order by last_d desc limit 1), 0)::integer,
    (select count(*) from days where d > (now() at time zone 'utc')::date - 30)::integer,
    (select count(*) from public.messages m
       where m.chat_id = p_chat and m.deleted = false and public.is_member(p_chat)),
    (select max(d) from days);
$$;

-- Chat list now also returns moods, "free to talk" and streaks.
drop function if exists public.get_my_chats();
create function public.get_my_chats()
returns table (
  chat_id uuid,
  other_id uuid,
  other_username text,
  other_display_name text,
  other_avatar_url text,
  other_last_seen timestamptz,
  other_last_read timestamptz,
  other_mood text,
  other_mood_until timestamptz,
  other_free_until timestamptz,
  last_message_at timestamptz,
  last_message_preview text,
  last_message_sender uuid,
  unread_count bigint,
  streak integer
)
language sql security definer set search_path = '' stable as $$
  select
    c.id, p.id, p.username, p.display_name, p.avatar_url, p.last_seen, o.last_read_at,
    p.mood, p.mood_until, p.free_until,
    c.last_message_at, c.last_message_preview, c.last_message_sender,
    (select count(*) from public.messages m
       where m.chat_id = c.id and m.sender_id <> me.user_id and m.created_at > me.last_read_at),
    (select g.streak from public.garden_of(c.id) g)
  from public.chat_members me
  join public.chats c on c.id = me.chat_id
  join public.chat_members o on o.chat_id = c.id and o.user_id <> me.user_id
  join public.profiles p on p.id = o.user_id
  where me.user_id = auth.uid()
    and c.last_message_sender is not null
  order by c.last_message_at desc;
$$;
