-- =========================================================================
-- Pulse fixes from the full check. Run AFTER 001–010.
-- =========================================================================

-- 1. Chat garden: only real messages count, not notes like "📞 Missed voice call".
create or replace function public.garden_of(p_chat uuid)
returns table (streak integer, active_days_30 integer, total_messages bigint, last_active date)
language sql security definer set search_path = '' stable as $$
  with days as (
    select (m.created_at at time zone 'utc')::date as d
    from public.messages m
    where m.chat_id = p_chat and m.deleted = false and m.type <> 'system'
      and m.created_at > now() - interval '120 days'
      and public.is_member(p_chat)
    group by 1
    having count(distinct m.sender_id) >= 2
  ),
  ordered as (select d, d - (row_number() over (order by d))::integer as grp from days),
  runs as (select max(d) as last_d, count(*) as len from ordered group by grp)
  select
    coalesce((select len from runs
              where last_d >= (now() at time zone 'utc')::date - 1
              order by last_d desc limit 1), 0)::integer,
    (select count(*) from days where d > (now() at time zone 'utc')::date - 30)::integer,
    (select count(*) from public.messages m
       where m.chat_id = p_chat and m.deleted = false and m.type <> 'system' and public.is_member(p_chat)),
    (select max(d) from days);
$$;

-- 2. Time capsule reminders also say whether the capsule is in a group, so the right chat opens.
drop function if exists public.my_upcoming_capsules();
create function public.my_upcoming_capsules()
returns table (
  message_id uuid, chat_id uuid, unlock_at timestamptz,
  sender_id uuid, sender_name text, sender_username text, sender_avatar text,
  is_group boolean, group_name text, group_photo text
)
language sql security definer set search_path = '' stable as $$
  select m.id, m.chat_id, m.unlock_at, p.id, p.display_name, p.username, p.avatar_url,
         c.is_group, c.name, c.photo_url
  from public.messages m
  join public.chats c on c.id = m.chat_id
  join public.chat_members me on me.chat_id = m.chat_id and me.user_id = auth.uid()
  join public.profiles p on p.id = m.sender_id
  where m.type = 'capsule' and m.deleted = false and m.sender_id <> auth.uid() and m.unlock_at > now()
  order by m.unlock_at
  limit 50;
$$;

-- 3. A FOUNDER tag, alongside CEO, TEAM and verified.
alter table public.profiles drop constraint if exists profiles_badge_check;
alter table public.profiles add constraint profiles_badge_check
  check (badge in ('ceo', 'founder', 'team', 'verified'));
