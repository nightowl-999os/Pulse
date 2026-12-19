-- =========================================================================
-- Pulse invites: share a link (WhatsApp etc). Whoever signs up with it is
-- synced with you straight away and lands in a chat with you.
-- Run AFTER 001–016 (SQL Editor → New query → paste → Run).
-- =========================================================================

create table if not exists public.invites (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null unique check (code ~ '^[a-z0-9]{8,16}$'),
  uses integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.invites enable row level security;
drop policy if exists "See your own invite" on public.invites;
create policy "See your own invite" on public.invites
  for select to authenticated using (user_id = (select auth.uid()));
-- No direct writes: only the functions below.

-- Your personal invite code (made the first time you ask).
create or replace function public.my_invite_code()
returns text language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select code into v_code from public.invites where user_id = auth.uid();
  if v_code is not null then return v_code; end if;
  loop
    v_code := substr(md5(random()::text || clock_timestamp()::text || auth.uid()::text), 1, 10);
    begin
      insert into public.invites (user_id, code) values (auth.uid(), v_code);
      return v_code;
    exception when unique_violation then
      -- Someone else got that code (or we raced ourselves): try again.
      select code into v_code from public.invites where user_id = auth.uid();
      if v_code is not null then return v_code; end if;
    end;
  end loop;
end;
$$;

-- Who sent this invite (shown on the sign-up screen, so it works before you have an account).
create or replace function public.invite_preview(p_code text)
returns table (display_name text, username text, avatar_url text)
language sql security definer set search_path = '' stable as $$
  select p.display_name, p.username, p.avatar_url
  from public.invites i join public.profiles p on p.id = i.user_id
  where i.code = lower(trim(coalesce(p_code, '')));
$$;
grant execute on function public.invite_preview(text) to anon, authenticated;

-- Use an invite: you're synced with whoever sent it, and you get your chat with them.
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
