-- =========================================================================
-- Web notifications: browsers that said "Allow" to Pulse notifications.
-- Run AFTER 001–017 (SQL Editor → New query → paste → Run).
-- =========================================================================

create table if not exists public.web_push_subscriptions (
  endpoint text primary key check (char_length(endpoint) between 10 and 1000),
  user_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists web_push_user_idx on public.web_push_subscriptions (user_id);
alter table public.web_push_subscriptions enable row level security;
drop policy if exists "See your own web notification devices" on public.web_push_subscriptions;
create policy "See your own web notification devices" on public.web_push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

-- Save this browser for notifications (or move it to whoever is logged in now).
create or replace function public.register_web_push(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' then raise exception 'Invalid subscription'; end if;
  insert into public.web_push_subscriptions (endpoint, user_id, p256dh, auth, user_agent, updated_at)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, left(p_ua, 200), now())
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, updated_at = now();
end;
$$;

-- Stop notifying this browser (turning notifications off, or logging out).
create or replace function public.unregister_web_push(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.web_push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;
