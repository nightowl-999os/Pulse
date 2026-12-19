-- =========================================================================
-- Pulse: chat themes (shared by everyone in the chat), muting chats,
-- and "groups in common" for profile cards.
-- Run AFTER 001–014 (SQL Editor → New query → paste → Run).
-- =========================================================================

alter table public.chats
  add column if not exists theme text check (theme is null or theme ~ '^[a-z0-9_-]{1,30}$');

alter table public.chat_members add column if not exists muted_until timestamptz;

-- Change a chat's theme. Everyone in the chat sees it, with a note in the chat.
create or replace function public.set_chat_theme(p_chat uuid, p_theme text, p_label text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_theme text := nullif(lower(trim(coalesce(p_theme, ''))), 'default');
begin
  if not public.is_member(p_chat) then raise exception 'Not allowed'; end if;
  if public.chat_has_block(p_chat) then raise exception 'You can’t change this chat'; end if;
  if v_theme is not null and v_theme !~ '^[a-z0-9_-]{1,30}$' then raise exception 'Unknown theme'; end if;
  if (select theme from public.chats where id = p_chat) is not distinct from v_theme then return; end if;

  update public.chats set theme = v_theme where id = p_chat;
  perform public.group_system_message(
    p_chat, auth.uid(),
    (select display_name from public.profiles where id = auth.uid()) ||
      case when v_theme is null then ' reset the chat theme'
           else ' changed the chat theme to ' || left(coalesce(nullif(trim(p_label), ''), v_theme), 40) end
  );
end;
$$;

-- Mute a chat until a time (null unmutes). Only affects you.
create or replace function public.set_chat_mute(p_chat uuid, p_until timestamptz)
returns void language sql security definer set search_path = '' as $$
  update public.chat_members set muted_until = p_until
  where chat_id = p_chat and user_id = auth.uid();
$$;

-- This chat's theme and your mute setting.
create or replace function public.my_chat_settings(p_chat uuid)
returns table (theme text, muted_until timestamptz)
language sql security definer set search_path = '' stable as $$
  select c.theme, cm.muted_until
  from public.chats c
  join public.chat_members cm on cm.chat_id = c.id and cm.user_id = auth.uid()
  where c.id = p_chat;
$$;

-- Groups you and someone else are both in.
create or replace function public.groups_in_common(p_other uuid)
returns table (id uuid, name text, photo_url text, member_count bigint)
language sql security definer set search_path = '' stable as $$
  select c.id, c.name, c.photo_url,
         (select count(*) from public.chat_members x where x.chat_id = c.id)
  from public.chats c
  join public.chat_members a on a.chat_id = c.id and a.user_id = auth.uid()
  join public.chat_members b on b.chat_id = c.id and b.user_id = p_other
  where c.is_group
  order by c.last_message_at desc nulls last
  limit 50;
$$;
