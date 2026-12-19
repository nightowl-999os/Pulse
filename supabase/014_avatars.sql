-- =========================================================================
-- Pulse avatars (DiceBear "avataaars", free for personal and commercial use).
-- Each person's avatar is saved as a small recipe so it can be re-edited;
-- the picture itself is an SVG file in the public avatars bucket.
-- Run AFTER 001–013 (SQL Editor → New query → paste → Run).
-- =========================================================================

alter table public.profiles
  add column if not exists avatar_config jsonb
    check (avatar_config is null or pg_column_size(avatar_config) < 4000);

grant update (avatar_config) on public.profiles to authenticated;

-- Avatar stickers are SVG files too.
update storage.buckets
  set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
  where id = 'stickers';

update storage.buckets
  set allowed_mime_types = array['image/*', 'image/svg+xml']
  where id = 'avatars';
