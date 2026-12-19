-- 022: more Pulse Aura perks.
--   1. Custom badge: members pick the badge shown after their name (everyone sees it).
--   2. Stealth moments: members can watch moments without showing up in the viewers list.
-- Safe to run more than once.

-- ---------- 1. CUSTOM BADGE ----------
alter table public.profiles add column if not exists aura_badge text;

alter table public.profiles drop constraint if exists profiles_aura_badge_check;
alter table public.profiles add constraint profiles_aura_badge_check check (
  aura_badge is null or aura_badge in (
    'gem', 'gem-gold', 'gem-rose', 'gem-ice', 'gem-mint', 'gem-fire',
    'crown', 'fire', 'diamond', 'bolt', 'moon', 'butterfly', 'star', 'heart', 'rocket', 'skull'
  )
);

grant update (aura_badge) on public.profiles to authenticated;

-- Only members can pick a badge (anyone can clear theirs).
create or replace function public.profiles_aura_badge_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.aura_badge is distinct from old.aura_badge
     and new.aura_badge is not null
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     and not public.is_aura(new.id) then
    raise exception 'Custom badges are a Pulse Aura perk' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.profiles_aura_badge_guard() from public, anon, authenticated;

drop trigger if exists profiles_aura_badge_guard on public.profiles;
create trigger profiles_aura_badge_guard
  before update of aura_badge on public.profiles
  for each row execute function public.profiles_aura_badge_guard();

-- ---------- 2. STEALTH MOMENTS ----------
alter table public.aura_settings add column if not exists ghost_moments boolean not null default false;

-- Moments you watched in stealth: only you can tell you've seen them (no viewer list entry).
create table if not exists public.moment_seen (
  moment_id uuid not null references public.moments(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (moment_id, viewer_id)
);
alter table public.moment_seen enable row level security; -- no policies: only the functions below touch it
revoke all on public.moment_seen from public, anon, authenticated;

create or replace function public.moment_seen_by_me(p_moment uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.moment_views v where v.moment_id = p_moment and v.viewer_id = auth.uid())
      or exists (select 1 from public.moment_seen s where s.moment_id = p_moment and s.viewer_id = auth.uid());
$$;
revoke all on function public.moment_seen_by_me(uuid) from public, anon, authenticated;

create or replace function public.view_moment(p_moment uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.moments m
    where m.id = p_moment and m.user_id <> auth.uid()
      and (m.expires_at > now() or (m.pinned and public.is_aura(m.user_id)))
      and public.can_view_moment(m.id)
  ) then return; end if;

  -- Stealth: remember it privately, and don't tell the owner.
  if public.is_aura(auth.uid())
     and coalesce((select s.ghost_moments from public.aura_settings s where s.user_id = auth.uid()), false) then
    insert into public.moment_seen (moment_id, viewer_id) values (p_moment, auth.uid())
    on conflict (moment_id, viewer_id) do update set seen_at = now();
    return;
  end if;

  insert into public.moment_views (moment_id, viewer_id) values (p_moment, auth.uid())
  on conflict (moment_id, viewer_id) do update
    set watch_count = public.moment_views.watch_count + 1, last_viewed_at = now()
    where public.moment_views.last_viewed_at < now() - interval '20 seconds';
end;
$$;

create or replace function public.moments_feed()
returns table (user_id uuid, username text, display_name text, avatar_url text, badge text, total bigint, unseen bigint, latest_at timestamptz)
language sql security definer set search_path = '' stable as $$
  select
    p.id, p.username, p.display_name, p.avatar_url, p.badge,
    count(m.id),
    count(m.id) filter (where m.user_id <> auth.uid() and not public.moment_seen_by_me(m.id)),
    max(m.created_at)
  from public.moments m
  join public.profiles p on p.id = m.user_id
  where m.expires_at > now() and public.can_view_moment(m.id)
  group by p.id
  order by
    (p.id = auth.uid()) desc,
    (count(m.id) filter (where m.user_id <> auth.uid() and not public.moment_seen_by_me(m.id)) > 0) desc,
    max(m.created_at) desc;
$$;

create or replace function public.moments_of(p_user uuid)
returns table (
  id uuid, user_id uuid, kind text, media_path text, thumb_path text, body text, bg text,
  duration_ms integer, created_at timestamptz, expires_at timestamptz, seen boolean, views bigint,
  replays bigint, pinned boolean, hours integer, audience text, mentions uuid[]
)
language sql security definer set search_path = '' stable as $$
  select
    m.id, m.user_id, m.kind, m.media_path, m.thumb_path, m.body, m.bg, m.duration_ms, m.created_at, m.expires_at,
    public.moment_seen_by_me(m.id),
    case when m.user_id = auth.uid()
      then (select count(*) from public.moment_views v where v.moment_id = m.id) end,
    case when m.user_id = auth.uid() and public.is_aura(auth.uid())
      then (select coalesce(sum(v.watch_count - 1), 0) from public.moment_views v where v.moment_id = m.id) end,
    m.pinned, m.hours, m.audience, m.mentions
  from public.moments m
  where m.user_id = p_user and m.expires_at > now() and public.can_view_moment(m.id)
  order by m.created_at asc;
$$;

create or replace function public.pinned_moments(p_user uuid)
returns table (
  id uuid, user_id uuid, kind text, media_path text, thumb_path text, body text, bg text,
  duration_ms integer, created_at timestamptz, expires_at timestamptz, seen boolean, views bigint,
  replays bigint, pinned boolean, hours integer, audience text, mentions uuid[]
)
language sql security definer set search_path = '' stable as $$
  select
    m.id, m.user_id, m.kind, m.media_path, m.thumb_path, m.body, m.bg, m.duration_ms, m.created_at, m.expires_at,
    public.moment_seen_by_me(m.id),
    case when m.user_id = auth.uid()
      then (select count(*) from public.moment_views v where v.moment_id = m.id) end,
    case when m.user_id = auth.uid() and public.is_aura(auth.uid())
      then (select coalesce(sum(v.watch_count - 1), 0) from public.moment_views v where v.moment_id = m.id) end,
    m.pinned, m.hours, m.audience, m.mentions
  from public.moments m
  where m.user_id = p_user and m.pinned and public.is_aura(p_user) and public.can_view_moment(m.id)
  order by m.created_at desc;
$$;

revoke all on function public.view_moment(uuid) from public, anon;
revoke all on function public.moments_feed() from public, anon;
revoke all on function public.moments_of(uuid) from public, anon;
revoke all on function public.pinned_moments(uuid) from public, anon;
grant execute on function public.view_moment(uuid) to authenticated;
grant execute on function public.moments_feed() to authenticated;
grant execute on function public.moments_of(uuid) to authenticated;
grant execute on function public.pinned_moments(uuid) to authenticated;

-- ---------- 3. LONGER VOICE NOTES ----------
-- Voice notes: up to 5 minutes, or 15 for Aura members.
alter table public.messages drop constraint if exists messages_duration_ms_check;
alter table public.messages add constraint messages_duration_ms_check check (duration_ms between 0 and 900000);

create or replace function public.messages_voice_length_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.type = 'voice' and coalesce(new.duration_ms, 0) > 305000 and not public.is_aura(new.sender_id) then
    raise exception 'Voice notes over 5 minutes are a Pulse Aura perk' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.messages_voice_length_guard() from public, anon, authenticated;

drop trigger if exists messages_voice_length_guard on public.messages;
create trigger messages_voice_length_guard
  before insert on public.messages
  for each row execute function public.messages_voice_length_guard();
