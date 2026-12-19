-- =========================================================================
-- Pulse "Syncs": you must be synced with someone before you can message them.
--   Sync → (they) Sync back → Synced.   Unsync or Not now removes it.
-- Everyone who already has a 1-to-1 chat is synced automatically.
-- Run AFTER 001–011 (SQL Editor → New query → paste → Run).
-- =========================================================================

create table if not exists public.syncs (
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
-- One row per pair, whichever way round.
create unique index if not exists syncs_pair_idx
  on public.syncs (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists syncs_addressee_idx on public.syncs (addressee_id, status);

alter table public.syncs enable row level security;
create policy "See your own syncs"
  on public.syncs for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));
-- No direct writes: only through the functions below.

alter publication supabase_realtime add table public.syncs;

-- Existing chats keep working: everyone you already chat 1-to-1 with is synced.
insert into public.syncs (requester_id, addressee_id, status, accepted_at)
select a.user_id, b.user_id, 'accepted', now()
from public.chats c
join public.chat_members a on a.chat_id = c.id
join public.chat_members b on b.chat_id = c.id and a.user_id < b.user_id
where not c.is_group
on conflict do nothing;

create or replace function public.are_synced(p_a uuid, p_b uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1 from public.syncs
    where status = 'accepted'
      and ((requester_id = p_a and addressee_id = p_b) or (requester_id = p_b and addressee_id = p_a))
  );
$$;

-- The "can these two talk" check: blocked, or (in 1-to-1 chats) not synced, means no.
-- Messages, time capsules and calls all go through this.
create or replace function public.chat_has_block(p_chat uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1
    from public.chats c
    join public.chat_members a on a.chat_id = c.id
    join public.chat_members b on b.chat_id = c.id and b.user_id <> a.user_id
    where c.id = p_chat and not c.is_group
      and (
        exists (select 1 from public.blocks k where k.blocker_id = a.user_id and k.blocked_id = b.user_id)
        or not public.are_synced(a.user_id, b.user_id)
      )
  );
$$;

-- Starting a 1-to-1 chat needs a sync.
create or replace function public.open_direct_chat(p_other uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_key text;
  v_id uuid;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if p_other = v_me then raise exception 'You can’t start a chat with yourself'; end if;
  if not exists (select 1 from public.profiles where id = p_other) then raise exception 'User not found'; end if;
  if not public.are_synced(v_me, p_other) then
    raise exception 'You need to be synced with @% before you can message them',
      (select username from public.profiles where id = p_other);
  end if;

  v_key := least(v_me::text, p_other::text) || ':' || greatest(v_me::text, p_other::text);
  select id into v_id from public.chats where direct_key = v_key;
  if v_id is null then
    insert into public.chats (direct_key) values (v_key)
      on conflict (direct_key) do nothing
      returning id into v_id;
    if v_id is null then
      select id into v_id from public.chats where direct_key = v_key;
    end if;
    insert into public.chat_members (chat_id, user_id)
      values (v_id, v_me), (v_id, p_other)
      on conflict do nothing;
  end if;
  return v_id;
end;
$$;

-- Moments: only people you're synced with.
create or replace function public.can_see_moments(p_author uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select p_author = auth.uid() or (
    public.are_synced(auth.uid(), p_author)
    and not exists (
      select 1 from public.blocks k
      where (k.blocker_id = auth.uid() and k.blocked_id = p_author)
         or (k.blocker_id = p_author and k.blocked_id = auth.uid())
    )
  );
$$;

-- Blocking someone also unsyncs you.
create or replace function public.unsync_on_block()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.syncs
  where (requester_id = new.blocker_id and addressee_id = new.blocked_id)
     or (requester_id = new.blocked_id and addressee_id = new.blocker_id);
  return new;
end;
$$;
drop trigger if exists blocks_unsync on public.blocks;
create trigger blocks_unsync after insert on public.blocks
  for each row execute function public.unsync_on_block();

-- ---------- Sync actions ----------

-- Sync with someone. If they already asked you, this syncs you straight away.
create or replace function public.send_sync(p_user uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_row public.syncs;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if p_user = v_me then raise exception 'That’s you!'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'User not found'; end if;
  if exists (
    select 1 from public.blocks
    where (blocker_id = v_me and blocked_id = p_user) or (blocker_id = p_user and blocked_id = v_me)
  ) then
    raise exception 'You can’t sync with this person';
  end if;

  select * into v_row from public.syncs
  where (requester_id = v_me and addressee_id = p_user) or (requester_id = p_user and addressee_id = v_me);

  if found then
    if v_row.status = 'accepted' then return 'synced'; end if;
    if v_row.requester_id = p_user then
      update public.syncs set status = 'accepted', accepted_at = now()
        where requester_id = p_user and addressee_id = v_me;
      return 'synced';
    end if;
    return 'outgoing';
  end if;

  if (select count(*) from public.syncs where requester_id = v_me and status = 'pending') >= 100 then
    raise exception 'You have too many sync requests waiting. Cancel some first.';
  end if;

  insert into public.syncs (requester_id, addressee_id) values (v_me, p_user);
  return 'outgoing';
end;
$$;

create or replace function public.accept_sync(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.syncs set status = 'accepted', accepted_at = now()
    where requester_id = p_user and addressee_id = auth.uid() and status = 'pending';
  if not found then raise exception 'That sync request isn’t there anymore'; end if;
end;
$$;

-- Not now / cancel / unsync: removes the sync either way round.
create or replace function public.remove_sync(p_user uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.syncs
  where (requester_id = auth.uid() and addressee_id = p_user)
     or (requester_id = p_user and addressee_id = auth.uid());
$$;

-- Your syncs: requests to you, requests you sent, and who you're synced with.
create or replace function public.my_syncs()
returns table (
  user_id uuid, username text, display_name text, avatar_url text, badge text,
  status text, since timestamptz
)
language sql security definer set search_path = '' stable as $$
  select
    p.id, p.username, p.display_name, p.avatar_url, p.badge,
    case
      when s.status = 'accepted' then 'synced'
      when s.addressee_id = auth.uid() then 'incoming'
      else 'outgoing'
    end,
    coalesce(s.accepted_at, s.created_at)
  from public.syncs s
  join public.profiles p
    on p.id = case when s.requester_id = auth.uid() then s.addressee_id else s.requester_id end
  where auth.uid() in (s.requester_id, s.addressee_id)
  order by 7 desc;
$$;

-- ---------- Groups: only add people you're synced with ----------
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
    where p.id = any (p_members) and p.id <> v_me and public.are_synced(v_me, p.id)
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
      where p.id = any (p_members) and public.are_synced(v_me, p.id)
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
