-- Pulse 026: small speed-ups (already applied to the live database on 14 Dec 2026). Safe to run again.
drop policy if exists "own hidden" on public.hidden_messages;
create policy "own hidden" on public.hidden_messages for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own stars" on public.starred_messages;
create policy "own stars" on public.starred_messages for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own notify settings" on public.notify_settings;
create policy "own notify settings" on public.notify_settings for select to authenticated using (user_id = (select auth.uid()));

create index if not exists hidden_messages_message_idx on public.hidden_messages (message_id);
create index if not exists starred_messages_message_idx on public.starred_messages (message_id);
create index if not exists messages_reply_to_idx on public.messages (reply_to) where reply_to is not null;
create index if not exists chats_pinned_message_idx on public.chats (pinned_message_id) where pinned_message_id is not null;
create index if not exists read_state_user_idx on public.read_state (user_id);
create index if not exists scheduled_messages_chat_idx on public.scheduled_messages (chat_id);
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);
