-- 021: let chosen accounts (e.g. the Google Play reviewer's) log in without the emailed code.
-- Everyone else still gets a code. Only you can change the list (SQL Editor); the app can only
-- ask "do I skip the code?" about the account that just entered its password.
--
-- To add the review account, run (with its email):
--   insert into public.login_code_skip (email) values (lower('you+pulsereview@gmail.com')) on conflict do nothing;
-- To remove it later:
--   delete from public.login_code_skip where email = lower('you+pulsereview@gmail.com');

create table if not exists public.login_code_skip (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
alter table public.login_code_skip enable row level security; -- no policies: the app can't read it
revoke all on public.login_code_skip from public, anon, authenticated;

create or replace function public.skip_login_code()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.login_code_skip s
    join auth.users u on lower(u.email) = s.email
    where u.id = auth.uid()
  );
$$;

revoke all on function public.skip_login_code() from public, anon;
grant execute on function public.skip_login_code() to authenticated;
