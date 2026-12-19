-- =========================================================================
-- Pulse: push notifications.
-- Run AFTER the earlier SQL files (SQL Editor → New query → paste → Run).
-- =========================================================================

-- One row per phone that allowed notifications.
create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text,
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
-- No policies: the app uses the two functions below, and only the server reads tokens.

-- Save this phone's token for the signed-in user (moves it over if another account used this phone).
create function public.register_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if p_token is null or char_length(p_token) > 300 then raise exception 'Invalid token'; end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), left(p_platform, 20), now())
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;

-- Stop sending to this phone (used when logging out).
create function public.unregister_push_token(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;
