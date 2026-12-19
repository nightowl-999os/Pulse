-- =========================================================================
-- Pulse: change your username (once every 7 days), with reserved names.
-- Run AFTER 001–009 (SQL Editor → New query → paste → Run).
-- =========================================================================

alter table public.profiles add column if not exists username_changed_at timestamptz;

-- Names nobody can take, so no one can pose as Pulse staff.
create or replace function public.is_reserved_username(p_username text)
returns boolean language sql immutable set search_path = '' as $$
  select lower(trim(p_username)) in (
    'pulse', 'pulseapp', 'pulse_app', 'pulse.app', 'pulseofficial', 'pulse_official',
    'admin', 'administrator', 'support', 'help', 'helpdesk', 'official', 'team', 'staff',
    'ceo', 'founder', 'moderator', 'mod', 'system', 'root', 'security', 'safety', 'verified'
  );
$$;

-- Signup's live check now also says reserved names aren't available.
create or replace function public.username_available(p_username text)
returns boolean language sql security definer set search_path = '' stable as $$
  select not public.is_reserved_username(p_username)
     and not exists (select 1 from public.profiles where username = lower(trim(p_username)));
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- New accounts can't use reserved names either.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_username text := lower(trim(new.raw_user_meta_data ->> 'username'));
begin
  if public.is_reserved_username(v_username) then
    raise exception 'That username is reserved';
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

-- Change your own username.
create or replace function public.change_username(p_username text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_new text := regexp_replace(lower(trim(coalesce(p_username, ''))), '^@', '');
  v_current text;
  v_last timestamptz;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if v_new !~ '^[a-z0-9_.]{3,20}$' then
    raise exception 'Usernames are 3–20 characters: letters, numbers, dots and underscores';
  end if;
  if public.is_reserved_username(v_new) then raise exception 'That username is reserved'; end if;

  select username, username_changed_at into v_current, v_last from public.profiles where id = auth.uid();
  if v_current = v_new then return v_new; end if;
  if v_last is not null and v_last > now() - interval '7 days' then
    raise exception 'You can change your username again on %', to_char(v_last + interval '7 days', 'DD Mon YYYY');
  end if;
  if exists (select 1 from public.profiles where username = v_new) then
    raise exception '@% is taken', v_new;
  end if;

  update public.profiles set username = v_new, username_changed_at = now() where id = auth.uid();
  return v_new;
exception
  when unique_violation then raise exception '@% is taken', v_new;
end;
$$;
