import { supabase } from './supabase';

export const PAGE = 40;

const must = ({ data, error }) => {
  if (error) throw error;
  return data;
};

// ---------- profiles ----------

export function normalizeUsername(raw) {
  return (raw || '').trim().toLowerCase().replace(/^@/, '');
}

export function usernameProblem(u) {
  if (!u) return 'Pick a username.';
  if (u.length < 3) return 'At least 3 characters.';
  if (u.length > 20) return '20 characters max.';
  if (!/^[a-z0-9_.]+$/.test(u)) return 'Only letters, numbers, dots and underscores.';
  return null;
}

export const usernameAvailable = async (u) =>
  must(await supabase.rpc('username_available', { p_username: u }));

export const getProfile = async (id) =>
  must(await supabase.from('profiles').select('*').eq('id', id).maybeSingle());

export async function searchUsers(term, myId) {
  const t = normalizeUsername(term).replace(/[^a-z0-9_.]/g, '');
  if (t.length < 2) return [];
  return must(
    await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url, last_seen, badge')
      .or(`username.ilike."${t}%",display_name.ilike."%${t}%"`)
      .neq('id', myId)
      .order('username')
      .limit(20)
  );
}

export const updateProfile = async (id, fields) =>
  must(await supabase.from('profiles').update(fields).eq('id', id));

// Only while actually signed in as that person (not in the moment between password and login code).
export async function touchLastSeen(id) {
  try {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.user?.id !== id) return;
    await supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', id);
  } catch {}
}

const readFile = (uri) => fetch(uri).then((r) => r.arrayBuffer());

export async function uploadAvatar(uid, uri, mimeType = 'image/jpeg') {
  const path = `${uid}/avatar-${Date.now()}.jpg`;
  must(await supabase.storage.from('avatars').upload(path, await readFile(uri), { contentType: mimeType, upsert: true }));
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

// ---------- chats ----------

export const fetchChats = async () => must(await supabase.rpc('get_my_chats'));

export const openDirectChat = async (otherId) =>
  must(await supabase.rpc('open_direct_chat', { p_other: otherId }));

export const markRead = (chatId) => supabase.rpc('mark_read', { p_chat: chatId }).then(() => {}, () => {});

export async function otherLastRead(chatId, myId) {
  const rows = must(await supabase.from('chat_members').select('user_id, last_read_at').eq('chat_id', chatId));
  const other = rows.find((r) => r.user_id !== myId);
  return other ? new Date(other.last_read_at).getTime() : 0;
}

// ---------- messages ----------

export async function fetchMessages(chatId, before) {
  let q = supabase
    .from('messages')
    .select('*')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: false })
    .limit(PAGE);
  if (before) q = q.lt('created_at', before);
  return must(await q);
}

export const fetchMessagesByIds = async (ids) =>
  must(await supabase.from('messages').select('*').in('id', ids));

// Idempotent: retrying the same client_id never creates a duplicate.
export async function sendMessage(msg) {
  const row = {
    chat_id: msg.chat_id,
    sender_id: msg.sender_id,
    client_id: msg.client_id,
    type: msg.type,
    body: msg.body || '',
    image_path: msg.image_path || null,
    media_kind: msg.media_kind || null,
    thumb_path: msg.thumb_path || null,
    duration_ms: msg.duration_ms ? Math.round(msg.duration_ms) : null,
    pulse_pattern: msg.pulse_pattern ?? null,
    waveform: msg.waveform ?? null,
    together_only: !!msg.together_only,
    reply_to: msg.reply_to || null,
  };
  // Extras, only sent when used (so older databases still work).
  if (msg.effect) row.effect = msg.effect; // Pulse Aura message effects
  if (msg.type === 'file') {
    row.file_name = (msg.file_name || 'File').slice(0, 200);
    row.file_size = msg.file_size ?? null;
    row.mime_type = msg.mime_type ?? null;
  }
  if (msg.mentions?.length) row.mentions = msg.mentions; // @mentions
  if (msg.moment_ref?.moment_id) row.moment_ref = { moment_id: msg.moment_ref.moment_id }; // replying to a moment
  const inserted = must(
    await supabase
      .from('messages')
      .upsert(row, { onConflict: 'sender_id,client_id', ignoreDuplicates: true })
      .select()
  );
  if (inserted?.length) return inserted[0];
  return must(
    await supabase.from('messages').select('*').eq('sender_id', msg.sender_id).eq('client_id', msg.client_id).single()
  );
}

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // Supabase free plan limit

function extFor(mimeType) {
  if (mimeType.startsWith('audio/')) return mimeType.includes('webm') ? 'webm' : mimeType.includes('ogg') ? 'ogg' : mimeType.includes('aac') ? 'aac' : mimeType.includes('wav') ? 'wav' : 'm4a';
  if (mimeType.includes('png')) return 'png';
  if (mimeType.includes('quicktime')) return 'mov';
  if (mimeType.startsWith('video/')) return 'mp4';
  return 'jpg';
}

// fileName (for documents) keeps the file's own extension, e.g. ".pdf".
export async function uploadMedia(chatId, uri, mimeType = 'image/jpeg', fileName = null) {
  const data = await readFile(uri);
  if (data.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error('That file is over 50 MB. Try a smaller one.');
  }
  const own = fileName && /\.([a-z0-9]{1,8})$/i.exec(fileName)?.[1]?.toLowerCase();
  const path = `${chatId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${own || extFor(mimeType)}`;
  must(await supabase.storage.from('media').upload(path, data, { contentType: mimeType }));
  return path;
}

export const react = async (messageId, emoji) =>
  must(await supabase.rpc('react', { p_message: messageId, p_emoji: emoji }));

// Both take the whole message, so the video preview image is cleaned up too.
export async function deleteMessage(message) {
  const path = must(await supabase.rpc('delete_message', { p_message: message.id }));
  const files = [path, message.thumb_path].filter(Boolean);
  if (files.length) await supabase.storage.from('media').remove(files);
}

export async function finishSnap(message) {
  const path = must(await supabase.rpc('finish_snap', { p_message: message.id }));
  const files = [path, message.thumb_path].filter(Boolean);
  if (files.length) await supabase.storage.from('media').remove(files);
}

// ---------- safety ----------

export async function blockStatus(otherId) {
  const rows = must(await supabase.rpc('block_status', { p_other: otherId }));
  return rows?.[0] ?? { i_blocked: false, blocked_me: false };
}

export const blockUser = async (blockerId, blockedId) =>
  must(await supabase.from('blocks').upsert({ blocker_id: blockerId, blocked_id: blockedId }, { ignoreDuplicates: true }));

export const unblockUser = async (blockerId, blockedId) =>
  must(await supabase.from('blocks').delete().eq('blocker_id', blockerId).eq('blocked_id', blockedId));

export const myBlockedUsers = async () => must(await supabase.rpc('my_blocked_users'));

// Report a whole account, or a specific message (the sender is filled in by the database).
export const fileReport = async ({ reporterId, userId = null, messageId = null, reason, details = '' }) =>
  must(
    await supabase.from('reports').insert({
      reporter_id: reporterId,
      reported_user_id: userId,
      message_id: messageId,
      reason,
      details: details.trim() || null,
    })
  );

export async function deleteAccount() {
  const { data, error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
}

// ---------- signature features ----------

// Mood ring and "free to talk" both live on your profile and expire on their own.
export const setMood = (uid, mood) =>
  updateProfile(uid, mood
    ? { mood, mood_until: new Date(Date.now() + 24 * 3600 * 1000).toISOString() }
    : { mood: null, mood_until: null });

export const setFree = (uid, minutes) =>
  updateProfile(uid, { free_until: minutes ? new Date(Date.now() + minutes * 60000).toISOString() : null });

// Time capsules: sealed on the server until they open.
export const sendCapsule = async ({ chatId, clientId, body, imagePath, unlockAt, replyTo }) =>
  must(await supabase.rpc('send_capsule', {
    p_chat: chatId,
    p_client_id: clientId,
    p_body: body || '',
    p_image_path: imagePath || null,
    p_unlock_at: new Date(unlockAt).toISOString(),
    p_reply_to: replyTo || null,
  }));

export async function openCapsule(messageId) {
  const rows = must(await supabase.rpc('open_capsule', { p_message: messageId }));
  return rows?.[0] ?? { body: '', image_path: null };
}

export const upcomingCapsules = async () => must(await supabase.rpc('my_upcoming_capsules'));

// Chat garden numbers for one chat.
export async function chatGarden(chatId) {
  const rows = must(await supabase.rpc('garden_of', { p_chat: chatId }));
  return rows?.[0] ?? { streak: 0, active_days_30: 0, total_messages: 0, last_active: null };
}

// Every photo and video ever shared in a chat, newest first.
export const fetchMoments = async (chatId) =>
  must(
    await supabase
      .from('messages')
      .select('*')
      .eq('chat_id', chatId)
      .in('type', ['image', 'video'])
      .eq('deleted', false)
      .not('image_path', 'is', null)
      .order('created_at', { ascending: false })
      .limit(300)
  );

// ---------- Moments (24-hour posts) ----------

export const momentsFeed = async () => must(await supabase.rpc('moments_feed'));
export const momentsOf = async (userId) => must(await supabase.rpc('moments_of', { p_user: userId }));
export const momentViewers = async (momentId) => must(await supabase.rpc('moment_viewers', { p_moment: momentId }));

// Records a view (and counts rewatches). Safe to call every time a moment is shown.
export const markMomentViewed = (momentId) =>
  supabase.rpc('view_moment', { p_moment: momentId }).then(() => {}, () => {});

export const pinnedMoments = async (userId) => must(await supabase.rpc('pinned_moments', { p_user: userId }));
export const pinMoment = async (momentId, pin) => must(await supabase.rpc('pin_moment', { p_moment: momentId, p_pin: pin }));

async function uploadMomentFile(uid, uri, mimeType = 'image/jpeg') {
  const data = await readFile(uri);
  if (data.byteLength > MAX_UPLOAD_BYTES) throw new Error('That file is over 50 MB. Try a shorter video.');
  const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extFor(mimeType)}`;
  must(await supabase.storage.from('moments').upload(path, data, { contentType: mimeType }));
  return path;
}

// audience: 'syncs' (everyone you're synced with), 'close' (close friends) or 'custom' (only `people`).
// mentions: ids of synced people tagged in the caption (they can always see it).
export async function postMoment(uid, { kind, uri, mimeType, thumbUri, body, bg, durationMs, hours = 24, audience = 'syncs', people = [], mentions = [] }) {
  const media_path = uri ? await uploadMomentFile(uid, uri, mimeType) : null;
  const thumb_path = thumbUri ? await uploadMomentFile(uid, thumbUri, 'image/jpeg') : null;
  const moment = must(
    await supabase
      .from('moments')
      .insert({
        user_id: uid,
        kind,
        media_path,
        thumb_path,
        body: (body || '').trim(),
        bg: bg || null,
        duration_ms: durationMs ? Math.round(durationMs) : null,
        ...(hours === 48 ? { hours: 48 } : {}),
        ...(audience !== 'syncs' ? { audience } : {}),
        ...(mentions.length ? { mentions } : {}),
      })
      .select()
      .single()
  );
  if (audience === 'custom' && people.length) {
    const { error } = await supabase.from('moment_audience').insert(people.map((id) => ({ moment_id: moment.id, user_id: id })));
    if (error) {
      await deleteMoment(moment).catch(() => {});
      throw error;
    }
  }
  return moment;
}

// ---------- close friends (who sees "Close friends" moments) ----------
export async function closeFriends() {
  const rows = must(await supabase.from('close_friends').select('friend_id'));
  return (rows ?? []).map((r) => r.friend_id);
}
export async function setCloseFriends(ids) {
  const now = await closeFriends();
  const add = ids.filter((id) => !now.includes(id));
  const drop = now.filter((id) => !ids.includes(id));
  if (add.length) must(await supabase.from('close_friends').insert(add.map((friend_id) => ({ friend_id }))));
  if (drop.length) must(await supabase.from('close_friends').delete().in('friend_id', drop));
}
export const momentAudience = async (momentId) =>
  (must(await supabase.from('moment_audience').select('user_id').eq('moment_id', momentId)) ?? []).map((r) => r.user_id);

// A signed link that downloads a file with its real name.
export async function fileLink(path, name) {
  const { data, error } = await supabase.storage.from('media').createSignedUrl(path, 3600, name ? { download: name } : undefined);
  if (error) throw error;
  return data.signedUrl;
}

export async function deleteMoment(m) {
  must(await supabase.from('moments').delete().eq('id', m.id));
  const files = [m.media_path, m.thumb_path].filter(Boolean);
  if (files.length) await supabase.storage.from('moments').remove(files);
}

// Moments vanish from everyone's view when they expire; this also clears your own old files.
// Pinned moments are kept while you're a Pulse Aura member.
export async function cleanupMyExpiredMoments(uid, keepPinned = false) {
  try {
    let q = supabase
      .from('moments')
      .select('id, media_path, thumb_path')
      .eq('user_id', uid)
      .lt('expires_at', new Date().toISOString());
    if (keepPinned) q = q.eq('pinned', false);
    const { data } = await q;
    for (const m of data ?? []) await deleteMoment(m);
  } catch {}
}

// ---------- Group chats ----------

export const createGroup = async (name, memberIds) =>
  must(await supabase.rpc('create_group', { p_name: name, p_members: memberIds }));

export const groupMeta = async (chatId) =>
  must(await supabase.from('chats').select('id, is_group, name, photo_url, president_id, created_by').eq('id', chatId).single());

export const groupMembers = async (chatId) => must(await supabase.rpc('group_members', { p_chat: chatId }));

export const addGroupMembers = async (chatId, ids) =>
  must(await supabase.rpc('add_group_members', { p_chat: chatId, p_members: ids }));

export const removeGroupMember = async (chatId, userId) =>
  must(await supabase.rpc('remove_group_member', { p_chat: chatId, p_user: userId }));

export const leaveGroup = async (chatId) => must(await supabase.rpc('leave_group', { p_chat: chatId }));

export const renameGroup = async (chatId, name) => must(await supabase.rpc('rename_group', { p_chat: chatId, p_name: name }));

export async function changeGroupPhoto(uid, chatId, uri, mimeType) {
  const url = await uploadAvatar(uid, uri, mimeType);
  must(await supabase.rpc('set_group_photo', { p_chat: chatId, p_url: url }));
  return url;
}

export const voteNullify = async (chatId) => must(await supabase.rpc('vote_nullify', { p_chat: chatId }));
export const withdrawVote = async (chatId) => must(await supabase.rpc('withdraw_vote', { p_chat: chatId }));

// In groups, ✓✓ means everyone else has read it.
export async function everyoneReadUpTo(chatId, myId) {
  const rows = must(await supabase.from('chat_members').select('user_id, last_read_at').eq('chat_id', chatId));
  const others = rows.filter((r) => r.user_id !== myId);
  if (!others.length) return 0;
  return Math.min(...others.map((r) => new Date(r.last_read_at).getTime()));
}

// ---------- Calls ----------
export const startCall = async (chatId, kind) => must(await supabase.rpc('start_call', { p_chat: chatId, p_kind: kind }));
export const answerCall = async (callId) => must(await supabase.rpc('answer_call', { p_call: callId }));
export const endCall = async (callId) => must(await supabase.rpc('end_call', { p_call: callId }));
export const getCall = async (callId) => must(await supabase.from('calls').select('*').eq('id', callId).maybeSingle());

// A short-lived pass to join the call's audio/video room.
export async function callPass(callId) {
  const { data, error } = await supabase.functions.invoke('call-token', { body: { callId } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data; // { token, url }
}

// ---------- Username ----------
export const USERNAME_COOLDOWN_DAYS = 7;
export const changeUsername = async (username) => must(await supabase.rpc('change_username', { p_username: username }));

// ---------- Syncs (you must be synced to message someone) ----------
export const sendSync = async (userId) => must(await supabase.rpc('send_sync', { p_user: userId }));
export const acceptSync = async (userId) => must(await supabase.rpc('accept_sync', { p_user: userId }));
export const removeSync = async (userId) => must(await supabase.rpc('remove_sync', { p_user: userId }));
export const mySyncs = async () => must(await supabase.rpc('my_syncs'));

// ---------- Editing ----------
export const editMessage = async (messageId, body) =>
  must(await supabase.rpc('edit_message', { p_message: messageId, p_body: body }));

// ---------- Chat themes, muting, profile cards ----------
export const chatSettings = async (chatId) => {
  const rows = must(await supabase.rpc('my_chat_settings', { p_chat: chatId }));
  return rows?.[0] ?? { theme: null, muted_until: null };
};
export const setChatTheme = async (chatId, key, label) =>
  must(await supabase.rpc('set_chat_theme', { p_chat: chatId, p_theme: key, p_label: label }));
export const setChatMute = async (chatId, until) =>
  must(await supabase.rpc('set_chat_mute', { p_chat: chatId, p_until: until }));
export const groupsInCommon = async (userId) => must(await supabase.rpc('groups_in_common', { p_other: userId }));

// ---------- Pulse Aura ----------
export const scheduleMessage = async (chatId, body, sendAt, effect = null) =>
  must(await supabase.rpc('schedule_message', {
    p_chat: chatId, p_body: body, p_send_at: new Date(sendAt).toISOString(), p_effect: effect,
  }));
export const cancelScheduled = async (id) => must(await supabase.rpc('cancel_scheduled', { p_id: id }));
export const myScheduled = async (chatId) => must(await supabase.rpc('my_scheduled', { p_chat: chatId }));

// ---------- everyday messaging (024_messaging.sql) ----------
// Your own options for each chat: pinned, archived, marked unread, cleared.
export const myChatPrefs = async () => must(await supabase.rpc('my_chat_prefs'));
export const setChatPrefs = async (chatId, { pinned = null, archived = null, unread = null }) =>
  must(await supabase.rpc('set_chat_prefs', { p_chat: chatId, p_pinned: pinned, p_archived: archived, p_unread: unread }));
export const clearChat = async (chatId) => must(await supabase.rpc('clear_chat', { p_chat: chatId }));

// Delete for me.
export const hideMessages = async (ids) => must(await supabase.rpc('hide_messages', { p_ids: ids }));
export async function myHidden(chatId) {
  const rows = must(await supabase.rpc('my_hidden', { p_chat: chatId }));
  const r = rows?.[0] ?? {};
  return { ids: new Set(r.ids ?? []), clearedAt: r.cleared_at ? new Date(r.cleared_at).getTime() : 0 };
}

// Stars.
export const starMessage = async (messageId, on) => must(await supabase.rpc('star_message', { p_msg: messageId, p_on: on }));
export const myStarredIds = async (chatId) => new Set(must(await supabase.rpc('my_starred_ids', { p_chat: chatId })) ?? []);
export const myStarred = async () => must(await supabase.rpc('my_starred'));

// Pin one message at the top of a chat (null unpins).
export const pinMessage = async (chatId, messageId) => must(await supabase.rpc('pin_message', { p_chat: chatId, p_msg: messageId }));
export const pinnedMessageId = async (chatId) =>
  must(await supabase.from('chats').select('pinned_message_id').eq('id', chatId).maybeSingle())?.pinned_message_id ?? null;

// Search text across every chat this account can read.
export async function searchAllMessages(term) {
  const t = term.trim().replace(/[%_\\]/g, (c) => `\\${c}`);
  if (t.length < 2) return [];
  return must(
    await supabase
      .from('messages')
      .select('id, chat_id, body, created_at, type, deleted')
      .eq('deleted', false)
      .in('type', ['text', 'image', 'video', 'file'])
      .ilike('body', `%${t}%`)
      .order('created_at', { ascending: false })
      .limit(40)
  );
}
export async function searchChat(chatId, term) {
  const t = term.trim().replace(/[%_\\]/g, (c) => `\\${c}`);
  if (t.length < 2) return [];
  return must(
    await supabase
      .from('messages')
      .select('*')
      .eq('chat_id', chatId)
      .eq('deleted', false)
      .in('type', ['text', 'image', 'video', 'file'])
      .ilike('body', `%${t}%`)
      .order('created_at', { ascending: false })
      .limit(60)
  );
}

// Forward a message to another chat. Photos, videos, voice notes and files are copied into
// the new chat's folder, so the people there can open them.
const FORWARDABLE = ['text', 'image', 'video', 'voice', 'sticker', 'file'];
export const canForward = (m) => !!m && !m.deleted && !m.status && FORWARDABLE.includes(m.type);

async function copyMedia(path, toChatId) {
  if (!path) return null;
  const name = path.split('/').pop();
  const dest = `${toChatId}/fwd-${Math.random().toString(36).slice(2, 10)}-${name}`;
  const { error } = await supabase.storage.from('media').copy(path, dest);
  if (error) throw error;
  return dest;
}

export async function forwardMessage(m, toChatId, myId) {
  const image_path = await copyMedia(m.image_path, toChatId);
  const thumb_path = await copyMedia(m.thumb_path, toChatId);
  const row = {
    chat_id: toChatId,
    sender_id: myId,
    client_id: `fwd-${m.id}-${toChatId}-${Date.now().toString(36)}`,
    type: m.type,
    body: m.body || '',
    image_path,
    thumb_path,
    media_kind: m.media_kind || null,
    duration_ms: m.duration_ms ? Math.round(m.duration_ms) : null,
    waveform: m.waveform ?? null,
    forwarded: true,
  };
  if (m.type === 'file') {
    row.file_name = m.file_name ?? 'File';
    row.file_size = m.file_size ?? null;
    row.mime_type = m.mime_type ?? null;
  }
  return must(await supabase.from('messages').insert(row).select().single());
}

// Notification settings (hide previews, reply from the notification).
export async function myNotifySettings() {
  const row = must(await supabase.from('notify_settings').select('show_preview, quick_reply').maybeSingle());
  return { show_preview: row?.show_preview ?? true, quick_reply: row?.quick_reply ?? true };
}
export const setNotifySettings = async ({ show_preview = null, quick_reply = null }) =>
  must(await supabase.rpc('set_notify_settings', { p_show_preview: show_preview, p_quick_reply: quick_reply }));
