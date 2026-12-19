-- =========================================================================
-- Pulse Moments: photo, video and text posts that disappear after 24 hours.
-- Run AFTER 001–006 (SQL Editor → New query → paste → Run).
-- =========================================================================

-- Who can see someone's moments: themselves, and anyone they share a chat with (unless blocked).
create or replace function public.can_see_moments(p_author uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select p_author = auth.uid() or (
    exists (
      select 1 from public.chat_members a
      join public.chat_members b on b.chat_id = a.chat_id
      where a.user_id = auth.uid() and b.user_id = p_author
    )
    and not exists (
      select 1 from public.blocks k
      where (k.blocker_id = auth.uid() and k.blocked_id = p_author)
         or (k.blocker_id = p_author and k.blocked_id = auth.uid())
    )
  );
$$;

create table public.moments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('image', 'video', 'text')),
  media_path text,
  thumb_path text,
  body text not null default '' check (char_length(body) <= 700),
  bg text,
  duration_ms integer check (duration_ms between 0 and 120000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  check (kind = 'text' or media_path is not null),
  check (kind <> 'text' or char_length(trim(body)) > 0)
);
create index moments_user_idx on public.moments (user_id, created_at desc);
create index moments_expiry_idx on public.moments (expires_at);

-- Moments always last exactly 24 hours, whatever the app sends.
create function public.moments_set_times()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.created_at := now();
  new.expires_at := now() + interval '24 hours';
  return new;
end;
$$;
create trigger moments_before_insert before insert on public.moments
  for each row execute function public.moments_set_times();

alter table public.moments enable row level security;

create policy "See live moments of people you chat with (and all your own)"
  on public.moments for select to authenticated
  using (user_id = (select auth.uid()) or (expires_at > now() and public.can_see_moments(user_id)));
create policy "Post your own moments"
  on public.moments for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Delete your own moments"
  on public.moments for delete to authenticated using (user_id = (select auth.uid()));

-- ---------- VIEWS ----------
create table public.moment_views (
  moment_id uuid not null references public.moments(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (moment_id, viewer_id)
);
alter table public.moment_views enable row level security;

create policy "Record that you viewed a moment"
  on public.moment_views for insert to authenticated
  with check (
    viewer_id = (select auth.uid())
    and exists (
      select 1 from public.moments m
      where m.id = moment_id and m.user_id <> (select auth.uid())
        and m.expires_at > now() and public.can_see_moments(m.user_id)
    )
  );
create policy "See your own views, and who viewed your moments"
  on public.moment_views for select to authenticated
  using (
    viewer_id = (select auth.uid())
    or exists (select 1 from public.moments m where m.id = moment_id and m.user_id = (select auth.uid()))
  );

-- Everyone with live moments that I can see: me first, then people with new ones, then newest.
create function public.moments_feed()
returns table (user_id uuid, username text, display_name text, avatar_url text, badge text, total bigint, unseen bigint, latest_at timestamptz)
language sql security definer set search_path = '' stable as $$
  select
    p.id, p.username, p.display_name, p.avatar_url, p.badge,
    count(m.id),
    count(m.id) filter (where v.moment_id is null and m.user_id <> auth.uid()),
    max(m.created_at)
  from public.moments m
  join public.profiles p on p.id = m.user_id
  left join public.moment_views v on v.moment_id = m.id and v.viewer_id = auth.uid()
  where m.expires_at > now() and public.can_see_moments(m.user_id)
  group by p.id
  order by
    (p.id = auth.uid()) desc,
    (count(m.id) filter (where v.moment_id is null and m.user_id <> auth.uid()) > 0) desc,
    max(m.created_at) desc;
$$;

-- One person's live moments, oldest first, with whether I've seen each (and view counts on my own).
create function public.moments_of(p_user uuid)
returns table (
  id uuid, user_id uuid, kind text, media_path text, thumb_path text, body text, bg text,
  duration_ms integer, created_at timestamptz, expires_at timestamptz, seen boolean, views bigint
)
language sql security definer set search_path = '' stable as $$
  select
    m.id, m.user_id, m.kind, m.media_path, m.thumb_path, m.body, m.bg, m.duration_ms, m.created_at, m.expires_at,
    exists (select 1 from public.moment_views v where v.moment_id = m.id and v.viewer_id = auth.uid()),
    case when m.user_id = auth.uid()
      then (select count(*) from public.moment_views v where v.moment_id = m.id) end
  from public.moments m
  where m.user_id = p_user and m.expires_at > now() and public.can_see_moments(p_user)
  order by m.created_at asc;
$$;

-- Who viewed one of my moments.
create function public.moment_viewers(p_moment uuid)
returns table (id uuid, username text, display_name text, avatar_url text, badge text, viewed_at timestamptz)
language sql security definer set search_path = '' stable as $$
  select p.id, p.username, p.display_name, p.avatar_url, p.badge, v.viewed_at
  from public.moment_views v
  join public.moments m on m.id = v.moment_id
  join public.profiles p on p.id = v.viewer_id
  where v.moment_id = p_moment and m.user_id = auth.uid()
  order by v.viewed_at desc;
$$;

-- ---------- STORAGE ----------
-- Moment files live under moments/<user_id>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('moments', 'moments', false, 52428800, array['image/*', 'video/*'])
on conflict (id) do nothing;

create policy "See moment files of people you chat with"
  on storage.objects for select to authenticated
  using (bucket_id = 'moments' and public.can_see_moments(((storage.foldername(name))[1])::uuid));

create policy "Upload your own moment files"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'moments' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Delete your own moment files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'moments' and (storage.foldername(name))[1] = (select auth.uid())::text);
