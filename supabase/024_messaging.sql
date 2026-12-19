-- Pulse 024: everyday messaging features.
--   • Forwarded messages (a small "Forwarded" label)
--   • Star messages + a Starred messages list
--   • Delete for me, and Clear chat (only for you)
--   • Pin a message at the top of a chat
--   • Pin, archive and mark chats as unread (only for you)
--   • Notification settings: hide message previews, reply from the notification
-- Safe to run more than once.

-- ---------- 1. FORWARDED ----------
alter table public.messages add column if not exists forwarded boolean not null default false;

-- ---------- 2. PER-PERSON CHAT OPTIONS ----------
alter table public.chat_members add column if not exists pinned_at timestamptz;
alter table public.chat_members add column if not exists archived boolean not null default false;
alter table public.chat_members add column if not exists marked_unread boolean not null default false;
alter table public.chat_members add column if not exists cleared_at timestamptz;

-- Change your own options for one chat. Leave a value null to keep it as it is.
create or replace function public.set_chat_prefs(
  p_chat uuid, p_pinned boolean default null, p_archived boolean default null, p_unread boolean default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.chat_members where chat_id = p_chat and user_id = auth.uid()) then
    raise exception 'Not in this chat';
  end if;
  if p_pinned then
    if (select count(*) from public.chat_members
        where user_id = auth.uid() and pinned_at is not null and chat_id <> p_chat) >= 3 then
      raise exception 'You can pin up to 3 chats';
    end if;
  end if;
  update public.chat_members set
    pinned_at = case when p_pinned is null then pinned_at
                     when p_pinned then coalesce(pinned_at, now()) else null end,
    archived = coalesce(p_archived, archived),
    -- pinning a chat takes it out of the archive, archiving it unpins it
    marked_unread = coalesce(p_unread, marked_unread)
  where chat_id = p_chat and user_id = auth.uid();
  if p_pinned then
    update public.chat_members set archived = false where chat_id = p_chat and user_id = auth.uid();
  end if;
  if p_archived then
    update public.chat_members set pinned_at = null where chat_id = p_chat and user_id = auth.uid();
  end if;
end;
$$;

-- Clear chat: hides every message up to now, only for you.
create or replace function public.clear_chat(p_chat uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.chat_members set cleared_at = now() where chat_id = p_chat and user_id = auth.uid();
  if not found then raise exception 'Not in this chat'; end if;
end;
$$;

create or replace function public.my_chat_prefs()
returns table (chat_id uuid, pinned_at timestamptz, archived boolean, marked_unread boolean, cleared_at timestamptz)
language sql security definer set search_path = '' stable as $$
  select m.chat_id, m.pinned_at, m.archived, m.marked_unread, m.cleared_at
  from public.chat_members m where m.user_id = auth.uid();
$$;

-- ---------- 3. DELETE FOR ME ----------
create table if not exists public.hidden_messages (
  user_id uuid not null references auth.users (id) on delete cascade,
  message_id uuid not null references public.messages (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
alter table public.hidden_messages enable row level security;
drop policy if exists "own hidden" on public.hidden_messages;
create policy "own hidden" on public.hidden_messages for select to authenticated using (user_id = auth.uid());

create or replace function public.hide_messages(p_ids uuid[])
returns void language sql security definer set search_path = '' as $$
  insert into public.hidden_messages (user_id, message_id)
  select auth.uid(), m.id from public.messages m
  where m.id = any (p_ids)
    and exists (select 1 from public.chat_members x where x.chat_id = m.chat_id and x.user_id = auth.uid())
  on conflict do nothing;
$$;

-- What to hide in one chat: messages deleted for me, and everything before "Clear chat".
create or replace function public.my_hidden(p_chat uuid)
returns table (ids uuid[], cleared_at timestamptz)
language sql security definer set search_path = '' stable as $$
  select
    coalesce((select array_agg(h.message_id) from public.hidden_messages h
              join public.messages m on m.id = h.message_id
              where h.user_id = auth.uid() and m.chat_id = p_chat), '{}'),
    (select cm.cleared_at from public.chat_members cm where cm.chat_id = p_chat and cm.user_id = auth.uid());
$$;

-- ---------- 4. STARRED MESSAGES ----------
create table if not exists public.starred_messages (
  user_id uuid not null references auth.users (id) on delete cascade,
  message_id uuid not null references public.messages (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);
alter table public.starred_messages enable row level security;
drop policy if exists "own stars" on public.starred_messages;
create policy "own stars" on public.starred_messages for select to authenticated using (user_id = auth.uid());

create or replace function public.star_message(p_msg uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_on then
    insert into public.starred_messages (user_id, message_id)
    select auth.uid(), m.id from public.messages m
    where m.id = p_msg and not m.deleted and m.type not in ('snap', 'system')
      and exists (select 1 from public.chat_members x where x.chat_id = m.chat_id and x.user_id = auth.uid())
    on conflict do nothing;
  else
    delete from public.starred_messages where user_id = auth.uid() and message_id = p_msg;
  end if;
end;
$$;

create or replace function public.my_starred_ids(p_chat uuid)
returns setof uuid language sql security definer set search_path = '' stable as $$
  select s.message_id from public.starred_messages s
  join public.messages m on m.id = s.message_id
  where s.user_id = auth.uid() and m.chat_id = p_chat;
$$;

-- Everything you starred, newest star first, with who sent it and which chat it's in.
create or replace function public.my_starred()
returns table (
  message_id uuid, chat_id uuid, sender_id uuid, sender_name text, type text, body text,
  image_path text, thumb_path text, media_kind text, file_name text, created_at timestamptz, starred_at timestamptz,
  is_group boolean, group_name text, group_photo text,
  other_id uuid, other_username text, other_display_name text, other_avatar_url text
)
language sql security definer set search_path = '' stable as $$
  select m.id, m.chat_id, m.sender_id, sp.display_name, m.type, m.body,
         m.image_path, m.thumb_path, m.media_kind, m.file_name, m.created_at, s.created_at,
         c.is_group, c.name, c.photo_url,
         op.id, op.username, op.display_name, op.avatar_url
  from public.starred_messages s
  join public.messages m on m.id = s.message_id
  join public.chats c on c.id = m.chat_id
  join public.chat_members me on me.chat_id = c.id and me.user_id = auth.uid()
  left join public.profiles sp on sp.id = m.sender_id
  left join lateral (
    select x.user_id from public.chat_members x
    where x.chat_id = c.id and x.user_id <> auth.uid() and not c.is_group limit 1
  ) o on true
  left join public.profiles op on op.id = o.user_id
  where s.user_id = auth.uid() and not m.deleted
    and not exists (select 1 from public.hidden_messages h where h.user_id = auth.uid() and h.message_id = m.id)
  order by s.created_at desc
  limit 300;
$$;

-- ---------- 5. PINNED MESSAGE ----------
alter table public.chats add column if not exists pinned_message_id uuid references public.messages (id) on delete set null;

create or replace function public.pin_message(p_chat uuid, p_msg uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if not exists (select 1 from public.chat_members where chat_id = p_chat and user_id = auth.uid()) then
    raise exception 'Not in this chat';
  end if;
  if p_msg is not null and not exists (
    select 1 from public.messages where id = p_msg and chat_id = p_chat and not deleted and type not in ('snap', 'system')
  ) then
    raise exception 'This message can’t be pinned';
  end if;
  update public.chats set pinned_message_id = p_msg where id = p_chat;
  select display_name into v_name from public.profiles where id = auth.uid();
  perform public.group_system_message(
    p_chat, auth.uid(),
    coalesce(v_name, 'Someone') || case when p_msg is null then ' unpinned a message' else ' pinned a message' end
  );
end;
$$;

-- ---------- 6. NOTIFICATION SETTINGS ----------
create table if not exists public.notify_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  show_preview boolean not null default true,  -- false: "New message" with no name or text
  quick_reply boolean not null default true,   -- Reply / Mark as read buttons on the notification
  updated_at timestamptz not null default now()
);
alter table public.notify_settings enable row level security;
drop policy if exists "own notify settings" on public.notify_settings;
create policy "own notify settings" on public.notify_settings for select to authenticated using (user_id = auth.uid());

create or replace function public.set_notify_settings(p_show_preview boolean, p_quick_reply boolean)
returns void language sql security definer set search_path = '' as $$
  insert into public.notify_settings (user_id, show_preview, quick_reply, updated_at)
  values (auth.uid(), coalesce(p_show_preview, true), coalesce(p_quick_reply, true), now())
  on conflict (user_id) do update set
    show_preview = coalesce(p_show_preview, public.notify_settings.show_preview),
    quick_reply = coalesce(p_quick_reply, public.notify_settings.quick_reply),
    updated_at = now();
$$;

-- Only signed-in people can call these.
revoke execute on function public.set_chat_prefs(uuid, boolean, boolean, boolean) from public, anon;
revoke execute on function public.clear_chat(uuid) from public, anon;
revoke execute on function public.my_chat_prefs() from public, anon;
revoke execute on function public.hide_messages(uuid[]) from public, anon;
revoke execute on function public.my_hidden(uuid) from public, anon;
revoke execute on function public.star_message(uuid, boolean) from public, anon;
revoke execute on function public.my_starred_ids(uuid) from public, anon;
revoke execute on function public.my_starred() from public, anon;
revoke execute on function public.pin_message(uuid, uuid) from public, anon;
revoke execute on function public.set_notify_settings(boolean, boolean) from public, anon;
grant execute on function public.set_chat_prefs(uuid, boolean, boolean, boolean) to authenticated;
grant execute on function public.clear_chat(uuid) to authenticated;
grant execute on function public.my_chat_prefs() to authenticated;
grant execute on function public.hide_messages(uuid[]) to authenticated;
grant execute on function public.my_hidden(uuid) to authenticated;
grant execute on function public.star_message(uuid, boolean) to authenticated;
grant execute on function public.my_starred_ids(uuid) to authenticated;
grant execute on function public.my_starred() to authenticated;
grant execute on function public.pin_message(uuid, uuid) to authenticated;
grant execute on function public.set_notify_settings(boolean, boolean) to authenticated;
