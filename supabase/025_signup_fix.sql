-- Pulse 025: fixes for people stuck half-signed-up.
-- Someone who signs up but never enters the email code was left with an account that wasn't
-- confirmed, and their username looked "taken" (by themselves) when they tried again.
--   • A username held by an unconfirmed sign-up older than 30 minutes counts as free again.
--   • Signing up with such a username clears the old unconfirmed sign-up first.
--   • Unconfirmed sign-ups older than 7 days are cleaned up every hour.
-- Safe to run more than once.

-- An account that never confirmed its email, from more than 30 minutes ago.
create or replace function public.is_stale_signup(p_user uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1 from auth.users u
    where u.id = p_user and u.email_confirmed_at is null and u.created_at < now() - interval '30 minutes'
  );
$$;
revoke execute on function public.is_stale_signup(uuid) from public, anon, authenticated;

create or replace function public.username_available(p_username text)
returns boolean language sql security definer set search_path = '' stable as $$
  select not public.is_reserved_username(p_username)
     and not exists (
       select 1 from public.profiles p
       where p.username = lower(trim(p_username)) and not public.is_stale_signup(p.id)
     );
$$;
grant execute on function public.username_available(text) to anon, authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_username text := lower(trim(new.raw_user_meta_data ->> 'username'));
  v_old uuid;
begin
  if public.is_reserved_username(v_username) then
    raise exception 'That username is reserved';
  end if;
  -- The username belongs to an old sign-up that never confirmed: free it up.
  select p.id into v_old from public.profiles p
  where p.username = v_username and p.id <> new.id and public.is_stale_signup(p.id);
  if v_old is not null then
    delete from auth.users where id = v_old;
  end if;
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    v_username,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), v_username), 40)
  );
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Hourly clean-up of sign-ups that never confirmed (older than 7 days).
create or replace function public.cleanup_unconfirmed_signups()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_count integer := 0;
begin
  for v_id in
    select id from auth.users
    where email_confirmed_at is null and created_at < now() - interval '7 days'
    limit 500
  loop
    begin
      delete from auth.users where id = v_id;
      v_count := v_count + 1;
    exception when others then
      null; -- skip anything that can't be removed; try again next hour
    end;
  end loop;
  return v_count;
end;
$$;
revoke execute on function public.cleanup_unconfirmed_signups() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('pulse-cleanup-signups')
      where exists (select 1 from cron.job where jobname = 'pulse-cleanup-signups');
    perform cron.schedule('pulse-cleanup-signups', '17 * * * *', 'select public.cleanup_unconfirmed_signups();');
  end if;
end;
$$;
