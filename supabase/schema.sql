-- =========================================================================
-- Pulse database setup
-- Supabase dashboard → SQL Editor → New query → paste all of this → Run.
-- =========================================================================

-- ---------- PROFILES ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_url text,
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Signed-in users can see profiles"
  on public.profiles for select to authenticated using (true);

create policy "Users can edit their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Username can never change after signup; only these columns are editable.
revoke update on public.profiles from authenticated, anon;
grant update (display_name, avatar_url, last_seen) on public.profiles to authenticated;

-- Create the profile automatically when someone signs up.
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_username text := lower(trim(new.raw_user_meta_data ->> 'username'));
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    v_username,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), v_username), 40)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.username_available(p_username text)
returns boolean language sql security definer set search_path = '' stable as $$
  select not exists (select 1 from public.profiles where username = lower(trim(p_username)));
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- ---------- CHATS ----------
create table public.chats (
  id uuid primary key default gen_random_uuid(),
  direct_key text unique,
  last_message_at timestamptz not null default now(),
  last_message_preview text,
  last_message_sender uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.chat_members (
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);
create index chat_members_user_idx on public.chat_members (user_id);

create function public.is_member(p_chat uuid)
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (
    select 1 from public.chat_members where chat_id = p_chat and user_id = (select auth.uid())
  );
$$;

alter table public.chats enable row level security;
alter table public.chat_members enable row level security;

create policy "Members can see their chats"
  on public.chats for select to authenticated using (public.is_member(id));

create policy "Members can see who is in their chats"
  on public.chat_members for select to authenticated using (public.is_member(chat_id));

-- ---------- MESSAGES ----------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  client_id text not null,
  type text not null default 'text' check (type in ('text', 'image', 'snap')),
  body text not null default '' check (char_length(body) <= 4000),
  image_path text,
  reply_to uuid references public.messages(id) on delete set null,
  reactions jsonb not null default '{}'::jsonb,
  viewed_at timestamptz,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  unique (sender_id, client_id)
);
create index messages_chat_time_idx on public.messages (chat_id, created_at desc);

alter table public.messages enable row level security;

create policy "Members can read messages"
  on public.messages for select to authenticated using (public.is_member(chat_id));

create policy "Members can send messages as themselves"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_member(chat_id)
    and reactions = '{}'::jsonb
    and viewed_at is null
    and deleted = false
  );
-- No update/delete policies: changes go through the functions below.

-- Keep the chat list preview and the sender's read marker up to date.
create function public.on_message_inserted()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.chats set
    last_message_at = new.created_at,
    last_message_sender = new.sender_id,
    last_message_preview = case new.type
      when 'snap' then '📸 Snap'
      when 'image' then '📷 ' || coalesce(nullif(new.body, ''), 'Photo')
      else left(new.body, 120)
    end
  where id = new.chat_id;

  update public.chat_members set last_read_at = new.created_at
  where chat_id = new.chat_id and user_id = new.sender_id;
  return new;
end;
$$;

create trigger messages_after_insert
  after insert on public.messages
  for each row execute function public.on_message_inserted();

-- ---------- FUNCTIONS THE APP CALLS ----------

-- Find or create the 1-to-1 chat with another user.
create function public.open_direct_chat(p_other uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_key text;
  v_id uuid;
begin
  if v_me is null then raise exception 'Not signed in'; end if;
  if p_other = v_me then raise exception 'You can’t start a chat with yourself'; end if;
  if not exists (select 1 from public.profiles where id = p_other) then
    raise exception 'User not found';
  end if;

  v_key := least(v_me::text, p_other::text) || ':' || greatest(v_me::text, p_other::text);
  select id into v_id from public.chats where direct_key = v_key;

  if v_id is null then
    insert into public.chats (direct_key) values (v_key)
      on conflict (direct_key) do nothing
      returning id into v_id;
    if v_id is null then
      select id into v_id from public.chats where direct_key = v_key;
    end if;
    insert into public.chat_members (chat_id, user_id)
      values (v_id, v_me), (v_id, p_other)
      on conflict do nothing;
  end if;
  return v_id;
end;
$$;

-- Everything the chat list needs in one call.
create function public.get_my_chats()
returns table (
  chat_id uuid,
  other_id uuid,
  other_username text,
  other_display_name text,
  other_avatar_url text,
  other_last_seen timestamptz,
  other_last_read timestamptz,
  last_message_at timestamptz,
  last_message_preview text,
  last_message_sender uuid,
  unread_count bigint
)
language sql security definer set search_path = '' stable as $$
  select
    c.id, p.id, p.username, p.display_name, p.avatar_url, p.last_seen, o.last_read_at,
    c.last_message_at, c.last_message_preview, c.last_message_sender,
    (select count(*) from public.messages m
       where m.chat_id = c.id and m.sender_id <> me.user_id and m.created_at > me.last_read_at)
  from public.chat_members me
  join public.chats c on c.id = me.chat_id
  join public.chat_members o on o.chat_id = c.id and o.user_id <> me.user_id
  join public.profiles p on p.id = o.user_id
  where me.user_id = auth.uid()
    and c.last_message_sender is not null
  order by c.last_message_at desc;
$$;

create function public.mark_read(p_chat uuid)
returns void language sql security definer set search_path = '' as $$
  update public.chat_members set last_read_at = now()
  where chat_id = p_chat and user_id = auth.uid();
$$;

-- Add, change or remove (empty emoji) your reaction on a message.
create function public.react(p_message uuid, p_emoji text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_chat uuid;
begin
  select chat_id into v_chat from public.messages where id = p_message and deleted = false;
  if v_chat is null or not public.is_member(v_chat) then raise exception 'Not allowed'; end if;

  if p_emoji is null or p_emoji = '' then
    update public.messages set reactions = reactions - auth.uid()::text where id = p_message;
  else
    if char_length(p_emoji) > 8 then raise exception 'Invalid reaction'; end if;
    update public.messages
      set reactions = reactions || jsonb_build_object(auth.uid()::text, p_emoji)
      where id = p_message;
  end if;
end;
$$;

-- Sender deletes a message for everyone. Returns the file path to remove, if any.
create function public.delete_message(p_message uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_path text;
begin
  select image_path into v_path from public.messages
    where id = p_message and sender_id = auth.uid();
  if not found then raise exception 'Not allowed'; end if;

  update public.messages
    set deleted = true, body = '', image_path = null, reactions = '{}'::jsonb
    where id = p_message;
  return v_path;
end;
$$;

-- Recipient finished viewing a snap. Returns the file path to remove.
create function public.finish_snap(p_message uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_path text; v_chat uuid;
begin
  select image_path, chat_id into v_path, v_chat from public.messages
    where id = p_message and type = 'snap' and sender_id <> auth.uid() and viewed_at is null;
  if not found or not public.is_member(v_chat) then raise exception 'Not allowed'; end if;

  update public.messages set viewed_at = now(), image_path = null where id = p_message;
  return v_path;
end;
$$;

-- ---------- REALTIME ----------
alter publication supabase_realtime add table public.messages, public.chats, public.chat_members;

-- ---------- STORAGE ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('media', 'media', false, 10485760, array['image/*']),
  ('avatars', 'avatars', true, 5242880, array['image/*'])
on conflict (id) do nothing;

-- Chat photos and snaps live under media/<chat_id>/...
create policy "Chat members can view chat media"
  on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_member(((storage.foldername(name))[1])::uuid));

create policy "Chat members can upload chat media"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_member(((storage.foldername(name))[1])::uuid));

create policy "Chat members can delete chat media"
  on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_member(((storage.foldername(name))[1])::uuid));

-- Profile photos live under avatars/<user_id>/...
create policy "Anyone can view avatars"
  on storage.objects for select using (bucket_id = 'avatars');

create policy "Users can upload their own avatar"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can replace their own avatar"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can delete their own avatar"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
