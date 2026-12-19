-- =========================================================================
-- Pulse: files, @mentions, moment audiences, and real moment replies.
--   • Send documents and other files in chats (type 'file')
--   • @mention people in chats and moments (they get a notification)
--   • Choose who sees each moment: all syncs, close friends, or picked people
--   • Replying to a moment sends a message that shows the moment it's about
-- Run AFTER 001–019 (SQL Editor → New query → paste → Run). Safe to run twice.
-- =========================================================================

-- ---------- 1. FILES ----------
alter table public.messages add column if not exists file_name text;
alter table public.messages add column if not exists file_size bigint;
alter table public.messages add column if not exists mime_type text;
alter table public.messages drop constraint if exists messages_file_check;
alter table public.messages add constraint messages_file_check check (
  (file_name is null or char_length(file_name) <= 200)
  and (mime_type is null or char_length(mime_type) <= 120)
  and (file_size is null or file_size between 0 and 52428800)
);

alter table public.messages drop constraint if exists messages_type_check;
alter table public.messages add constraint messages_type_check
  check (type in ('text', 'image', 'video', 'snap', 'pulse', 'capsule', 'system', 'voice', 'sticker', 'file'));

create or replace function public.message_preview(p_type text, p_body text, p_media_kind text, p_together boolean)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_type = 'system' then p_body
    when p_type = 'sticker' then '🎨 Sticker'
    when p_type = 'voice' then '🎤 Voice note'
    when p_type = 'pulse' then '💓 Pulse'
    when p_type = 'capsule' then '⏳ Time capsule'
    when p_type = 'file' then '📎 ' || coalesce(nullif(p_body, ''), 'File')
    when p_type = 'snap' and p_together then '✨ Together snap'
    when p_type = 'snap' and p_media_kind = 'video' then '📸 Video snap'
    when p_type = 'snap' then '📸 Snap'
    when p_type = 'video' then '🎥 ' || coalesce(nullif(p_body, ''), 'Video')
    when p_type = 'image' then '📷 ' || coalesce(nullif(p_body, ''), 'Photo')
    else left(p_body, 120)
  end;
$$;
revoke execute on function public.message_preview(text, text, text, boolean) from public, anon, authenticated;

-- Common file types (no apps or web pages, for safety). Max 50 MB (free plan limit).
update storage.buckets set allowed_mime_types = array[
  'image/*', 'video/*', 'audio/*',
  'application/pdf', 'text/plain', 'text/csv', 'application/rtf',
  'application/zip', 'application/x-zip-compressed', 'application/x-rar-compressed', 'application/vnd.rar', 'application/x-7z-compressed',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.spreadsheet', 'application/vnd.oasis.opendocument.presentation',
  'application/epub+zip', 'application/json'
] where id = 'media';

-- ---------- 2. MOMENT AUDIENCES ----------
alter table public.moments add column if not exists audience text not null default 'syncs';
alter table public.moments drop constraint if exists moments_audience_check;
alter table public.moments add constraint moments_audience_check check (audience in ('syncs', 'close', 'custom'));
alter table public.moments add column if not exists mentions uuid[];

-- Your close friends list (only you can see it).
create table if not exists public.close_friends (
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, friend_id),
  check (owner_id <> friend_id)
);
alter table public.close_friends enable row level security;
drop policy if exists "Manage your close friends" on public.close_friends;
create policy "Manage your close friends" on public.close_friends
  for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- "Only these people" moments.
create table if not exists public.moment_audience (
  moment_id uuid not null references public.moments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (moment_id, user_id)
);
alter table public.moment_audience enable row level security;
drop policy if exists "Choose who sees your moment" on public.moment_audience;
create policy "Choose who sees your moment" on public.moment_audience
  for all to authenticated
  using (exists (select 1 from public.moments m where m.id = moment_id and m.user_id = (select auth.uid())))
  with check (exists (select 1 from public.moments m where m.id = moment_id and m.user_id = (select auth.uid())));

-- Can I see this moment? (Your own: always. Others: synced, not blocked, and in its audience.
-- People tagged in it can always see it.)
create or replace function public.can_view_moment(p_moment uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1 from public.moments m
    where m.id = p_moment
      and (
        m.user_id = auth.uid()
        or (
          public.can_see_moments(m.user_id)
          and (
            m.audience = 'syncs'
            or auth.uid() = any(coalesce(m.mentions, '{}'))
            or (m.audience = 'close' and exists (
                  select 1 from public.close_friends c where c.owner_id = m.user_id and c.friend_id = auth.uid()))
            or (m.audience = 'custom' and exists (
                  select 1 from public.moment_audience a where a.moment_id = m.id and a.user_id = auth.uid()))
          )
        )
      )
  );
$$;

-- Tags: only people you're synced with, up to 20.
create or replace function public.moments_mentions_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.mentions is not null then
    new.mentions := (
      select array_agg(distinct u) from (
        select u from unnest(new.mentions) u
        where u <> new.user_id and public.are_synced(new.user_id, u)
        limit 20
      ) x
    );
  end if;
  return new;
end;
$$;
drop trigger if exists moments_mentions_guard on public.moments;
create trigger moments_mentions_guard before insert on public.moments
  for each row execute function public.moments_mentions_guard();
revoke execute on function public.moments_mentions_guard() from public, anon, authenticated;

drop policy if exists "See live moments of people you chat with (and all your own)" on public.moments;
create policy "See live moments of people you chat with (and all your own)"
  on public.moments for select to authenticated
  using (
    user_id = (select auth.uid())
    or ((expires_at > now() or (pinned and public.is_aura(user_id))) and public.can_view_moment(id))
  );

drop policy if exists "See moment files of people you chat with" on storage.objects;
create policy "See moment files of people you chat with"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'moments' and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.moments m
        where (m.media_path = name or m.thumb_path = name) and public.can_view_moment(m.id)
      )
    )
  );

drop policy if exists "Record that you viewed a moment" on public.moment_views;
create policy "Record that you viewed a moment"
  on public.moment_views for insert to authenticated
  with check (
    viewer_id = (select auth.uid())
    and exists (
      select 1 from public.moments m
      where m.id = moment_id and m.user_id <> (select auth.uid())
        and m.expires_at > now() and public.can_view_moment(m.id)
    )
  );

create or replace function public.view_moment(p_moment uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.moments m
    where m.id = p_moment and m.user_id <> auth.uid()
      and (m.expires_at > now() or (m.pinned and public.is_aura(m.user_id)))
      and public.can_view_moment(m.id)
  ) then return; end if;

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
    count(m.id) filter (where v.moment_id is null and m.user_id <> auth.uid()),
    max(m.created_at)
  from public.moments m
  join public.profiles p on p.id = m.user_id
  left join public.moment_views v on v.moment_id = m.id and v.viewer_id = auth.uid()
  where m.expires_at > now() and public.can_view_moment(m.id)
  group by p.id
  order by
    (p.id = auth.uid()) desc,
    (count(m.id) filter (where v.moment_id is null and m.user_id <> auth.uid()) > 0) desc,
    max(m.created_at) desc;
$$;

drop function if exists public.moments_of(uuid);
create function public.moments_of(p_user uuid)
returns table (
  id uuid, user_id uuid, kind text, media_path text, thumb_path text, body text, bg text,
  duration_ms integer, created_at timestamptz, expires_at timestamptz, seen boolean, views bigint,
  replays bigint, pinned boolean, hours integer, audience text, mentions uuid[]
)
language sql security definer set search_path = '' stable as $$
  select
    m.id, m.user_id, m.kind, m.media_path, m.thumb_path, m.body, m.bg, m.duration_ms, m.created_at, m.expires_at,
    exists (select 1 from public.moment_views v where v.moment_id = m.id and v.viewer_id = auth.uid()),
    case when m.user_id = auth.uid()
      then (select count(*) from public.moment_views v where v.moment_id = m.id) end,
    case when m.user_id = auth.uid() and public.is_aura(auth.uid())
      then (select coalesce(sum(v.watch_count - 1), 0) from public.moment_views v where v.moment_id = m.id) end,
    m.pinned, m.hours, m.audience, m.mentions
  from public.moments m
  where m.user_id = p_user and m.expires_at > now() and public.can_view_moment(m.id)
  order by m.created_at asc;
$$;

drop function if exists public.pinned_moments(uuid);
create function public.pinned_moments(p_user uuid)
returns table (
  id uuid, user_id uuid, kind text, media_path text, thumb_path text, body text, bg text,
  duration_ms integer, created_at timestamptz, expires_at timestamptz, seen boolean, views bigint,
  replays bigint, pinned boolean, hours integer, audience text, mentions uuid[]
)
language sql security definer set search_path = '' stable as $$
  select
    m.id, m.user_id, m.kind, m.media_path, m.thumb_path, m.body, m.bg, m.duration_ms, m.created_at, m.expires_at,
    exists (select 1 from public.moment_views v where v.moment_id = m.id and v.viewer_id = auth.uid()),
    case when m.user_id = auth.uid()
      then (select count(*) from public.moment_views v where v.moment_id = m.id) end,
    case when m.user_id = auth.uid() and public.is_aura(auth.uid())
      then (select coalesce(sum(v.watch_count - 1), 0) from public.moment_views v where v.moment_id = m.id) end,
    m.pinned, m.hours, m.audience, m.mentions
  from public.moments m
  where m.user_id = p_user and m.pinned and public.is_aura(p_user) and public.can_view_moment(m.id)
  order by m.created_at desc;
$$;

-- ---------- 3. MENTIONS + MOMENT REPLIES ON MESSAGES ----------
alter table public.messages add column if not exists mentions uuid[];
alter table public.messages add column if not exists moment_ref jsonb;

-- Keeps mentions honest (only people in the chat) and fills in moment replies from the real moment.
create or replace function public.messages_social_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare m public.moments;
begin
  if new.mentions is not null then
    new.mentions := (
      select array_agg(distinct u) from (
        select u from unnest(new.mentions) u
        where u <> new.sender_id
          and exists (select 1 from public.chat_members c where c.chat_id = new.chat_id and c.user_id = u)
        limit 20
      ) x
    );
  end if;

  if new.moment_ref is not null then
    select * into m from public.moments where id = (new.moment_ref->>'moment_id')::uuid;
    if m.id is null
       or m.user_id = new.sender_id
       or not exists (select 1 from public.chat_members c where c.chat_id = new.chat_id and c.user_id = m.user_id)
       or not public.can_view_moment(m.id) then
      new.moment_ref := null;
    else
      new.moment_ref := jsonb_build_object(
        'moment_id', m.id,
        'author_id', m.user_id,
        'kind', m.kind,
        'thumb', coalesce(m.thumb_path, case when m.kind = 'image' then m.media_path end),
        'bg', m.bg,
        'text', left(m.body, 80),
        'expires_at', m.expires_at
      );
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists messages_social_guard on public.messages;
create trigger messages_social_guard before insert on public.messages
  for each row execute function public.messages_social_guard();
revoke execute on function public.messages_social_guard() from public, anon, authenticated;

-- Let the app read moments' audience settings for its own moments (for the composer).
grant execute on function public.can_view_moment(uuid) to authenticated;
