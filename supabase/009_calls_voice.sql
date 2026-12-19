-- =========================================================================
-- Pulse: voice notes, and 1-to-1 voice & video calls.
-- Run AFTER 001–008 (SQL Editor → New query → paste → Run).
-- =========================================================================

-- ---------- VOICE NOTES ----------
alter table public.messages
  add column if not exists waveform jsonb
    check (waveform is null or (case when jsonb_typeof(waveform) = 'array' then jsonb_array_length(waveform) <= 120 else false end));

alter table public.messages drop constraint if exists messages_type_check;
alter table public.messages
  add constraint messages_type_check check (type in ('text', 'image', 'video', 'snap', 'pulse', 'capsule', 'system', 'voice'));

-- Voice notes are audio files in the same private chat storage.
update storage.buckets
  set allowed_mime_types = array['image/*', 'video/*', 'audio/*']
  where id = 'media';

create or replace function public.on_message_inserted()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_preview text; v_group boolean; v_name text;
begin
  v_preview := case
    when new.type = 'system' then new.body
    when new.type = 'voice' then '🎤 Voice note'
    when new.type = 'pulse' then '💓 Pulse'
    when new.type = 'capsule' then '⏳ Time capsule'
    when new.type = 'snap' and new.together_only then '✨ Together snap'
    when new.type = 'snap' and new.media_kind = 'video' then '📸 Video snap'
    when new.type = 'snap' then '📸 Snap'
    when new.type = 'video' then '🎥 ' || coalesce(nullif(new.body, ''), 'Video')
    when new.type = 'image' then '📷 ' || coalesce(nullif(new.body, ''), 'Photo')
    else left(new.body, 120)
  end;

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

-- ---------- CALLS ----------
create table if not exists public.calls (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  caller_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('audio', 'video')),
  status text not null default 'ringing' check (status in ('ringing', 'active', 'ended', 'missed', 'declined')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz
);
create index if not exists calls_chat_idx on public.calls (chat_id, created_at desc);

alter table public.calls enable row level security;
create policy "Members can see calls in their chats"
  on public.calls for select to authenticated using (public.is_member(chat_id));
-- Calls are only started, answered and ended through the functions below.

alter publication supabase_realtime add table public.calls;

create or replace function public.start_call(p_chat uuid, p_kind text)
returns public.calls language plpgsql security definer set search_path = '' as $$
declare v_call public.calls;
begin
  if auth.uid() is null or not public.is_member(p_chat) then raise exception 'Not allowed'; end if;
  if p_kind not in ('audio', 'video') then raise exception 'Unknown call type'; end if;
  if exists (select 1 from public.chats where id = p_chat and is_group) then raise exception 'Group calls are coming soon'; end if;
  if public.chat_has_block(p_chat) then raise exception 'You can’t call this person'; end if;

  -- Close anything left over in this chat (for example if the app was closed mid-call).
  update public.calls set status = case when status = 'ringing' then 'missed' else 'ended' end, ended_at = now()
    where chat_id = p_chat and status in ('ringing', 'active');

  insert into public.calls (chat_id, caller_id, kind) values (p_chat, auth.uid(), p_kind)
  returning * into v_call;
  return v_call;
end;
$$;

create or replace function public.answer_call(p_call uuid)
returns public.calls language plpgsql security definer set search_path = '' as $$
declare v_call public.calls;
begin
  update public.calls set status = 'active', answered_at = now()
    where id = p_call and status = 'ringing' and caller_id <> auth.uid() and public.is_member(chat_id)
    returning * into v_call;
  if v_call.id is null then raise exception 'This call has already ended'; end if;
  return v_call;
end;
$$;

-- Ends a call and leaves a note in the chat ("📞 Voice call · 4:12", "📞 Missed voice call"...).
create or replace function public.end_call(p_call uuid)
returns public.calls language plpgsql security definer set search_path = '' as $$
declare v_call public.calls; v_status text; v_text text; v_secs integer; v_label text;
begin
  select * into v_call from public.calls where id = p_call;
  if v_call.id is null or not public.is_member(v_call.chat_id) then raise exception 'Not allowed'; end if;
  if v_call.status not in ('ringing', 'active') then return v_call; end if;

  v_label := case when v_call.kind = 'video' then 'video call' else 'voice call' end;
  if v_call.status = 'ringing' then
    if auth.uid() = v_call.caller_id then
      v_status := 'missed';
      v_text := '📞 Missed ' || v_label;
    else
      v_status := 'declined';
      v_text := '📞 ' || upper(left(v_label, 1)) || substr(v_label, 2) || ' declined';
    end if;
  else
    v_status := 'ended';
    v_secs := greatest(0, extract(epoch from (now() - v_call.answered_at))::integer);
    v_text := (case when v_call.kind = 'video' then '📹 Video call' else '📞 Voice call' end)
      || ' · ' || (v_secs / 60)::text || ':' || lpad((v_secs % 60)::text, 2, '0');
  end if;

  update public.calls set status = v_status, ended_at = now() where id = p_call returning * into v_call;
  perform public.group_system_message(v_call.chat_id, v_call.caller_id, v_text);
  return v_call;
end;
$$;
