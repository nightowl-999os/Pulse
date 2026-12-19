-- =========================================================================
-- Pulse: video messages and video snaps.
-- Run AFTER schema.sql and 002_safety.sql (SQL Editor → New query → Run).
-- =========================================================================

-- New columns: what kind of media a message holds, its preview image, and length.
alter table public.messages
  add column if not exists media_kind text check (media_kind in ('image', 'video')),
  add column if not exists thumb_path text,
  add column if not exists duration_ms integer check (duration_ms between 0 and 600000);

-- Allow the new "video" message type.
alter table public.messages drop constraint if exists messages_type_check;
alter table public.messages
  add constraint messages_type_check check (type in ('text', 'image', 'video', 'snap'));

-- Older photo messages and snaps are images.
update public.messages set media_kind = 'image'
  where media_kind is null and type in ('image', 'snap') and image_path is not null;

-- Chat list preview text for videos.
create or replace function public.on_message_inserted()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.chats set
    last_message_at = new.created_at,
    last_message_sender = new.sender_id,
    last_message_preview = case
      when new.type = 'snap' and new.media_kind = 'video' then '📸 Video snap'
      when new.type = 'snap' then '📸 Snap'
      when new.type = 'video' then '🎥 ' || coalesce(nullif(new.body, ''), 'Video')
      when new.type = 'image' then '📷 ' || coalesce(nullif(new.body, ''), 'Photo')
      else left(new.body, 120)
    end
  where id = new.chat_id;

  update public.chat_members set last_read_at = new.created_at
  where chat_id = new.chat_id and user_id = new.sender_id;
  return new;
end;
$$;

-- Deleting a message or finishing a snap also clears its preview image.
create or replace function public.delete_message(p_message uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_path text;
begin
  select image_path into v_path from public.messages
    where id = p_message and sender_id = auth.uid();
  if not found then raise exception 'Not allowed'; end if;

  update public.messages
    set deleted = true, body = '', image_path = null, thumb_path = null, reactions = '{}'::jsonb
    where id = p_message;
  return v_path;
end;
$$;

create or replace function public.finish_snap(p_message uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_path text; v_chat uuid;
begin
  select image_path, chat_id into v_path, v_chat from public.messages
    where id = p_message and type = 'snap' and sender_id <> auth.uid() and viewed_at is null;
  if not found or not public.is_member(v_chat) then raise exception 'Not allowed'; end if;

  update public.messages set viewed_at = now(), image_path = null, thumb_path = null where id = p_message;
  return v_path;
end;
$$;

-- Videos are bigger: allow up to 50 MB (the free plan's maximum) and video files.
update storage.buckets
  set file_size_limit = 52428800, allowed_mime_types = array['image/*', 'video/*']
  where id = 'media';
