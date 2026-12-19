-- =========================================================================
-- Pulse safety features: blocking, reporting.
-- Run this AFTER schema.sql (SQL Editor → New query → paste → Run).
-- =========================================================================

-- ---------- BLOCKING ----------
create table public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.blocks enable row level security;

create policy "Users see who they blocked"
  on public.blocks for select to authenticated using (blocker_id = (select auth.uid()));
create policy "Users can block someone"
  on public.blocks for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "Users can unblock someone"
  on public.blocks for delete to authenticated using (blocker_id = (select auth.uid()));

-- True if either person in the chat has blocked the other.
create function public.chat_has_block(p_chat uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1
    from public.chat_members a
    join public.chat_members b on b.chat_id = a.chat_id and b.user_id <> a.user_id
    join public.blocks k on k.blocker_id = a.user_id and k.blocked_id = b.user_id
    where a.chat_id = p_chat
  );
$$;

-- Nobody can send messages into a chat where a block exists.
drop policy "Members can send messages as themselves" on public.messages;
create policy "Members can send messages as themselves"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_member(chat_id)
    and not public.chat_has_block(chat_id)
    and reactions = '{}'::jsonb
    and viewed_at is null
    and deleted = false
  );

create function public.block_status(p_other uuid)
returns table (i_blocked boolean, blocked_me boolean)
language sql security definer set search_path = '' stable as $$
  select
    exists (select 1 from public.blocks where blocker_id = auth.uid() and blocked_id = p_other),
    exists (select 1 from public.blocks where blocker_id = p_other and blocked_id = auth.uid());
$$;

create function public.my_blocked_users()
returns table (id uuid, username text, display_name text, avatar_url text, blocked_at timestamptz)
language sql security definer set search_path = '' stable as $$
  select p.id, p.username, p.display_name, p.avatar_url, b.created_at
  from public.blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

-- ---------- REPORTING ----------
-- You review these in Table Editor → reports. Reports outlive deleted messages and accounts.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid default auth.uid() references public.profiles(id) on delete set null,
  reported_user_id uuid references public.profiles(id) on delete set null,
  message_id uuid references public.messages(id) on delete set null,
  message_snapshot text,
  reason text not null check (reason in ('spam', 'harassment', 'sexual', 'hate', 'violence', 'scam', 'other')),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'actioned')),
  created_at timestamptz not null default now()
);

alter table public.reports enable row level security;

create policy "Users can file reports"
  on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and status = 'open');
-- No select policy: only you (in the dashboard) can read reports.

-- Fill in who sent the reported message and keep a copy of it as evidence.
create function public.prepare_report()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_chat uuid; v_sender uuid; v_type text; v_body text; v_path text;
begin
  new.message_snapshot := null;
  if new.message_id is not null then
    select chat_id, sender_id, type, body, image_path
      into v_chat, v_sender, v_type, v_body, v_path
      from public.messages where id = new.message_id;
    if v_chat is null or not public.is_member(v_chat) then
      raise exception 'Not allowed';
    end if;
    new.reported_user_id := v_sender;
    new.message_snapshot := case
      when v_type = 'text' then v_body
      else '[' || v_type || coalesce(': media/' || v_path, '') || '] ' || v_body
    end;
  end if;
  if new.reported_user_id is null then raise exception 'Nothing to report'; end if;
  if new.reported_user_id = auth.uid() then raise exception 'You can’t report yourself'; end if;
  return new;
end;
$$;

create trigger reports_before_insert
  before insert on public.reports
  for each row execute function public.prepare_report();
