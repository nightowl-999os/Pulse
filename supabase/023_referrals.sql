-- 023: Invite rewards. Every 3 friends who join Pulse with your invite link = 1 free week of Pulse Aura.
-- (Up to 8 weeks per person.) The week itself is given by the "aura" Edge Function through RevenueCat.
-- Run AFTER 001–022. Safe to run more than once.

-- Who joined from whose invite (one row per new person, ever).
create table if not exists public.invite_joins (
  invitee_id uuid primary key references public.profiles(id) on delete cascade,
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now()
);
create index if not exists invite_joins_inviter_idx on public.invite_joins (inviter_id);
alter table public.invite_joins enable row level security;
revoke all on public.invite_joins from public, anon, authenticated; -- only the functions below

-- Free weeks already given (milestone 1 = first 3 friends, 2 = six friends, …).
create table if not exists public.referral_rewards (
  user_id uuid not null references public.profiles(id) on delete cascade,
  milestone integer not null check (milestone between 1 and 8),
  granted_at timestamptz not null default now(),
  primary key (user_id, milestone)
);
alter table public.referral_rewards enable row level security;
revoke all on public.referral_rewards from public, anon, authenticated;

-- Your progress: how many joined, free weeks earned and already given.
create or replace function public.my_referrals()
returns table (joined integer, per_reward integer, max_rewards integer, earned integer, granted integer)
language sql security definer set search_path = '' stable as $$
  with j as (select count(*)::int n from public.invite_joins where inviter_id = auth.uid()),
       g as (select count(*)::int n from public.referral_rewards where user_id = auth.uid())
  select j.n, 3, 8, least(j.n / 3, 8), g.n from j, g;
$$;
revoke all on function public.my_referrals() from public, anon;
grant execute on function public.my_referrals() to authenticated;

-- redeem_invite, now also counting new people towards rewards.
create or replace function public.redeem_invite(p_code text)
returns table (chat_id uuid, user_id uuid, username text, display_name text, avatar_url text, badge text)
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_inviter uuid; v_chat uuid; v_new boolean := false;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  select i.user_id into v_inviter from public.invites i where i.code = lower(trim(coalesce(p_code, '')));
  if v_inviter is null then raise exception 'That invite link isn’t valid any more'; end if;
  if v_inviter = v_me then return; end if; -- your own link
  if exists (
    select 1 from public.blocks
    where (blocker_id = v_me and blocked_id = v_inviter) or (blocker_id = v_inviter and blocked_id = v_me)
  ) then
    raise exception 'You can’t sync with this person';
  end if;

  -- Sync (or finish a pending sync either way round).
  if exists (
    select 1 from public.syncs
    where (requester_id = v_inviter and addressee_id = v_me) or (requester_id = v_me and addressee_id = v_inviter)
  ) then
    update public.syncs set status = 'accepted', accepted_at = coalesce(accepted_at, now())
    where ((requester_id = v_inviter and addressee_id = v_me) or (requester_id = v_me and addressee_id = v_inviter))
      and status = 'pending';
  else
    insert into public.syncs (requester_id, addressee_id, status, accepted_at)
      values (v_inviter, v_me, 'accepted', now());
    v_new := true;
    update public.invites set uses = uses + 1 where invites.user_id = v_inviter;
    -- Count towards the inviter's reward, but only for brand-new accounts (made in the last 3 days),
    -- and only once per person ever.
    if exists (select 1 from auth.users u where u.id = v_me and u.created_at > now() - interval '3 days') then
      insert into public.invite_joins (invitee_id, inviter_id) values (v_me, v_inviter)
      on conflict (invitee_id) do nothing;
    end if;
  end if;

  v_chat := public.open_direct_chat(v_inviter);

  -- A friendly first line, so the chat shows up for both of you.
  if v_new and not exists (select 1 from public.messages m where m.chat_id = v_chat) then
    perform public.group_system_message(
      v_chat, v_me,
      (select p.display_name from public.profiles p where p.id = v_me) || ' joined Pulse from your invite 🎉'
    );
  end if;

  return query
    select v_chat, p.id, p.username, p.display_name, p.avatar_url, p.badge
    from public.profiles p where p.id = v_inviter;
end;
$$;
revoke all on function public.redeem_invite(text) from public, anon;
grant execute on function public.redeem_invite(text) to authenticated;
