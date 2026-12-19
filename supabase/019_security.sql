-- =========================================================================
-- Security tidy-up (from the Supabase Security Advisor).
--   1. Signed-out visitors can't call Pulse's functions, except the two the
--      sign-up screen needs (username check and invite preview).
--   2. Internal helpers and trigger functions can't be called from the app at all.
--      (Before this, anyone could call group_system_message and post a fake
--       "system" line into any chat as anyone.)
--   3. Functions added in future start locked to signed-out visitors too.
--   4. Nobody can list every file in the avatars and stickers buckets. Pictures
--      still show everywhere: public links don't need listing.
-- Run AFTER 001–018. Safe to run more than once.
-- =========================================================================

-- ---------- 1. Signed-out visitors ----------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
grant execute on function public.username_available(text) to anon;
grant execute on function public.invite_preview(text) to anon;

-- ---------- 2. Internal only (called by other functions, triggers or the server, never the app) ----------
revoke execute on function public.group_system_message(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.most_active_member(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.message_preview(text, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.ghost_receipts_on(uuid) from public, anon, authenticated;
revoke execute on function public.deliver_scheduled_messages() from public, anon, authenticated;
-- Trigger functions: triggers still run them (Postgres only checks this when a trigger is created).
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.on_message_inserted() from public, anon, authenticated;
revoke execute on function public.group_member_removed() from public, anon, authenticated;
revoke execute on function public.messages_effect_guard() from public, anon, authenticated;
revoke execute on function public.unsync_on_block() from public, anon, authenticated;
revoke execute on function public.prepare_report() from public, anon, authenticated;
revoke execute on function public.moments_set_times() from public, anon, authenticated;
-- Still needed by signed-in users, because the database's own safety rules use them:
-- is_member, chat_has_block, can_see_moments, is_aura (and the app's normal functions).

-- ---------- 3. Future functions ----------
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;

-- ---------- 4. No listing of the public picture buckets ----------
-- You can still see (and replace) your own files; everyone else's load through their public links.
drop policy if exists "Anyone can view avatars" on storage.objects;
drop policy if exists "See your own avatar files" on storage.objects;
create policy "See your own avatar files"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Read sticker files" on storage.objects;
drop policy if exists "See your own sticker files" on storage.objects;
create policy "See your own sticker files"
  on storage.objects for select to authenticated
  using (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);
