-- =========================================================================
-- Pulse: edit messages (15 minutes) and stickers (Pulse pack + your own).
-- Run AFTER 001–012 (SQL Editor → New query → paste → Run).
-- =========================================================================

-- ---------- EDITING ----------
alter table public.messages add column if not exists edited_at timestamptz;

-- The chat-list preview text for a message (shared by new messages and edits).
create or replace function public.message_preview(p_type text, p_body text, p_media_kind text, p_together boolean)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_type = 'system' then p_body
    when p_type = 'sticker' then '🎨 Sticker'
    when p_type = 'voice' then '🎤 Voice note'
    when p_type = 'pulse' then '💓 Pulse'
    when p_type = 'capsule' then '⏳ Time capsule'
    when p_type = 'snap' and p_together then '✨ Together snap'
    when p_type = 'snap' and p_media_kind = 'video' then '📸 Video snap'
    when p_type = 'snap' then '📸 Snap'
    when p_type = 'video' then '🎥 ' || coalesce(nullif(p_body, ''), 'Video')
    when p_type = 'image' then '📷 ' || coalesce(nullif(p_body, ''), 'Photo')
    else left(p_body, 120)
  end;
$$;

create or replace function public.on_message_inserted()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_preview text; v_group boolean; v_name text;
begin
  v_preview := public.message_preview(new.type, new.body, new.media_kind, new.together_only);
  select is_group into v_group from public.chats where id = new.chat_id;
  if v_group and new.type <> 'system' then
    select display_name into v_name from public.profiles where id = new.sender_id;
    v_preview := coalesce(v_name, 'Someone') || ': ' || v_preview;
  end if;

  update public.chats set
    last_message_at = new.created_at,
    last_message_sender = new.sender_id,
    last_message_preview = v_preview
  where id = new.chat_id;

  update public.chat_members set last_read_at = new.created_at
  where chat_id = new.chat_id and user_id = new.sender_id;
  return new;
end;
$$;

-- Edit your own text message (or a photo/video caption) within 15 minutes of sending it.
create or replace function public.edit_message(p_message uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_msg public.messages; v_body text := trim(coalesce(p_body, '')); v_group boolean; v_name text; v_preview text;
begin
  select * into v_msg from public.messages where id = p_message;
  if v_msg.id is null or v_msg.sender_id <> auth.uid() then raise exception 'You can only edit your own messages'; end if;
  if v_msg.deleted then raise exception 'This message was deleted'; end if;
  if v_msg.type not in ('text', 'image', 'video') then raise exception 'This kind of message can’t be edited'; end if;
  if v_msg.created_at < now() - interval '15 minutes' then raise exception 'Messages can only be edited for 15 minutes after sending'; end if;
  if v_msg.type = 'text' and v_body = '' then raise exception 'A message can’t be empty'; end if;
  if char_length(v_body) > 4000 then raise exception 'That’s too long'; end if;
  if public.chat_has_block(v_msg.chat_id) then raise exception 'You can’t message this person'; end if;

  update public.messages set body = v_body, edited_at = now() where id = p_message;

  -- If it's the newest message, update the chat-list preview too.
  if exists (select 1 from public.chats where id = v_msg.chat_id and last_message_at = v_msg.created_at) then
    v_preview := public.message_preview(v_msg.type, v_body, v_msg.media_kind, v_msg.together_only);
    select is_group into v_group from public.chats where id = v_msg.chat_id;
    if v_group then
      select display_name into v_name from public.profiles where id = v_msg.sender_id;
      v_preview := coalesce(v_name, 'Someone') || ': ' || v_preview;
    end if;
    update public.chats set last_message_preview = v_preview where id = v_msg.chat_id;
  end if;
end;
$$;

-- ---------- STICKERS ----------
alter table public.messages drop constraint if exists messages_type_check;
alter table public.messages
  add constraint messages_type_check
  check (type in ('text', 'image', 'video', 'snap', 'pulse', 'capsule', 'system', 'voice', 'sticker'));

-- Sticker images are public files with unguessable names (so they show in any chat).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stickers', 'stickers', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

create policy "Add sticker files to your own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Delete your own sticker files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Read sticker files"
  on storage.objects for select to authenticated
  using (bucket_id = 'stickers');

-- Your sticker collection (ones you made, and ones you saved from chats).
create table if not exists public.user_stickers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  path text not null,
  created_at timestamptz not null default now(),
  unique (user_id, path)
);
alter table public.user_stickers enable row level security;
create policy "See your own stickers" on public.user_stickers for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Remove your own stickers" on public.user_stickers for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.add_sticker(p_path text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if split_part(p_path, '/', 1) <> auth.uid()::text then raise exception 'Not allowed'; end if;
  if (select count(*) from public.user_stickers where user_id = auth.uid()) >= 120 then
    raise exception 'You have 120 stickers, the most you can keep. Remove some first.';
  end if;
  insert into public.user_stickers (user_id, path) values (auth.uid(), p_path)
    on conflict (user_id, path) do update set created_at = now()
    returning id into v_id;
  return v_id;
end;
$$;
