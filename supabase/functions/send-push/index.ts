// Supabase Edge Function "send-push": called by Database Webhooks.
//  • messages INSERT → notifies the other people in the chat
//  • calls INSERT    → rings the person being called
//  • syncs INSERT    → "Daniel wants to sync with you"
//  • syncs UPDATE    → "Amara synced back" (when a request is accepted)
//  • syncs INSERT (already accepted) → "Amara joined Pulse from your invite"
//  • moments INSERT  → "Daniel tagged you in a moment" (only people @tagged)
// Each person can hide message previews and turn the Reply button on or off (notify_settings).
// @mentioned people get "Daniel mentioned you" even if they muted the chat.
// Phones get Expo push notifications; browsers (the web version) get web push through the
// separate "web-push" function, so a problem there never stops phone notifications.
import { createClient } from 'npm:@supabase/supabase-js@2';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Db = ReturnType<typeof createClient>;

function preview(msg: { type: string; body: string; media_kind: string | null; together_only?: boolean; file_name?: string | null; moment_ref?: unknown }) {
  if (msg.type === 'sticker') return '🎨 Sent a sticker';
  if (msg.type === 'file') return `📎 ${msg.file_name ?? msg.body ?? 'File'}`;
  if (msg.moment_ref) return `Replied to your moment: ${msg.body.length > 120 ? `${msg.body.slice(0, 120)}…` : msg.body}`;
  if (msg.type === 'voice') return '🎤 Voice note';
  if (msg.type === 'pulse') return '💓 Sent you a pulse. Open to feel it';
  if (msg.type === 'capsule') return '⏳ Sent you a time capsule';
  if (msg.type === 'snap' && msg.together_only) return '✨ Sent you a together snap';
  if (msg.type === 'snap') return msg.media_kind === 'video' ? '📸 Sent you a video snap' : '📸 Sent you a snap';
  if (msg.type === 'image') return msg.body ? `📷 ${msg.body}` : '📷 Photo';
  if (msg.type === 'video') return msg.body ? `🎥 ${msg.body}` : '🎥 Video';
  return msg.body.length > 140 ? `${msg.body.slice(0, 140)}…` : msg.body;
}

// People in the chat other than `senderId`, minus anyone with a block between them (1-to-1 rules).
async function recipientsFor(db: Db, chatId: string, senderId: string, skipMuted = false) {
  const { data: members } = await db.from('chat_members').select('user_id, muted_until').eq('chat_id', chatId).neq('user_id', senderId);
  const now = Date.now();
  let recipients = (members ?? [])
    // People who muted this chat don't get message notifications (calls still ring).
    .filter((m) => !skipMuted || !m.muted_until || new Date(m.muted_until as string).getTime() < now)
    .map((m) => m.user_id as string);
  if (!recipients.length) return recipients;
  const everyone = [senderId, ...recipients];
  const { data: blocks } = await db
    .from('blocks').select('blocker_id, blocked_id').in('blocker_id', everyone).in('blocked_id', everyone);
  recipients = recipients.filter(
    (r) => !(blocks ?? []).some(
      (b) => (b.blocker_id === r && b.blocked_id === senderId) || (b.blocker_id === senderId && b.blocked_id === r)
    )
  );
  return recipients;
}

async function deliver(db: Db, messages: Record<string, unknown>[]) {
  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(batch),
    });
    const result = await res.json().catch(() => ({}));
    const tickets = Array.isArray(result?.data) ? result.data : [];
    for (let j = 0; j < tickets.length; j++) {
      if (tickets[j]?.status === 'ok') sent++;
      if (tickets[j]?.details?.error === 'DeviceNotRegistered') {
        await db.from('push_tokens').delete().eq('token', batch[j].to as string);
      }
    }
  }
  return sent;
}

// Browser notifications (web version). Tapping one opens Pulse at the right chat via ?open=…
async function web(userIds: string[], note: { title: string; body: string; data: Record<string, unknown>; tag?: string; call?: boolean }) {
  if (!userIds.length) return 0;
  try {
    const url = `/?open=${encodeURIComponent(JSON.stringify(note.data))}`;
    const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/web-push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': Deno.env.get('PUSH_WEBHOOK_SECRET') ?? '',
        Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''}`,
      },
      body: JSON.stringify({ userIds, note: { title: note.title, body: note.body, url, tag: note.tag, call: !!note.call } }),
    });
    const out = await res.json().catch(() => ({}));
    return Number(out?.sent ?? 0);
  } catch (e) {
    console.error('web push skipped', (e as Error)?.message);
    return 0;
  }
}

async function handleCall(db: Db, id: string) {
  const { data: call } = await db.from('calls').select('id, chat_id, caller_id, kind, status').eq('id', id).maybeSingle();
  if (!call || call.status !== 'ringing') return json({ skipped: 'call not ringing' });

  const recipients = await recipientsFor(db, call.chat_id, call.caller_id);
  if (!recipients.length) return json({ skipped: 'no recipients' });

  const { data: caller } = await db.from('profiles').select('id, username, display_name, avatar_url, badge').eq('id', call.caller_id).single();
  const { data: tokens } = await db.from('push_tokens').select('token').in('user_id', recipients);

  const video = call.kind === 'video';
  const title = video ? '📹 Incoming video call' : '📞 Incoming voice call';
  const body = `${caller?.display_name ?? 'Someone'} is calling you`;
  const webSent = await web(recipients, {
    title, body, tag: `call-${call.id}`, call: true,
    data: { callId: call.id, chatId: call.chat_id, kind: call.kind, other: caller },
  });
  if (!tokens?.length) return json({ sent: 0, webSent });

  const sent = await deliver(db, tokens.map((t) => ({
    to: t.token,
    title,
    body,
    sound: 'pulse_ringtone.wav',
    priority: 'high',
    ttl: 40,
    channelId: 'incoming_calls',
    data: { callId: call.id, chatId: call.chat_id, kind: call.kind, other: caller },
  })));
  return json({ sent, webSent });
}

async function notifyUser(db: Db, userId: string, title: string, body: string, data: Record<string, unknown>) {
  const webSent = await web([userId], { title, body, data, tag: 'syncs' });
  const { data: tokens } = await db.from('push_tokens').select('token').eq('user_id', userId);
  if (!tokens?.length) return json({ sent: 0, webSent });
  const sent = await deliver(db, tokens.map((t) => ({
    to: t.token, title, body, sound: 'default', priority: 'high', channelId: 'messages', data,
  })));
  return json({ sent, webSent });
}

async function handleSync(db: Db, type: string, record: any, old: any) {
  if (!record?.requester_id || !record?.addressee_id) return json({ skipped: 'no sync' });
  const ids = [record.requester_id, record.addressee_id];
  const { data: people } = await db.from('profiles').select('id, username, display_name').in('id', ids);
  const who = (id: string) => people?.find((p) => p.id === id);

  if (type === 'INSERT' && record.status === 'pending') {
    const from = who(record.requester_id);
    return notifyUser(db, record.addressee_id, '🫀 New sync request',
      `${from?.display_name ?? 'Someone'} (@${from?.username ?? ''}) wants to sync with you`, { screen: 'Syncs' });
  }
  // Someone signed up with your invite link: you're synced straight away.
  if (type === 'INSERT' && record.status === 'accepted') {
    const joined = who(record.addressee_id);
    return notifyUser(db, record.requester_id, '🎉 Your invite worked!',
      `${joined?.display_name ?? 'Someone'} (@${joined?.username ?? ''}) joined Pulse from your invite. Say hi!`, { screen: 'Syncs' });
  }
  if (type === 'UPDATE' && record.status === 'accepted' && old?.status === 'pending') {
    const by = who(record.addressee_id);
    return notifyUser(db, record.requester_id, '🫀 Synced!',
      `${by?.display_name ?? 'Someone'} synced back. You can message each other now.`, { screen: 'Syncs' });
  }
  return json({ skipped: 'nothing to tell' });
}

// Each person's notification settings (024_messaging.sql). Missing = defaults (preview on, reply on).
async function notifyPrefs(db: Db, userIds: string[]) {
  const map = new Map<string, { show_preview: boolean; quick_reply: boolean }>();
  if (!userIds.length) return map;
  const { data } = await db.from('notify_settings').select('user_id, show_preview, quick_reply').in('user_id', userIds);
  (data ?? []).forEach((r) => map.set(r.user_id as string, { show_preview: !!r.show_preview, quick_reply: !!r.quick_reply }));
  return map;
}

// A chat message notification. People who hide previews just see "New message" (no name, no text).
// People with quick reply on get Reply / Mark as read buttons (the app sets those up as the "message" category).
async function sendChatNote(
  db: Db,
  userIds: string[],
  note: { title: string; body: string; data: Record<string, unknown>; tag: string; channelId: string; hiddenBody?: string },
) {
  if (!userIds.length) return { sent: 0, webSent: 0 };
  const prefs = await notifyPrefs(db, userIds);
  const pref = (u: string) => prefs.get(u) ?? { show_preview: true, quick_reply: true };
  const open = userIds.filter((u) => pref(u).show_preview);
  const hidden = userIds.filter((u) => !pref(u).show_preview);
  const hiddenTitle = 'Pulse';
  const hiddenBody = note.hiddenBody ?? 'New message';

  let webSent = await web(open, { title: note.title, body: note.body, data: note.data, tag: note.tag });
  webSent += await web(hidden, { title: hiddenTitle, body: hiddenBody, data: note.data, tag: note.tag });

  const { data: tokens } = await db.from('push_tokens').select('token, user_id').in('user_id', userIds);
  if (!tokens?.length) return { sent: 0, webSent };
  const sent = await deliver(db, tokens.map((t) => {
    const p = pref(t.user_id as string);
    return {
      to: t.token,
      title: p.show_preview ? note.title : hiddenTitle,
      body: p.show_preview ? note.body : hiddenBody,
      sound: 'default',
      priority: 'high',
      channelId: note.channelId,
      data: note.data,
      ...(p.quick_reply ? { categoryId: 'message' } : {}),
    };
  }));
  return { sent, webSent };
}

// One notification to a set of people, on their phones and browsers.
async function sendTo(db: Db, userIds: string[], note: { title: string; body: string; data: Record<string, unknown>; tag: string; channelId?: string }) {
  if (!userIds.length) return { sent: 0, webSent: 0 };
  const webSent = await web(userIds, { title: note.title, body: note.body, data: note.data, tag: note.tag });
  const { data: tokens } = await db.from('push_tokens').select('token').in('user_id', userIds);
  if (!tokens?.length) return { sent: 0, webSent };
  const sent = await deliver(db, tokens.map((t) => ({
    to: t.token, title: note.title, body: note.body, sound: 'default', priority: 'high', channelId: note.channelId ?? 'messages', data: note.data,
  })));
  return { sent, webSent };
}

async function handleMessage(db: Db, id: string) {
  const { data: msg } = await db
    .from('messages')
    .select('id, chat_id, sender_id, type, body, media_kind, together_only, deleted, file_name, mentions, moment_ref')
    .eq('id', id)
    .maybeSingle();
  if (!msg || msg.deleted) return json({ skipped: 'message not found' });
  if (msg.type === 'system') return json({ skipped: 'system message' });

  const { data: chat } = await db.from('chats').select('is_group, name').eq('id', msg.chat_id).single();
  const everyone = await recipientsFor(db, msg.chat_id, msg.sender_id, false);
  const unmuted = new Set(await recipientsFor(db, msg.chat_id, msg.sender_id, true));
  // @mentioned people always hear about it, even in a muted chat.
  const mentioned = ((msg.mentions as string[] | null) ?? []).filter((u) => everyone.includes(u));
  const normal = everyone.filter((u) => unmuted.has(u) && !mentioned.includes(u));
  if (!normal.length && !mentioned.length) return json({ skipped: 'no recipients' });

  const { data: sender } = await db.from('profiles').select('id, username, display_name, avatar_url').eq('id', msg.sender_id).single();
  const name = sender?.display_name ?? 'Someone';
  const text = preview(msg);
  const data = chat?.is_group
    ? { chatId: msg.chat_id, group: { id: msg.chat_id, name: chat.name } }
    : { chatId: msg.chat_id, other: sender };
  const tag = `chat-${msg.chat_id}`;
  const channelId = msg.type === 'pulse' ? 'pulses' : 'messages';

  const a = await sendChatNote(db, normal, {
    title: chat?.is_group ? chat.name : sender?.display_name ?? 'Pulse',
    body: chat?.is_group ? `${name}: ${text}` : text,
    data, tag, channelId,
    hiddenBody: msg.type === 'pulse' ? 'You got a pulse 💓' : 'New message',
  });
  const b = await sendChatNote(db, mentioned, {
    title: chat?.is_group ? `${name} mentioned you in ${chat.name}` : `${name} mentioned you`,
    body: text,
    data, tag, channelId,
    hiddenBody: 'You were mentioned in a chat',
  });
  return json({ sent: a.sent + b.sent, webSent: a.webSent + b.webSent, mentioned: mentioned.length });
}

// Someone posted a moment and @tagged people in it.
async function handleMoment(db: Db, id: string) {
  const { data: m } = await db.from('moments').select('id, user_id, kind, mentions').eq('id', id).maybeSingle();
  const tagged = (m?.mentions as string[] | null) ?? [];
  if (!m || !tagged.length) return json({ skipped: 'nobody tagged' });
  const { data: blocks } = await db.from('blocks').select('blocker_id, blocked_id')
    .or(`blocker_id.eq.${m.user_id},blocked_id.eq.${m.user_id}`);
  const ok = tagged.filter((u) => !(blocks ?? []).some((b) => b.blocker_id === u || b.blocked_id === u));
  const { data: author } = await db.from('profiles').select('display_name').eq('id', m.user_id).single();
  const r = await sendTo(db, ok, {
    title: '📸 You were tagged',
    body: `${author?.display_name ?? 'Someone'} tagged you in a moment. Tap to see it.`,
    data: { screen: 'Moments', startUserId: m.user_id },
    tag: `moment-${m.id}`,
  });
  return json(r);
}

Deno.serve(async (req) => {
  // Only the webhooks know this secret.
  const secret = Deno.env.get('PUSH_WEBHOOK_SECRET');
  if (!secret || req.headers.get('x-webhook-secret') !== secret) return json({ error: 'Forbidden' }, 403);

  const payload = await req.json().catch(() => null);
  if (!payload?.record) return json({ skipped: 'no record' });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  if (payload.table === 'syncs') return handleSync(db, payload.type, payload.record, payload.old_record);

  const id = payload.record.id;
  if (payload.type !== 'INSERT' || !id) return json({ skipped: 'not an insert' });
  if (payload.table === 'calls') return handleCall(db, id);
  if (payload.table === 'moments') return handleMoment(db, id);
  return handleMessage(db, id);
});
