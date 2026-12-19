-- =========================================================================
-- Pulse group chats, with a President.
-- The creator is President. If more than half of the other members vote to
-- nullify the President, the most active member (most messages in the last
-- 30 days) automatically becomes the new President.
-- Run AFTER 001–007 (SQL Editor → New query → paste → Run).
-- =========================================================================

alter table public.chats
  add column if not exists is_group boolean not null default false,
  add column if not exists name text check (name is null or char_length(name) between 1 and 60),
  add column if not exists photo_url text,
  add column if not exists president_id uuid references public.profiles(id) on delete set null,
  add column if not exists created_by uuid references public.profiles(id) on delete set null;

alter table public.chat_members add column if not exists joined_at timestamptz not null default now();

-- "System" messages announce things like "Amara is the new President 👑".
alter table public.messages drop constraint if exists messages_type_check;
alter table public.messages
  add constraint messages_type_check check (type in ('text', 'image', 'video', 'snap', 'pulse', 'capsule', 'system'));

drop policy if exists "Members can send messages as themselves" on public.messages;
create policy "Members can send messages as themselves"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_member(chat_id)
    and not public.chat_has_block(chat_id)
    and type not in ('capsule', 'system')
    and reactions = '{}'::jsonb
    and viewed_at is null
    and deleted = false
  );

-- Blocking stops 1-to-1 chats only; in groups, blocked people can still both be members.
create or replace function public.chat_has_block(p_chat uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1
    from public.chats c
    join public.chat_members a on a.chat_id = c.id
    join public.chat_members b on b.chat_id = c.id and b.user_id <> a.user_id
    join public.blocks k on k.blocker_id = a.user_id and k.blocked_id = b.user_id
    where c.id = p_chat and not c.is_group
  );
$$;

-- Moments stay between people with a 1-to-1 chat, not everyone in a big group.
create or replace function public.can_see_moments(p_author uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select p_author = auth.uid() or (
    exists (
      select 1 from public.chat_members a
      join public.chats c on c.id = a.chat_id and not c.is_group
      join public.chat_members b on b.chat_id = a.chat_id
      where a.user_id = auth.uid() and b.user_id = p_author
    )
    and not exists (
      select 1 from public.blocks k
      where (k.blocker_id = auth.uid() and k.blocked_id = p_author)
         or (k.blocker_id = p_author and k.blocked_id = auth.uid())
    )
  );
$$;

-- Chat list previews: "Amara: see you later" in groups.
create or replace function public.on_message_inserted()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_preview text; v_group boolean; v_name text;
begin
  v_preview := case
    when new.type = 'system' then new.body
    when new.type = 'pulse' then '💓 Pulse'
    when new.type = 'capsule' then '⏳ Time capsule'
    when new.type = 'snap' and new.together_only then '✨ Together snap'
    when new.type = 'snap' and new.media_kind = 'video' then '📸 Video snap'
    when new.type = 'snap' then '📸 Snap'
    when new.type = 'video' then '🎥 ' || coalesce(nullif(new.body, ''), 'Video')
    when new.type = 'image' then '📷 ' || coalesce(nullif(new.body, ''), 'Photo')
    else left(new.body, 120)
  end;

  select is_group into v_group from public.chats where id = new.chat_id;
  if v_group and new.type <> 'system' then
    select display_name into v_name from public.profiles where id = new.sender_id;
    v_preview := coalesce(v_name, 'Someone') || ': ' || v_preview;
  end if;

  update public.chats set
    last_message_at = new.created_at,
    last_message_sender = new.sender_id,
    last_message_preview = v_preview
  where id = new.chat_id;

  update public.chat_members set last_read_at = new.created_at
  where chat_id = new.chat_id and user_id = new.sender_id;
  return new;
end;
$$;

-- ---------- VOTES ----------
create table if not exists public.group_votes (
  chat_id uuid not null references public.chats(id) on delete cascade,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  against_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (chat_id, voter_id)
);
alter table public.group_votes enable row level security;
-- No policies: votes are only changed through the functions below.

-- ---------- HELPERS ----------
create or replace function public.group_system_message(p_chat uuid, p_actor uuid, p_text text)
returns void language sql security definer set search_path = '' as $$
  insert into public.messages (chat_id, sender_id, client_id, type, body)
  values (p_chat, p_actor, 'sys-' || gen_random_uuid()::text, 'system', left(p_text, 300));
$$;

create or replace function public.is_president(p_chat uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.chats where id = p_chat and is_group and president_id = auth.uid());
$$;

-- Most messages in the last 30 days wins; ties go to whoever joined first.
create or replace function public.most_active_member(p_chat uuid, p_exclude uuid)
returns uuid language sql security definer set search_path = '' stable as $$
  select cm.user_id
  from public.chat_members cm
  left join lateral (
    select count(*) as n from public.messages m
    where m.chat_id = cm.chat_id and m.sender_id = cm.user_id
      and m.type <> 'system' and m.created_at > now() - interval '30 days'
  ) a on true
  where cm.chat_id = p_chat and cm.user_id is distinct from p_exclude
  order by a.n desc, cm.joined_at asc
  limit 1;
$$;

-- If the President leaves or their account is deleted, the most active member takes over.
create or replace function public.group_member_removed()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_pres uuid; v_group boolean;
begin
  select president_id, is_group into v_pres, v_group from public.chats where id = old.chat_id;
  if not found or not v_group then return old; end if;
  delete from public.group_votes where chat_id = old.chat_id and voter_id = old.user_id;
  if v_pres is null or v_pres = old.user_id then
    update public.chats set president_id = public.most_active_member(old.chat_id, old.user_id) where id = old.chat_id;
    delete from public.group_votes where chat_id = old.chat_id;
  end if;
  return old;
end;
$$;

drop trigger if exists chat_members_after_delete on public.chat_members;
create trigger chat_members_after_delete
  after delete on public.chat_members
  for each row execute function public.group_member_removed();

-- ---------- GROUP ACTIONS ----------
create or replace function public.create_group(p_name text, p_members uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_id uuid; v_name text := trim(coalesce(p_name, ''));
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then raise exception 'Give the group a name (up to 60 characters)'; end if;
  if coalesce(array_length(p_members, 1), 0) < 1 then raise exception 'Add at least one person'; end if;
  if array_length(p_members, 1) > 255 then raise exception 'Groups can have up to 256 people'; end if;

  insert into public.chats (is_group, name, president_id, created_by)
  values (true, v_name, v_me, v_me) returning id into v_id;

  insert into public.chat_members (chat_id, user_id) values (v_id, v_me);
  insert into public.chat_members (chat_id, user_id)
    select v_id, p.id from public.profiles p
    where p.id = any (p_members) and p.id <> v_me
      and not exists (
        select 1 from public.blocks k
        where (k.blocker_id = p.id and k.blocked_id = v_me) or (k.blocker_id = v_me and k.blocked_id = p.id)
      )
    on conflict do nothing;

  perform public.group_system_message(
    v_id, v_me, (select display_name from public.profiles where id = v_me) || ' created the group and is the President 👑'
  );
  return v_id;
end;
$$;

create or replace function public.add_group_members(p_chat uuid, p_members uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_names text;
begin
  if not public.is_president(p_chat) then raise exception 'Only the President can add people'; end if;
  if (select count(*) from public.chat_members where chat_id = p_chat) + coalesce(array_length(p_members, 1), 0) > 256 then
    raise exception 'Groups can have up to 256 people';
  end if;

  with added as (
    insert into public.chat_members (chat_id, user_id)
      select p_chat, p.id from public.profiles p
      where p.id = any (p_members)
        and not exists (
          select 1 from public.blocks k
          where (k.blocker_id = p.id and k.blocked_id = v_me) or (k.blocker_id = v_me and k.blocked_id = p.id)
        )
      on conflict do nothing
      returning user_id
  )
  select string_agg(p.display_name, ', ') into v_names
  from added a join public.profiles p on p.id = a.user_id;

  if v_names is not null then
    perform public.group_system_message(
      p_chat, v_me, (select display_name from public.profiles where id = v_me) || ' added ' || v_names
    );
  end if;
end;
$$;

create or replace function public.remove_group_member(p_chat uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid();
begin
  if not public.is_president(p_chat) then raise exception 'Only the President can remove people'; end if;
  if p_user = v_me then raise exception 'To step away, use Leave group'; end if;
  delete from public.chat_members where chat_id = p_chat and user_id = p_user;
  if found then
    perform public.group_system_message(
      p_chat, v_me,
      (select display_name from public.profiles where id = v_me) || ' removed ' ||
      coalesce((select display_name from public.profiles where id = p_user), 'someone')
    );
  end if;
end;
$$;

create or replace function public.leave_group(p_chat uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_name text; v_was_pres boolean; v_left integer; v_new_name text;
begin
  if not public.is_member(p_chat) or not exists (select 1 from public.chats where id = p_chat and is_group) then
    raise exception 'Not allowed';
  end if;
  select display_name into v_name from public.profiles where id = v_me;
  select president_id = v_me into v_was_pres from public.chats where id = p_chat;

  delete from public.chat_members where chat_id = p_chat and user_id = v_me;

  select count(*) into v_left from public.chat_members where chat_id = p_chat;
  if v_left = 0 then
    delete from public.chats where id = p_chat;
    return;
  end if;

  if v_was_pres then
    select p.display_name into v_new_name
      from public.chats c join public.profiles p on p.id = c.president_id where c.id = p_chat;
    perform public.group_system_message(
      p_chat, v_me, v_name || ' left the group. ' || coalesce(v_new_name, 'Someone') || ' is now the President 👑'
    );
  else
    perform public.group_system_message(p_chat, v_me, v_name || ' left the group');
  end if;
end;
$$;

create or replace function public.rename_group(p_chat uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_name text := trim(coalesce(p_name, ''));
begin
  if not public.is_president(p_chat) then raise exception 'Only the President can rename the group'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then raise exception 'Names can be up to 60 characters'; end if;
  update public.chats set name = v_name where id = p_chat;
  perform public.group_system_message(
    p_chat, auth.uid(), (select display_name from public.profiles where id = auth.uid()) || ' renamed the group to “' || v_name || '”'
  );
end;
$$;

create or replace function public.set_group_photo(p_chat uuid, p_url text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_president(p_chat) then raise exception 'Only the President can change the photo'; end if;
  update public.chats set photo_url = p_url where id = p_chat;
  perform public.group_system_message(
    p_chat, auth.uid(), (select display_name from public.profiles where id = auth.uid()) || ' changed the group photo'
  );
end;
$$;

-- Vote to nullify the President. Passes when more than half of the other members have voted.
create or replace function public.vote_nullify(p_chat uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare v_pres uuid; v_votes integer; v_eligible integer; v_needed integer; v_new uuid;
begin
  if not public.is_member(p_chat) then raise exception 'Not allowed'; end if;
  select president_id into v_pres from public.chats where id = p_chat and is_group;
  if v_pres is null then raise exception 'This group has no President right now'; end if;
  if v_pres = auth.uid() then raise exception 'You can’t vote against yourself'; end if;

  insert into public.group_votes (chat_id, voter_id, against_id)
  values (p_chat, auth.uid(), v_pres)
  on conflict (chat_id, voter_id) do update set against_id = excluded.against_id, created_at = now();

  select count(*) into v_eligible from public.chat_members where chat_id = p_chat and user_id <> v_pres;
  select count(*) into v_votes
    from public.group_votes v
    join public.chat_members cm on cm.chat_id = v.chat_id and cm.user_id = v.voter_id
    where v.chat_id = p_chat and v.against_id = v_pres;
  v_needed := floor(v_eligible / 2.0)::integer + 1;

  if v_votes >= v_needed then
    v_new := public.most_active_member(p_chat, v_pres);
    update public.chats set president_id = v_new where id = p_chat;
    delete from public.group_votes where chat_id = p_chat;
    perform public.group_system_message(
      p_chat, auth.uid(),
      'The members nullified ' || (select display_name from public.profiles where id = v_pres) ||
      '. ' || coalesce((select display_name from public.profiles where id = v_new), 'Someone') ||
      ', the most active member, is the new President 👑'
    );
    return json_build_object('nullified', true, 'new_president', v_new);
  end if;

  return json_build_object('nullified', false, 'votes', v_votes, 'needed', v_needed);
end;
$$;

create or replace function public.withdraw_vote(p_chat uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.group_votes where chat_id = p_chat and voter_id = auth.uid();
$$;

-- Everyone in a group, President first, then most active.
create or replace function public.group_members(p_chat uuid)
returns table (
  id uuid, username text, display_name text, avatar_url text, badge text,
  is_president boolean, is_me boolean, messages_30d bigint, voted boolean, joined_at timestamptz
)
language sql security definer set search_path = '' stable as $$
  select
    p.id, p.username, p.display_name, p.avatar_url, p.badge,
    coalesce(c.president_id = p.id, false),
    p.id = auth.uid(),
    (select count(*) from public.messages m
       where m.chat_id = cm.chat_id and m.sender_id = cm.user_id
         and m.type <> 'system' and m.created_at > now() - interval '30 days'),
    exists (select 1 from public.group_votes v
              where v.chat_id = cm.chat_id and v.voter_id = cm.user_id and v.against_id = c.president_id),
    cm.joined_at
  from public.chat_members cm
  join public.chats c on c.id = cm.chat_id
  join public.profiles p on p.id = cm.user_id
  where cm.chat_id = p_chat and public.is_member(p_chat)
  order by 6 desc, 8 desc, cm.joined_at asc;
$$;

-- ---------- CHAT LIST (now with groups) ----------
drop function if exists public.get_my_chats();
create function public.get_my_chats()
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
       where m.chat_id = c.id and m.sender_id <> me.user_id and m.created_at > me.last_read_at),
    case when c.is_group then null else (select g.streak from public.garden_of(c.id) g) end
  from public.chat_members me
  join public.chats c on c.id = me.chat_id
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
