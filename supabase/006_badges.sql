-- =========================================================================
-- Pulse: name badges (the Pulse logo + "CEO" tag for the founder).
-- Run AFTER 001–005 (SQL Editor → New query → paste → Run).
-- =========================================================================

-- Badges can only be set here in the dashboard. Users can't edit this column from the app,
-- because the app is only allowed to update display_name, avatar_url, last_seen, mood and free_until.
alter table public.profiles
  add column if not exists badge text check (badge in ('ceo', 'team', 'verified'));

-- Give the CEO badge to the founder's account. Change the username if yours is different.
update public.profiles set badge = 'ceo' where username = 'rvxgiii';

-- Chat list now also returns the other person's badge.
drop function if exists public.get_my_chats();
create function public.get_my_chats()
returns table (
  chat_id uuid,
  other_id uuid,
  other_username text,
  other_display_name text,
  other_avatar_url text,
  other_last_seen timestamptz,
  other_last_read timestamptz,
  other_mood text,
  other_mood_until timestamptz,
  other_free_until timestamptz,
  other_badge text,
  last_message_at timestamptz,
  last_message_preview text,
  last_message_sender uuid,
  unread_count bigint,
  streak integer
)
language sql security definer set search_path = '' stable as $$
  select
    c.id, p.id, p.username, p.display_name, p.avatar_url, p.last_seen, o.last_read_at,
    p.mood, p.mood_until, p.free_until, p.badge,
    c.last_message_at, c.last_message_preview, c.last_message_sender,
    (select count(*) from public.messages m
       where m.chat_id = c.id and m.sender_id <> me.user_id and m.created_at > me.last_read_at),
    (select g.streak from public.garden_of(c.id) g)
  from public.chat_members me
  join public.chats c on c.id = me.chat_id
  join public.chat_members o on o.chat_id = c.id and o.user_id <> me.user_id
  join public.profiles p on p.id = o.user_id
  where me.user_id = auth.uid()
    and c.last_message_sender is not null
  order by c.last_message_at desc;
$$;

-- Check it worked: this should show your username with badge = ceo.
select username, display_name, badge from public.profiles where badge is not null;
