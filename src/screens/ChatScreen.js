import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, FlatList, TextInput, Pressable, ActivityIndicator, AppState, Animated, StyleSheet, Platform, Modal, Share, ScrollView } from 'react-native';
import KeyboardAvoid, { useKeyboardOpen } from '../components/KeyboardAvoid';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';

import { supabase } from '../lib/supabase';
import * as api from '../lib/api';
import * as outbox from '../lib/outbox';
import { makeThumbnail, MAX_VIDEO_MS, SNAP_VIDEO_SECONDS, fileType, canSendFile } from '../lib/media';
import { prepareForSend } from '../lib/photo';
import { setActiveChat, scheduleCapsuleReminders } from '../lib/push';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { usePresence } from '../context/PresenceContext';
import { useAura } from '../context/AuraContext';
import { friendlyError } from '../lib/errors';
import { notify, confirm } from '../lib/dialog';
import { dayKey, dayLabel, lastSeenLabel, makeId, ms, sameDay, snippetOf, minutesLeft, dateTimeLabel, encodePoll, wrapVanish } from '../lib/format';
import { gardenState } from '../lib/garden';
import Avatar from '../components/Avatar';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import MessageBubble from '../components/MessageBubble';
import MessageActions from '../components/MessageActions';
import AttachSheet from '../components/AttachSheet';
import SendPreview from '../components/SendPreview';
import MediaViewer from '../components/MediaViewer';
import OptionsSheet from '../components/OptionsSheet';
import ReportSheet from '../components/ReportSheet';
import PulsePad from '../components/PulsePad';
import CapsuleComposer from '../components/CapsuleComposer';
import GardenSheet from '../components/GardenSheet';
import NameBadge from '../components/NameBadge';
import PresidentBadge from '../components/PresidentBadge';
import VoiceRecorder from '../components/VoiceRecorder';
import StickerSheet from '../components/StickerSheet';
import GardenCelebration from '../components/GardenCelebration';
import ChatWallpaper from '../components/ChatWallpaper';
import { useMyWallpaper } from '../lib/myWallpaper';
import ChatThemeSheet from '../components/ChatThemeSheet';
import UserCard from '../components/UserCard';
import { prepareVoiceNote } from '../lib/voiceFormat';
import MentionSuggest from '../components/MentionSuggest';
import { activeMention, insertMention, suggest, mentionIds } from '../lib/mentions';
import EffectOverlay, { useShake } from '../components/EffectOverlay';
import { useWebBlur } from '../components/Frosted';
import SendOptionsSheet from '../components/SendOptionsSheet';
import ScheduledSheet from '../components/ScheduledSheet';
import ForwardSheet from '../components/ForwardSheet';
import ChatSearchSheet from '../components/ChatSearchSheet';
import { findChatTheme } from '../theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveSticker, isCustomSticker } from '../lib/stickers';
import SyncButton from '../components/SyncButton';
import { useSyncs } from '../hooks/useSyncs';
import { callsSupported, callsUnavailableReason } from '../lib/calls';
import PulseHalo from '../components/PulseHalo';
import { Skeleton, PrimaryButton } from '../components/ui';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass, { Gradient } from '../components/Glass';
import { colors, font, gradients, activeMood, isFree, MOMENT_RING, avatarGradients } from '../theme';

const GROUP_GAP = 5 * 60 * 1000;

// Each person in a group gets their own name colour.
function nameColor(uid = '') {
  let h = 0;
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) >>> 0;
  return avatarGradients[h % avatarGradients.length][0];
}

// Pulses that have already buzzed on this phone, so they don't replay every time the chat opens.
const playedPulses = new Set();
// Same for message effects (confetti, fireworks...).
const playedEffects = new Set();

// Newest-first, no duplicates.
function mergeDesc(a = [], b = []) {
  const map = new Map();
  [...a, ...b].forEach((m) => {
    const key = m.client_id || m.id;
    map.set(key, { ...map.get(key), ...m });
  });
  return [...map.values()].sort((x, y) => ms(y.created_at) - ms(x.created_at));
}

// Adds day separators and works out which bubbles visually join up.
function buildItems(messages) {
  const out = [];
  const together = (a, b) =>
    a && b && a.sender_id === b.sender_id && sameDay(a.created_at, b.created_at) &&
    Math.abs(ms(a.created_at) - ms(b.created_at)) < GROUP_GAP;

  messages.forEach((m, i) => {
    const newer = messages[i - 1];
    const older = messages[i + 1];
    out.push({ kind: 'msg', key: m.client_id || m.id, m, joinAbove: together(m, older), joinBelow: together(m, newer) });
    if (!older || !sameDay(m.created_at, older.created_at)) {
      out.push({ kind: 'day', key: `day-${dayKey(m.created_at)}`, label: dayLabel(m.created_at) });
    }
  });
  return out;
}

export default function ChatScreen({ route, navigation }) {
  const { chatId, other: paramOther, group: paramGroup } = route.params;
  const isGroup = !!paramGroup;
  // In groups there's no single "other" person; the group stands in for them.
  const initialOther = paramOther ?? {
    id: `group:${chatId}`, display_name: paramGroup?.name ?? 'Group', username: '', avatar_url: paramGroup?.photo_url ?? null,
  };
  const { session, profile } = useAuth();
  const { online } = usePresence();
  const myId = session.user.id;
  const insets = useSafeAreaInsets();
  const { isAura, ghost } = useAura();
  const ghostRef = useRef(ghost);
  ghostRef.current = ghost;

  const [other, setOther] = useState(initialOther);
  const [messages, setMessages] = useState(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [otherRead, setOtherRead] = useState(0);
  const [otherTyping, setOtherTyping] = useState(false);
  const [text, setText] = useState('');
  const draftKey = `pulse.draft.${chatId}.v1`;
  const lastMicTap = useRef(0);
  const [replyTo, setReplyTo] = useState(null);
  const [actionFor, setActionFor] = useState(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [extraReplies, setExtraReplies] = useState({});
  const [block, setBlock] = useState({ i_blocked: false, blocked_me: false });
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatThemeKey, setChatThemeKey] = useState(null);
  const [mutedUntil, setMutedUntil] = useState(null);
  const [themeOpen, setThemeOpen] = useState(false);
  const [muteOpen, setMuteOpen] = useState(false);
  const [card, setCard] = useState(null); // the person whose profile card is open
  const [reportTarget, setReportTarget] = useState(null);
  const [pulseOpen, setPulseOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [editing, setEditing] = useState(null); // the message being edited
  const [capsuleOpen, setCapsuleOpen] = useState(false);
  const [gardenOpen, setGardenOpen] = useState(false);
  const [garden, setGarden] = useState(null);
  const [celebration, setCelebration] = useState(null);
  const [effectPlay, setEffectPlay] = useState(null); // { key, effect }
  const [sendOptsOpen, setSendOptsOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQ, setPollQ] = useState('');
  const [pollA, setPollA] = useState('');
  const [pollB, setPollB] = useState('');
  const [placeOpen, setPlaceOpen] = useState(false);
  const [place, setPlace] = useState('');
  const [vanishMs, setVanishMs] = useState(0);
  const [vanishOpen, setVanishOpen] = useState(false);
  const [topics, setTopics] = useState([]);
  const [topic, setTopic] = useState('');
  const [topicOpen, setTopicOpen] = useState(false);
  const [topicName, setTopicName] = useState('');
  const [scheduled, setScheduled] = useState([]);
  const [scheduledOpen, setScheduledOpen] = useState(false);
  // Everyday messaging extras.
  const [hidden, setHidden] = useState({ ids: new Set(), clearedAt: 0 }); // deleted for me / cleared
  const [starredIds, setStarredIds] = useState(new Set());
  const [pinnedId, setPinnedId] = useState(null);
  const [pinnedExtra, setPinnedExtra] = useState(null); // the pinned message, if it isn't loaded yet
  const [forwardFor, setForwardFor] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [highlightId, setHighlightId] = useState(null);
  const listRef = useRef(null);
  const keyboardOpen = useKeyboardOpen();
  const { shakeStyle, shake } = useShake();
  const inputFrost = useWebBlur(18);
  const playEffect = useCallback((effect, id) => {
    if (!effect) return;
    if (effect === 'shake') shake();
    setEffectPlay({ key: `${id}-${Date.now()}`, effect });
  }, []);
  const replayEffect = useCallback((m) => playEffect(m.effect, m.id), [playEffect]);
  const loadScheduled = useCallback(() => {
    api.myScheduled(chatId).then(setScheduled).catch(() => {});
  }, [chatId]);
  const gardenTimer = useRef(null);
  // Refresh the garden shortly after messages go out (several quick messages = one refresh).
  const refreshGardenSoon = useCallback(() => {
    clearTimeout(gardenTimer.current);
    gardenTimer.current = setTimeout(() => api.chatGarden(chatId).then(setGarden).catch(() => {}), 1500);
  }, [chatId]);
  const [capsules, setCapsules] = useState({}); // client_id -> { body, image_path }
  const [otherHere, setOtherHere] = useState(false);
  const [autoPlayId, setAutoPlayId] = useState(null);
  const [otherMoment, setOtherMoment] = useState(null); // their live moments, if any

  // A 24-hour sync saved on this phone ends itself when the time is up.
  useEffect(() => {
    if (isGroup || !other?.id) return undefined;
    const key = `pulse.tempsync.${other.id}.v1`;
    let alive = true;
    AsyncStorage.getItem(key).then(async (raw) => {
      const until = Number(raw);
      if (!alive || !until || Date.now() < until) return;
      await AsyncStorage.removeItem(key);
      try { await api.removeSync(other.id); } catch {}
      notify('24-hour sync ended', `You’re no longer synced with ${other.display_name}.`);
    }).catch(() => {});
    return () => { alive = false; };
  }, [isGroup, other?.id, other?.display_name]);
  const [group, setGroup] = useState(paramGroup ?? null);
  const [members, setMembers] = useState([]);
  const [typingWho, setTypingWho] = useState(null);
  const membersRef = useRef([]);
  membersRef.current = members;

  // ---------- @mentions ----------
  // Who you can tag here: the group's members, or the other person in a one-to-one chat.
  const taggable = useMemo(
    () => (isGroup ? members.filter((x) => x.id !== myId) : other?.username ? [other] : []),
    [isGroup, members, other, myId]
  );
  const knownHandles = useMemo(() => {
    const set = new Set(taggable.map((x) => x.username?.toLowerCase()).filter(Boolean));
    if (profile?.username) set.add(profile.username.toLowerCase());
    return set;
  }, [taggable, profile?.username]);
  const [caret, setCaret] = useState(null);
  const mentionAt = caret != null ? activeMention(text, caret) : null;
  const mentionList = mentionAt ? suggest(taggable, mentionAt.query) : [];
  const pickMention = (person) => {
    if (!mentionAt) return;
    const next = insertMention(text, mentionAt, person.username);
    setText(next.text);
    setCaret(next.caret);
    inputRef.current?.focus();
  };
  const openMention = useCallback(
    (handle) => {
      const h = handle.toLowerCase();
      if (profile?.username?.toLowerCase() === h) return;
      const person = membersRef.current.find((x) => x.username?.toLowerCase() === h) ?? (other?.username?.toLowerCase() === h ? other : null);
      if (person) setCard(person);
    },
    [other, profile?.username]
  );
  const openMoment = useCallback(
    (mo) => mo?.author_id && navigation.navigate('Moments', { startUserId: mo.author_id }),
    [navigation]
  );
  const nameOf = useCallback(
    (uid) => (uid === myId ? 'You' : membersRef.current.find((m) => m.id === uid)?.display_name ?? 'Someone'),
    [myId]
  );
  const loadGroup = useCallback(() => {
    if (!isGroup) return;
    api.groupMeta(chatId).then(setGroup).catch(() => {});
    api.groupMembers(chatId).then(setMembers).catch(() => {});
  }, [chatId, isGroup]);

  const inputRef = useRef(null);
  const channelRef = useRef(null);
  const lastTypingPing = useRef(0);
  const typingTimeout = useRef(null);
  const messagesRef = useRef(null);
  const blockedRef = useRef(false);

  const isOnline = online.has(other.id);
  messagesRef.current = messages;
  const blocked = block.i_blocked || block.blocked_me;
  // 1-to-1 chats need a sync. If someone unsynced, show that instead of a message box that can't send.
  const syncs = useSyncs(isGroup ? null : myId);
  const syncStatus = isGroup || syncs.loading ? 'synced' : syncs.byId[initialOther.id] ?? 'none';
  const unsynced = !isGroup && !blocked && syncStatus !== 'synced';
  blockedRef.current = blocked;

  // No notification banners for the chat you're looking at.
  useFocusEffect(
    useCallback(() => {
      setActiveChat(chatId);
      if (!isGroup) {
        api.momentsFeed()
          .then((f) => setOtherMoment(f.find((a) => a.user_id === initialOther.id) ?? null))
          .catch(() => {});
      } else {
        loadGroup();
      }
      return () => setActiveChat(null);
    }, [chatId])
  );

  // ---------- state helpers ----------
  const upsert = useCallback((row, animate = false) => {
    setMessages((prev) => {
      const list = prev ? [...prev] : [];
      const i = list.findIndex((m) => m.id === row.id || (row.client_id && m.client_id === row.client_id && m.sender_id === row.sender_id));
      if (i >= 0) {
        list[i] = { ...list[i], ...row, status: undefined };
        return list;
      }
      const t = ms(row.created_at);
      const at = list.findIndex((m) => ms(m.created_at) < t);
      const item = { ...row, animate };
      if (at === -1) list.push(item);
      else list.splice(at, 0, item);
      return list;
    });
  }, []);

  const patchLocal = (clientId, fields) =>
    setMessages((prev) => prev?.map((m) => (m.client_id === clientId ? { ...m, ...fields } : m)));

  // ---------- sending ----------
  const deliver = useCallback(async (msg) => {
    patchLocal(msg.client_id, { status: 'sending' });
    try {
      let imagePath = msg.image_path;
      let thumbPath = msg.thumb_path;
      if (msg.local_uri && !imagePath) {
        imagePath = await api.uploadMedia(chatId, msg.local_uri, msg.mime_type, msg.type === 'file' ? msg.file_name : null);
        msg.image_path = imagePath;
        patchLocal(msg.client_id, { image_path: imagePath });
      }
      if (msg.local_thumb && !thumbPath) {
        thumbPath = await api.uploadMedia(chatId, msg.local_thumb, 'image/jpeg');
        msg.thumb_path = thumbPath;
        patchLocal(msg.client_id, { thumb_path: thumbPath });
      }
      const row = await api.sendMessage({ ...msg, image_path: imagePath, thumb_path: thumbPath });
      await outbox.remove(msg.client_id);
      upsert(row);
      refreshGardenSoon();
    } catch {
      patchLocal(msg.client_id, { status: 'failed' });
    }
  }, [chatId, upsert]);

  const queue = (fields) => {
    const client_id = makeId();
    const msg = {
      id: `local-${client_id}`,
      client_id,
      chat_id: chatId,
      sender_id: myId,
      type: 'text',
      body: '',
      image_path: null,
      reply_to: replyTo?.id ?? null,
      reactions: {},
      deleted: false,
      viewed_at: null,
      created_at: new Date().toISOString(),
      status: 'sending',
      animate: true,
      ...fields,
    };
    setMessages((prev) => [msg, ...(prev ?? [])]);
    setReplyTo(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (msg.type === 'text' || msg.type === 'pulse' || msg.type === 'sticker') outbox.add(msg);
    deliver(msg);
  };

  // Ghost mode (Pulse Aura) hides "typing…" from everyone else.
  const sendTyping = (typing) => {
    if (ghostRef.current.ghost_typing) return;
    channelRef.current?.send({ type: 'broadcast', event: 'typing', payload: { user_id: myId, typing } });
  };

  // Restore a draft when you open the chat.
  useEffect(() => {
    if (!chatId) return;
    AsyncStorage.getItem(draftKey).then((saved) => {
      if (saved) setText(saved);
    }).catch(() => {});
  }, [chatId]);

  // Save what you typed as a draft (clears when empty).
  useEffect(() => {
    if (!chatId) return;
    const t = setTimeout(() => {
      if (text.trim()) AsyncStorage.setItem(draftKey, text).catch(() => {});
      else AsyncStorage.removeItem(draftKey).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [text, chatId]);

  const onChangeText = (v) => {
    setText(v);
    const now = Date.now();
    if (v.trim() && now - lastTypingPing.current > 2000) {
      lastTypingPing.current = now;
      sendTyping(true);
    } else if (!v.trim() && lastTypingPing.current) {
      lastTypingPing.current = 0;
      sendTyping(false);
    }
  };

  // effect: a Pulse Aura message effect ('confetti', 'fireworks', 'hearts', 'shake'), or nothing.
  const onSend = (effect = null) => {
    const body = text.trim();
    if (editing) return saveEdit(body);
    if (!body) return;
    setText('');
    AsyncStorage.removeItem(draftKey).catch(() => {});
    setCaret(null);
    lastTypingPing.current = 0;
    sendTyping(false);
    const fx = isAura && typeof effect === 'string' ? effect : null;
    const tagged = mentionIds(body, taggable);
    const taggedBody = topic ? `#${topic} ${body}` : body;
    const outgoing = vanishMs ? wrapVanish(taggedBody, Date.now() + vanishMs) : taggedBody;
    queue({ type: 'text', body: outgoing, ...(fx ? { effect: fx } : {}), ...(tagged.length ? { mentions: tagged } : {}) });
    if (fx) playEffect(fx, 'me');
  };

  useEffect(() => {
    if (!chatId) return;
    AsyncStorage.getItem(`pulse.vanish.${chatId}.v1`).then((v) => setVanishMs(Number(v) || 0)).catch(() => {});
    AsyncStorage.getItem(`pulse.topics.${chatId}.v1`).then((raw) => {
      try { setTopics(raw ? JSON.parse(raw) : []); } catch { setTopics([]); }
    }).catch(() => {});
  }, [chatId]);

  const setVanish = (msValue) => {
    setVanishMs(msValue);
    setVanishOpen(false);
    const key = `pulse.vanish.${chatId}.v1`;
    if (msValue) AsyncStorage.setItem(key, String(msValue)).catch(() => {});
    else AsyncStorage.removeItem(key).catch(() => {});
  };

  const sendPoll = () => {
    const q = pollQ.trim();
    const a = pollA.trim();
    const b = pollB.trim();
    if (!q || !a || !b) return notify('Poll needs a question and two choices');
    queue({ type: 'text', body: encodePoll(q, [a, b]) });
    setPollOpen(false);
    setPollQ('');
    setPollA('');
    setPollB('');
  };

  const sendPlace = async (here) => {
    let label = place.trim();
    if (here) {
      try {
        const Location = require('expo-location');
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted) return notify('Location is off', 'Allow location, or type a place instead.');
        const pos = await Location.getCurrentPositionAsync({});
        label = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
      } catch {
        return notify('Couldn’t read location', 'Type the place instead.');
      }
    }
    if (!label) return;
    const url = `https://maps.google.com/?q=${encodeURIComponent(label)}`;
    queue({ type: 'text', body: `📍 ${label}\n${url}` });
    setPlace('');
    setPlaceOpen(false);
  };

  const addTopic = () => {
    const name = topicName.trim().replace(/\s+/g, '-').slice(0, 24);
    if (!name) return;
    const next = [...new Set([...topics, name])];
    setTopics(next);
    setTopic(name);
    setTopicName('');
    setTopicOpen(false);
    AsyncStorage.setItem(`pulse.topics.${chatId}.v1`, JSON.stringify(next)).catch(() => {});
  };

  const exportChat = async () => {
    setMenuOpen(false);
    const lines = [...(messages ?? [])].reverse().filter((m) => !m.deleted).map((m) => {
      const who = m.sender_id === myId ? 'You' : (isGroup ? 'Member' : other.display_name);
      return `${who}: ${snippetOf(m)}`;
    });
    try {
      await Share.share({ message: lines.join('\n') || 'No messages yet' });
    } catch (e) {
      notify('Couldn’t export', e?.message ?? 'Try again.');
    }
  };

  // Hold the send button: effects and scheduling (Pulse Aura).
  const onSendWithEffect = (effect) => {
    setSendOptsOpen(false);
    onSend(effect);
  };
  const onSchedule = async ({ date, effect }) => {
    const body = text.trim();
    try {
      await api.scheduleMessage(chatId, body, date, effect);
    } catch (e) {
      throw new Error(friendlyError(e));
    }
    setSendOptsOpen(false);
    setText('');
    lastTypingPing.current = 0;
    sendTyping(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    loadScheduled();
  };
  const cancelScheduled = async (s) => {
    setScheduled((prev) => prev.filter((x) => x.id !== s.id));
    try {
      await api.cancelScheduled(s.id);
    } catch (e) {
      notify('Couldn’t cancel it', friendlyError(e));
    }
    loadScheduled();
  };
  const openAura = () => {
    setSendOptsOpen(false);
    setThemeOpen(false);
    navigation.navigate('Aura');
  };

  // Documents and other files (several at once is fine).
  const pickFiles = async () => {
    const res = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: '*/*' });
    if (res.canceled || !res.assets?.length) return;
    const ok = [];
    const skipped = [];
    for (const f of res.assets.slice(0, 10)) {
      const mime = fileType(f.name, f.mimeType);
      if (f.size != null && f.size > api.MAX_UPLOAD_BYTES) skipped.push(`${f.name} (over 50 MB)`);
      else if (!canSendFile(mime)) skipped.push(`${f.name} (this kind of file can’t be sent)`);
      else ok.push({ ...f, mime });
    }
    ok.forEach((f) =>
      queue({ type: 'file', body: f.name, local_uri: f.uri, mime_type: f.mime, file_name: f.name, file_size: f.size ?? null })
    );
    if (skipped.length) notify(ok.length ? 'Some files weren’t sent' : 'Couldn’t send that', skipped.join('\n'));
  };

  // Several photos/videos picked at once: send them all (one message each).
  const sendMany = async (assets) => {
    const ok = await confirm(`Send ${assets.length} items?`, 'They’ll go out in the order you picked them.', { confirmText: 'Send' });
    if (!ok) return;
    for (const a of assets) {
      const isVideo = a.type === 'video';
      if (isVideo && a.duration && a.duration > MAX_VIDEO_MS) continue;
      const localThumb = isVideo ? await makeThumbnail(a.uri) : null;
      let localUri = a.uri;
      let mime = a.mimeType ?? (isVideo ? 'video/mp4' : 'image/jpeg');
      if (!isVideo) {
        const ready = await prepareForSend(a.uri, { hd: false });
        localUri = ready.uri;
        mime = ready.mimeType;
      }
      queue({
        type: isVideo ? 'video' : 'image',
        media_kind: isVideo ? 'video' : 'image',
        body: '',
        local_uri: localUri,
        local_thumb: localThumb,
        mime_type: mime,
        duration_ms: a.duration ?? null,
      });
    }
  };

  // kind: 'library' (photos/videos), 'file', 'snap' (photo snap), 'videosnap' (recorded video snap)
  const onPick = async (kind) => {
    setAttachOpen(false);
    if (kind === 'pulse') return setPulseOpen(true);
    if (kind === 'capsule') return setCapsuleOpen(true);
    if (kind === 'poll') return setPollOpen(true);
    if (kind === 'location') return setPlaceOpen(true);
    if (kind === 'file') return pickFiles().catch((e) => notify('Couldn’t open that', friendlyError(e)));
    try {
      let res;
      if (kind === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return notify('Camera is off', 'Allow camera access in your phone settings.');
        res = await ImagePicker.launchCameraAsync({ quality: 1 });
        if (res.canceled || !res.assets?.length) return;
        const a = res.assets[0];
        return setPreview({ uri: a.uri, kind: 'image', media: 'image', mimeType: a.mimeType ?? 'image/jpeg', duration: null });
      }
      if (kind === 'snap' || kind === 'videosnap') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return notify('Camera is off', 'Allow camera access in your phone settings to send snaps.');
        res =
          kind === 'videosnap'
            ? await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'], videoMaxDuration: SNAP_VIDEO_SECONDS })
            : await ImagePicker.launchCameraAsync({ quality: 1 });
      } else {
        res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images', 'videos'], quality: 0.7, allowsMultipleSelection: true, selectionLimit: 10, orderedSelection: true,
        });
      }
      if (res.canceled || !res.assets?.length) return;
      if (res.assets.length > 1) return sendMany(res.assets);

      const a = res.assets[0];
      const isVideo = a.type === 'video' || kind === 'videosnap';
      if (isVideo && kind === 'library' && a.duration && a.duration > MAX_VIDEO_MS) {
        return notify('Video too long', 'Pick a video up to 2 minutes long, or trim it first.');
      }
      setPreview({
        uri: a.uri,
        kind: kind === 'library' ? (isVideo ? 'video' : 'image') : 'snap',
        media: isVideo ? 'video' : 'image',
        mimeType: a.mimeType ?? (isVideo ? 'video/mp4' : 'image/jpeg'),
        duration: a.duration ?? null,
      });
    } catch (e) {
      notify('Couldn’t open that', friendlyError(e));
    }
  };

  const onSendPreview = async (caption, opts = {}) => {
    const p = preview;
    setPreview(null);
    let uri = opts.uri || p.uri;
    let mime = p.mimeType;
    if (p.media === 'image') {
      const ready = await prepareForSend(uri, { hd: !!opts.hd });
      uri = ready.uri;
      mime = ready.mimeType;
    }
    const localThumb = p.media === 'video' ? await makeThumbnail(uri) : null;
    queue({
      type: p.kind,
      media_kind: p.media,
      body: p.kind === 'snap' ? '' : caption,
      local_uri: uri,
      local_thumb: localThumb,
      mime_type: mime,
      duration_ms: p.duration,
      together_only: !!opts.together,
    });
  };

  // ---------- garden celebrations ----------
  // We remember the best stage, current stage and milestone we've shown for this chat,
  // so the party only happens for new progress (key is versioned so old data never confuses it).
  useEffect(() => {
    if (!garden) return;
    const g = gardenState(garden);
    const key = `pulse:v1:garden:${chatId}`;
    let alive = true;
    AsyncStorage.getItem(key).then((raw) => {
      if (!alive) return;
      let prev = null;
      try { prev = raw ? JSON.parse(raw) : null; } catch {}
      const milestone = g.lastMilestone?.at ?? 0;
      const next = { best: Math.max(g.rank, prev?.best ?? -9), current: g.rank, milestone: Math.max(milestone, prev?.milestone ?? 0) };
      AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
      if (!prev) return; // first look at this garden: no party for old progress
      const who = isGroup ? 'everyone here' : other.display_name;
      if (milestone > (prev.milestone ?? 0)) {
        setCelebration({
          emoji: g.lastMilestone.emoji,
          title: g.lastMilestone.title,
          subtitle: `You and ${who} unlocked the ${g.lastMilestone.emoji} flower. That’s a lot of love.`,
          colors: ['#FFB547', '#FF5C9A'], glow: '#FFD873',
          confetti: [g.lastMilestone.emoji, '✨', '🌸', '💛'],
          button: 'Let’s go! 🎉',
        });
      } else if (g.rank >= 1 && (prev.current ?? 0) < 0) {
        setCelebration({
          emoji: g.emoji, title: 'Your garden is back to life!',
          subtitle: `You and ${who} brought it back from wilting. Keep talking to make it bloom.`,
          colors: g.sky, glow: g.glow, confetti: ['🌱', '💧', '✨', '🍃'],
        });
      } else if (g.rank >= 1 && g.rank > (prev.best ?? 0)) {
        setCelebration({
          emoji: g.emoji,
          title: g.rank === 1 ? 'Your garden sprouted!' : `Your garden is ${g.name.toLowerCase()}!`,
          subtitle: g.line,
          colors: g.sky, glow: g.glow,
          confetti: g.rank >= 4 ? ['🌸', '✨', '🌺', '💖'] : ['🌱', '✨', '🍃', '💚'],
        });
      }
    });
    return () => {
      alive = false;
    };
  }, [garden]);

  // ---------- chat theme & muting ----------
  const myWallpaper = useMyWallpaper();
  const chatTheme = findChatTheme(chatThemeKey);
  const themed = !chatTheme.follows;

  const pickChatTheme = async (th) => {
    setThemeOpen(false);
    const before = chatThemeKey;
    setChatThemeKey(th.key === 'default' ? null : th.key);
    try {
      await api.setChatTheme(chatId, th.key, `${th.name} ${th.emoji}`);
    } catch (e) {
      setChatThemeKey(before);
      notify('Theme not changed', friendlyError(e));
    }
  };

  const isMuted = mutedUntil && new Date(mutedUntil).getTime() > Date.now();
  const muteLabel = !isMuted ? 'On'
    : new Date(mutedUntil).getFullYear() > 2100 ? 'Muted'
    : `Muted until ${dateTimeLabel(mutedUntil)}`;
  const mute = async (hours) => {
    setMuteOpen(false);
    const until = hours === null ? null : hours === 'always' ? '2999-01-01T00:00:00Z' : new Date(Date.now() + hours * 3600000).toISOString();
    const before = mutedUntil;
    setMutedUntil(until);
    try {
      await api.setChatMute(chatId, until);
    } catch (e) {
      setMutedUntil(before);
      notify('Couldn’t change notifications', friendlyError(e));
    }
  };

  // ---------- editing (your own text/caption, within 15 minutes) ----------
  const EDIT_WINDOW_MS = 15 * 60 * 1000;
  // Pulse Aura members can edit any time.
  const canEdit = (m) =>
    !!m && m.sender_id === myId && !m.deleted && !m.status && !String(m.id).startsWith('local-')
    && ['text', 'image', 'video'].includes(m.type)
    && (isAura || Date.now() - new Date(m.created_at).getTime() < EDIT_WINDOW_MS);

  const startEdit = (m) => {
    setActionFor(null);
    setReplyTo(null);
    setEditing(m);
    setText(m.body ?? '');
    setTimeout(() => inputRef.current?.focus(), 80);
  };

  const cancelEdit = () => {
    setEditing(null);
    setText('');
  };

  const saveEdit = async (body) => {
    const m = editing;
    if (!m) return;
    if (m.type === 'text' && !body) return notify('Message can’t be empty', 'To remove it, long-press it and choose Delete.');
    setEditing(null);
    setText('');
    if (body === (m.body ?? '')) return;
    const before = m.body;
    setMessages((prev) => prev?.map((x) => (x.id === m.id ? { ...x, body, edited_at: new Date().toISOString() } : x)));
    try {
      await api.editMessage(m.id, body);
    } catch (e) {
      setMessages((prev) => prev?.map((x) => (x.id === m.id ? { ...x, body: before, edited_at: m.edited_at } : x)));
      notify('Couldn’t edit the message', friendlyError(e));
    }
  };

  // ---------- stickers ----------
  const onSendSticker = (body) => {
    setStickerOpen(false);
    queue({ type: 'sticker', body });
  };
  const onSaveSticker = async () => {
    const m = actionFor;
    setActionFor(null);
    try {
      await saveSticker(myId, m.body);
      notify('Saved', 'It’s in your stickers now (Stickers → Mine).');
    } catch (e) {
      notify('Couldn’t save it', friendlyError(e));
    }
  };

  // ---------- voice notes ----------
  const onSendVoice = async ({ uri, durationMs, waveform }) => {
    setRecording(false);
    const ready = await prepareVoiceNote(uri);
    queue({ type: 'voice', local_uri: ready.uri, mime_type: ready.mime, duration_ms: durationMs, waveform });
  };

  // ---------- calls ----------
  const startCall = async (kind) => {
    if (!callsSupported) return notify('Calls need the full app', callsUnavailableReason());
    try {
      const call = await api.startCall(chatId, kind);
      navigation.navigate('Call', { callId: call.id, incoming: false, peer: other, kind });
    } catch (e) {
      notify('Couldn’t start the call', friendlyError(e));
    }
  };

  // ---------- pulses ----------
  const onSendPulse = (pattern) => {
    setPulseOpen(false);
    queue({ type: 'pulse', pulse_pattern: pattern });
  };

  // ---------- time capsules ----------
  const deliverCapsule = useCallback(async (msg) => {
    patchLocal(msg.client_id, { status: 'sending' });
    try {
      const c = msg.capsule_payload;
      let imagePath = c.image_path ?? null;
      if (c.local_uri && !imagePath) {
        imagePath = await api.uploadMedia(chatId, c.local_uri, c.mime_type);
        c.image_path = imagePath;
      }
      const row = await api.sendCapsule({
        chatId, clientId: msg.client_id, body: c.body, imagePath, unlockAt: msg.unlock_at, replyTo: msg.reply_to,
      });
      upsert(row);
    } catch (e) {
      patchLocal(msg.client_id, { status: 'failed' });
      notify('Capsule not sent', friendlyError(e));
    }
  }, [chatId, upsert]);

  const onSendCapsule = ({ body, photo, unlockAt }) => {
    setCapsuleOpen(false);
    const client_id = makeId();
    const msg = {
      id: `local-${client_id}`, client_id, chat_id: chatId, sender_id: myId, type: 'capsule', body: '',
      unlock_at: unlockAt.toISOString(), reply_to: replyTo?.id ?? null, reactions: {}, deleted: false,
      created_at: new Date().toISOString(), status: 'sending', animate: true,
      capsule_payload: { body, local_uri: photo?.uri ?? null, mime_type: photo?.mimeType ?? 'image/jpeg', image_path: null },
    };
    setMessages((prev) => [msg, ...(prev ?? [])]);
    setReplyTo(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    deliverCapsule(msg);
  };

  // Peeking at your own sealed capsule is temporary: tap again to seal it back up.
  const sealCapsule = useCallback((m) => {
    setCapsules((prev) => {
      const next = { ...prev };
      delete next[m.client_id];
      return next;
    });
  }, []);

  const openCapsule = useCallback(async (m) => {
    if (m.status || String(m.id).startsWith('local-')) return; // still sending
    try {
      const content = await api.openCapsule(m.id);
      setCapsules((prev) => ({ ...prev, [m.client_id]: content }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      notify('Not yet', /locked/i.test(e?.message ?? '') ? 'This capsule hasn’t opened yet. Hang on!' : friendlyError(e));
    }
  }, []);

  // ---------- loading ----------
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [rows, pending] = await Promise.all([api.fetchMessages(chatId), outbox.forChat(chatId, myId)]);
        if (!alive) return;
        setMessages((prev) => mergeDesc(rows, [...pending.map((p) => ({ ...p, status: 'sending' })), ...(prev ?? [])]));
        // A pulse from them in the last few minutes plays as soon as you open the chat.
        const fresh = rows.find((r) => r.type === 'pulse' && r.sender_id !== myId && Date.now() - ms(r.created_at) < 3 * 60 * 1000);
        if (fresh && !playedPulses.has(fresh.id)) {
          playedPulses.add(fresh.id);
          setTimeout(() => setAutoPlayId(fresh.id), 600);
        }
        // Same for a message effect they sent in the last 10 minutes.
        const fx = rows.find((r) => r.effect && !r.deleted && r.sender_id !== myId && Date.now() - ms(r.created_at) < 10 * 60 * 1000);
        if (fx && !playedEffects.has(fx.id)) {
          playedEffects.add(fx.id);
          setTimeout(() => playEffect(fx.effect, fx.id), 700);
        }
        setHasMore(rows.length === api.PAGE);
        pending.forEach(deliver);
      } catch {
        if (alive) setMessages((prev) => prev ?? []);
      }
    })();
    api.chatGarden(chatId).then((g) => alive && setGarden(g)).catch(() => {});
    loadScheduled();
    api.myHidden(chatId).then((h) => alive && setHidden(h)).catch(() => {});
    api.myStarredIds(chatId).then((ids) => alive && setStarredIds(ids)).catch(() => {});
    api.pinnedMessageId(chatId).then((id) => alive && setPinnedId(id)).catch(() => {});
    api.setChatPrefs(chatId, { unread: false }).catch(() => {}); // opening it clears "marked unread"
    api.chatSettings(chatId).then((st) => {
      if (!alive) return;
      setChatThemeKey(st.theme ?? null);
      setMutedUntil(st.muted_until ?? null);
    }).catch(() => {});
    if (isGroup) {
      loadGroup();
      api.everyoneReadUpTo(chatId, myId).then((t) => alive && setOtherRead(t)).catch(() => {});
    } else {
      api.getProfile(initialOther.id).then((p) => alive && p && setOther(p)).catch(() => {});
      api.otherLastRead(chatId, myId).then((t) => alive && setOtherRead(t)).catch(() => {});
      api.blockStatus(initialOther.id).then((b) => alive && setBlock(b)).catch(() => {});
    }
    // Keep their mood, "free to talk" and last seen fresh while you're here.
    const refresh = setInterval(() => {
      if (!isGroup) api.getProfile(initialOther.id).then((p) => alive && p && setOther(p)).catch(() => {});
    }, 60000);
    return () => {
      alive = false;
      clearInterval(refresh);
    };
  }, [chatId]);

  const loadOlder = async () => {
    if (!hasMore || loadingMore || !messages?.length) return;
    const oldest = [...messages].reverse().find((m) => !m.status);
    if (!oldest) return;
    setLoadingMore(true);
    try {
      const rows = await api.fetchMessages(chatId, oldest.created_at);
      setMessages((prev) => mergeDesc(prev ?? [], rows));
      setHasMore(rows.length === api.PAGE);
    } catch {}
    setLoadingMore(false);
  };

  // ---------- realtime ----------
  useEffect(() => {
    const ch = supabase
      .channel(`chat:${chatId}`, { config: { broadcast: { self: false }, presence: { key: myId } } })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` }, ({ new: row }) => {
        upsert(row, row.sender_id !== myId);
        if (row.type === 'system') loadGroup();
        // One of your scheduled messages just went out.
        if (row.sender_id === myId && String(row.client_id ?? '').startsWith('sched-')) {
          loadScheduled();
          if (row.effect && !playedEffects.has(row.id)) {
            playedEffects.add(row.id);
            playEffect(row.effect, row.id);
          }
        }
        if (row.sender_id !== myId) {
          setOtherTyping(false);
          if (row.effect && !playedEffects.has(row.id)) {
            playedEffects.add(row.id);
            playEffect(row.effect, row.id);
          }
          if (row.type === 'pulse' && !playedPulses.has(row.id)) {
            playedPulses.add(row.id);
            setAutoPlayId(row.id);
          }
          api.chatGarden(chatId).then(setGarden).catch(() => {});
          // A capsule just arrived: set a reminder for the moment it opens.
          if (row.type === 'capsule') scheduleCapsuleReminders(api.upcomingCapsules);
        }
      })
      // Who has this chat open right now (for together snaps and "here now").
      .on('presence', { event: 'sync' }, () => {
        if (!isGroup) setOtherHere(Object.keys(ch.presenceState()).includes(initialOther.id));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` }, ({ new: row }) => upsert(row))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_members', filter: `chat_id=eq.${chatId}` }, ({ new: row }) => {
        if (row.user_id === myId) return;
        if (isGroup) api.everyoneReadUpTo(chatId, myId).then(setOtherRead).catch(() => {});
        else setOtherRead(ms(row.last_read_at));
      })
      // Group renamed, new photo, or a new President.
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chats', filter: `id=eq.${chatId}` }, ({ new: row }) => {
        if (row && 'theme' in row) setChatThemeKey(row.theme ?? null);
        if (row && 'pinned_message_id' in row) setPinnedId(row.pinned_message_id ?? null);
        loadGroup();
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (!payload || payload.user_id === myId || blockedRef.current) return;
        clearTimeout(typingTimeout.current);
        setOtherTyping(!!payload.typing);
        setTypingWho(payload.typing ? nameOf(payload.user_id) : null);
        if (payload.typing) typingTimeout.current = setTimeout(() => setOtherTyping(false), 4000);
      })
      .subscribe((status) => {
        // Ghost mode (Pulse Aura): don't show up as "here now".
        if (status === 'SUBSCRIBED' && AppState.currentState === 'active' && !ghostRef.current.ghost_online) ch.track({ at: Date.now() });
      });
    channelRef.current = ch;

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !ghostRef.current.ghost_online) ch.track({ at: Date.now() });
      else ch.untrack();
    });

    return () => {
      appSub.remove();
      clearTimeout(typingTimeout.current);
      channelRef.current = null;
      supabase.removeChannel(ch);
    };
  }, [chatId, myId, upsert]);

  // Retry anything stuck when the app comes back to the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      messagesRef.current?.filter((m) => m.status === 'failed').forEach((m) => (m.type === 'capsule' ? deliverCapsule(m) : deliver(m)));
    });
    return () => sub.remove();
  }, [deliver, deliverCapsule]);

  // ---------- read receipts ----------
  const newestFromThem = messages?.find((m) => m.sender_id !== myId);
  useEffect(() => {
    if (newestFromThem) api.markRead(chatId);
  }, [newestFromThem?.id, chatId]);

  // ---------- replies to messages not loaded yet ----------
  useEffect(() => {
    if (!messages) return;
    const have = new Set(messages.map((m) => m.id));
    const missing = [...new Set(messages.map((m) => m.reply_to).filter((id) => id && !have.has(id) && !(id in extraReplies)))];
    if (!missing.length) return;
    api.fetchMessagesByIds(missing)
      .then((rows) =>
        setExtraReplies((prev) => {
          const next = { ...prev };
          missing.forEach((id) => (next[id] = rows.find((r) => r.id === id) ?? null));
          return next;
        })
      )
      .catch(() => {});
  }, [messages]);

  const byId = useMemo(() => {
    const map = new Map();
    messages?.forEach((m) => map.set(m.id, m));
    return map;
  }, [messages]);

  const isHidden = useCallback(
    (m) => hidden.ids.has(m.id) || (!!hidden.clearedAt && !m.status && ms(m.created_at) <= hidden.clearedAt),
    [hidden]
  );
  const shown = useMemo(() => (messages ?? []).filter((m) => {
    if (isHidden(m)) return false;
    if (topic && m.type === 'text' && !(m.body || '').includes(`#${topic}`)) return false;
    return true;
  }), [messages, isHidden, topic]);
  const items = useMemo(() => buildItems(shown), [shown]);

  // ---------- pinned message ----------
  const pinnedMsg = pinnedId ? byId.get(pinnedId) ?? (pinnedExtra?.id === pinnedId ? pinnedExtra : null) : null;
  useEffect(() => {
    if (!pinnedId || byId.has(pinnedId) || pinnedExtra?.id === pinnedId) return;
    api.fetchMessagesByIds([pinnedId]).then((rows) => rows?.[0] && setPinnedExtra(rows[0])).catch(() => {});
  }, [pinnedId]);

  // ---------- jump to a message (search, replies, the pinned bar) ----------
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const flash = (id) => {
    setHighlightId(null);
    setTimeout(() => setHighlightId(id), 30);
    setTimeout(() => setHighlightId((h) => (h === id ? null : h)), 2600);
  };
  const scrollToId = (id) => {
    const index = itemsRef.current.findIndex((it) => it.kind === 'msg' && it.m.id === id);
    if (index < 0) return false;
    listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
    flash(id);
    return true;
  };
  const jumpTo = async (id) => {
    if (!id) return;
    if (scrollToId(id)) return;
    // Not loaded yet: load older messages until we reach it (up to 15 pages).
    let list = messagesRef.current ?? [];
    for (let i = 0; i < 15; i++) {
      const oldest = [...list].reverse().find((m) => !m.status);
      if (!oldest) break;
      const rows = await api.fetchMessages(chatId, oldest.created_at).catch(() => []);
      if (!rows.length) break;
      list = mergeDesc(list, rows);
      setMessages(list);
      setHasMore(rows.length === api.PAGE);
      if (rows.some((r) => r.id === id)) {
        setTimeout(() => scrollToId(id) || notify('Message not found', 'It may have been deleted.'), 350);
        return;
      }
    }
    notify('Couldn’t find it', 'That message is too far back, or it was deleted.');
  };
  const jumpRef = useRef(jumpTo);
  jumpRef.current = jumpTo;
  const onPressQuote = useCallback((id) => jumpRef.current(id), []);
  // Opened from Starred messages: jump to that message once the chat has loaded.
  const jumpedTo = useRef(null);
  useEffect(() => {
    const target = route.params?.jumpTo;
    if (!target || messages === null || jumpedTo.current === target) return;
    jumpedTo.current = target;
    setTimeout(() => jumpRef.current(target), 400);
  }, [messages === null, route.params?.jumpTo]);

  // ---------- message actions ----------
  const openActions = useCallback((m) => {
    if (m.status) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setActionFor(m);
  }, []);

  const startReply = useCallback((m) => {
    setReplyTo(m);
    setActionFor(null);
    setTimeout(() => inputRef.current?.focus(), 80);
  }, []);

  const onReact = async (emoji) => {
    const m = actionFor;
    setActionFor(null);
    Haptics.selectionAsync();
    const mineNow = m.reactions?.[myId];
    const next = { ...(m.reactions || {}) };
    if (mineNow === emoji) delete next[myId];
    else next[myId] = emoji;
    upsert({ ...m, reactions: next });
    try {
      await api.react(m.id, mineNow === emoji ? '' : emoji);
    } catch {
      upsert(m);
    }
  };

  const onStar = async () => {
    const m = actionFor;
    setActionFor(null);
    const on = !starredIds.has(m.id);
    setStarredIds((prev) => {
      const next = new Set(prev);
      on ? next.add(m.id) : next.delete(m.id);
      return next;
    });
    Haptics.selectionAsync();
    try {
      await api.starMessage(m.id, on);
    } catch (e) {
      setStarredIds((prev) => {
        const next = new Set(prev);
        on ? next.delete(m.id) : next.add(m.id);
        return next;
      });
      notify('Couldn’t star that', friendlyError(e));
    }
  };

  const onPin = async () => {
    const m = actionFor;
    setActionFor(null);
    const unpin = pinnedId === m.id;
    const prev = pinnedId;
    setPinnedId(unpin ? null : m.id);
    try {
      await api.pinMessage(chatId, unpin ? null : m.id);
    } catch (e) {
      setPinnedId(prev);
      notify('Couldn’t pin that', friendlyError(e));
    }
  };

  const onDeleteForMe = () => {
    const m = actionFor;
    setActionFor(null);
    confirm('Delete for me?', 'The message disappears from this chat on your devices. Everyone else can still see it.', { confirmText: 'Delete', destructive: true }).then(async (ok) => {
      if (!ok) return;
      setHidden((h) => ({ ...h, ids: new Set([...h.ids, m.id]) }));
      try {
        await api.hideMessages([m.id]);
      } catch (e) {
        setHidden((h) => {
          const ids = new Set(h.ids);
          ids.delete(m.id);
          return { ...h, ids };
        });
        notify('Not deleted', friendlyError(e));
      }
    });
  };

  const onForward = () => {
    const m = actionFor;
    setActionFor(null);
    setForwardFor(m);
  };

  const doForward = async (targets) => {
    const m = forwardFor;
    let ok = 0;
    for (const c of targets) {
      try {
        const row = await api.forwardMessage(m, c.chat_id, myId);
        if (c.chat_id === chatId && row) upsert(row, true);
        ok++;
      } catch {}
    }
    setForwardFor(null);
    if (ok === targets.length) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      notify('Forwarded ✓', ok === 1 ? 'Your message was forwarded.' : `Forwarded to ${ok} chats.`);
    } else {
      notify('Some didn’t go through', `Forwarded to ${ok} of ${targets.length} chats. Check your connection and try again.`);
    }
  };

  const clearChatForMe = () => {
    setMenuOpen(false);
    confirm('Clear this chat?', 'All messages in this chat disappear for you. Everyone else keeps theirs. Starred messages stay in your starred list.', { confirmText: 'Clear chat', destructive: true }).then(async (ok) => {
      if (!ok) return;
      const before = hidden;
      setHidden((h) => ({ ...h, clearedAt: Date.now() }));
      try {
        await api.clearChat(chatId);
        api.myHidden(chatId).then(setHidden).catch(() => {}); // use the server's exact time
      } catch (e) {
        setHidden(before);
        notify('Couldn’t clear the chat', friendlyError(e));
      }
    });
  };

  const onCopy = async () => {
    await Clipboard.setStringAsync(actionFor.body);
    setActionFor(null);
  };

  const onDelete = () => {
    const m = actionFor;
    setActionFor(null);
    confirm('Delete for everyone?', 'This removes the message for both of you.', { confirmText: 'Delete', destructive: true }).then(async (ok) => {
      if (!ok) return;
      upsert({ ...m, deleted: true, body: '', image_path: null, thumb_path: null, reactions: {} });
      try {
        await api.deleteMessage(m);
      } catch (e) {
        upsert(m);
        notify('Not deleted', friendlyError(e));
      }
    });
  };

  const doBlock = async () => {
    try {
      await api.blockUser(myId, other.id);
      setBlock((b) => ({ ...b, i_blocked: true }));
      setReplyTo(null);
      setOtherTyping(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      notify('Couldn’t block', friendlyError(e));
    }
  };

  const confirmBlock = () => {
    setMenuOpen(false);
    confirm(
      `Block ${other.display_name}?`,
      'They won’t be able to message you, and you won’t be able to message them. They won’t be told.',
      { confirmText: 'Block', destructive: true }
    ).then((ok) => ok && doBlock());
  };

  const doUnblock = async () => {
    setMenuOpen(false);
    try {
      await api.unblockUser(myId, other.id);
      setBlock((b) => ({ ...b, i_blocked: false }));
    } catch (e) {
      notify('Couldn’t unblock', friendlyError(e));
    }
  };

  const reportUser = () => {
    setMenuOpen(false);
    setReportTarget({ reporterId: myId, userId: other.id, name: other.display_name, alreadyBlocked: block.i_blocked });
  };

  const reportMessage = () => {
    const m = actionFor;
    setActionFor(null);
    setReportTarget({
      reporterId: myId, messageId: m.id,
      userId: isGroup ? m.sender_id : other.id,
      name: isGroup ? nameOf(m.sender_id) : other.display_name,
      alreadyBlocked: isGroup ? true : block.i_blocked,
    });
  };

  const closeViewer = () => {
    const m = viewing;
    setViewing(null);
    if (m?.type === 'snap' && m.sender_id !== myId && !m.viewed_at) {
      upsert({ ...m, viewed_at: new Date().toISOString(), image_path: null, thumb_path: null });
      api.finishSnap(m).catch(() => {});
    }
  };

  const retry = useCallback((m) => (m.type === 'capsule' ? deliverCapsule(m) : deliver(m)), [deliver, deliverCapsule]);
  const openPhoto = useCallback((m) => setViewing(m), []);
  const openSnap = useCallback(
    (m) => {
      if (m.together_only && m.sender_id !== myId && !otherHere) {
        notify(
          'Open it together',
          `Together snaps only open while ${other.display_name} is in this chat too. Ask them to open your chat, then tap it again.`
        );
        return;
      }
      setViewing(m);
    },
    [otherHere, other.display_name, myId]
  );

  // ---------- render ----------
  const renderItem = ({ item }) => {
    if (item.kind === 'day') {
      return (
        <View style={styles.dayWrap}>
          <Glass radius={999} strong highlight={false} style={styles.dayPill}>
            <Txt weight="bold" size={12} color={colors.text}>{item.label}</Txt>
          </Glass>
        </View>
      );
    }
    const m = item.m;
    const mine = m.sender_id === myId;
    if (m.type === 'system') {
      return (
        <View style={styles.dayWrap}>
          <Glass radius={14} strong highlight={false} style={styles.systemPill}>
            <Txt weight="semibold" size={12} color={colors.text} style={{ textAlign: 'center' }}>{m.body}</Txt>
          </Glass>
        </View>
      );
    }
    const sender = isGroup && !mine ? members.find((x) => x.id === m.sender_id) : null;
    const quote = m.reply_to ? byId.get(m.reply_to) ?? extraReplies[m.reply_to] : null;
    return (
      <MessageBubble
        item={m}
        mine={mine}
        joinAbove={item.joinAbove}
        joinBelow={item.joinBelow}
        quote={quote}
        quoteName={quote ? (quote.sender_id === myId ? 'You' : isGroup ? nameOf(quote.sender_id) : other.display_name) : ''}
        senderLabel={
          isGroup && !mine && !item.joinAbove
            ? { name: sender?.display_name ?? 'Someone', badge: sender?.badge, userId: m.sender_id, president: sender?.is_president, color: nameColor(m.sender_id) }
            : null
        }
        onPressSender={isGroup && !mine && sender ? () => setCard(sender) : undefined}
        mineColors={themed ? chatTheme.mine : undefined}
        read={mine && otherRead >= ms(m.created_at)}
        replyEnabled={!blocked}
        onLongPress={openActions}
        onReply={startReply}
        onOpenPhoto={openPhoto}
        onOpenSnap={openSnap}
        onRetry={retry}
        onReplayEffect={replayEffect}
        knownHandles={knownHandles}
        onPressMention={openMention}
        onOpenMoment={openMoment}
        myId={myId}
        onPollVote={(m, i) => {
          if (m.status || String(m.id).startsWith('local-')) return;
          const key = String(i + 1);
          const mineNow = m.reactions?.[myId];
          const next = { ...(m.reactions || {}) };
          if (mineNow === key) delete next[myId];
          else next[myId] = key;
          upsert({ ...m, reactions: next });
          api.react(m.id, mineNow === key ? '' : key).catch(() => upsert(m));
        }}
        autoPlay={autoPlayId === m.id}
        capsule={capsules[m.client_id]}
        onOpenCapsule={openCapsule}
        starred={starredIds.has(m.id)}
        highlighted={highlightId === m.id}
        onPressQuote={onPressQuote}
        onSealCapsule={sealCapsule}
        togetherReady={otherHere}
        otherName={other.display_name}
      />
    );
  };

  const canSend = text.trim().length > 0;
  const mood = blocked ? null : activeMood(other.mood, other.mood_until);
  const free = !blocked && isFree(other.free_until);
  const plant = gardenState(garden);
  const status = blocked
    ? `@${other.username}`
    : otherTyping ? 'typing…'
    : otherHere ? 'here now'
    : isOnline ? 'online'
    : lastSeenLabel(other.last_seen);
  const live = !blocked && (otherTyping || otherHere || isOnline);
  const extras = [mood ? `${mood.emoji} ${mood.label}` : null, free ? `free to talk · ${minutesLeft(other.free_until)}m` : null].filter(Boolean);

  return (
    <Screen
      dim={0.12}
      wallpaper={
        isAura && myWallpaper ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Image source={{ uri: myWallpaper }} style={StyleSheet.absoluteFill} contentFit="cover" />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,4,15,0.38)' }]} />
          </View>
        ) : themed ? (
          <ChatWallpaper theme={chatTheme} />
        ) : undefined
      }
    >
      <ScreenHeader
        onBack={() => navigation.goBack()}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {!isGroup && !blocked && !unsynced && (
            <>
              <Pressable onPress={() => startCall('audio')} hitSlop={6} accessibilityLabel="Voice call"
                style={({ pressed }) => [styles.headerBtn, pressed && { backgroundColor: colors.glassPressed }]}>
                <Icon name="phone" size={20} color={colors.text} />
              </Pressable>
              <Pressable onPress={() => startCall('video')} hitSlop={6} accessibilityLabel="Video call"
                style={({ pressed }) => [styles.headerBtn, pressed && { backgroundColor: colors.glassPressed }]}>
                <Icon name="video" size={22} color={colors.text} />
              </Pressable>
            </>
          )}
          <Pressable
            onPress={() => {
              setGardenOpen(true);
              api.chatGarden(chatId).then(setGarden).catch(() => {});
            }}
            hitSlop={8}
            accessibilityLabel="Your chat garden"
            style={({ pressed }) => [styles.gardenBtn, pressed && { backgroundColor: colors.glassPressed }]}
          >
            <Txt size={18} style={{ lineHeight: 24 }}>{plant.emoji}</Txt>
            {plant.streak >= 2 ? <Txt weight="extrabold" size={11} color={colors.snap}>{plant.streak}</Txt> : null}
          </Pressable>
          <Pressable
            onPress={() => setMenuOpen(true)}
            hitSlop={10}
            accessibilityLabel="Chat options"
            style={({ pressed }) => [styles.headerBtn, pressed && { backgroundColor: colors.glassPressed }]}
          >
            <Icon name="dots" size={22} color={colors.text} />
          </Pressable>
          </View>
        }
      >
        {isGroup ? (
          <Pressable onPress={() => navigation.navigate('GroupInfo', { chatId })} style={styles.headerTitle} accessibilityLabel="Group info">
            <Avatar name={group?.name ?? other.display_name} uri={group?.photo_url} size={40} />
            <View style={{ flexShrink: 1 }}>
              <Txt weight="bold" size={17} numberOfLines={1}>{group?.name ?? other.display_name}</Txt>
              <Txt size={12} numberOfLines={1} color={typingWho ? colors.online : colors.textDim} weight={typingWho ? 'semibold' : 'regular'}>
                {typingWho
                  ? `${typingWho} is typing…`
                  : members.length
                    ? `${members.length} members · 👑 ${members.find((x) => x.is_president)?.display_name ?? 'no President'}`
                    : 'Tap for group info'}
              </Txt>
            </View>
          </Pressable>
        ) : (
          <View style={styles.headerTitle}>
            <Pressable
              disabled={!otherMoment}
              onPress={() => navigation.navigate('Moments', { startUserId: other.id })}
              accessibilityLabel={otherMoment ? `See ${other.display_name}’s moments` : undefined}
              style={{ alignItems: 'center', justifyContent: 'center' }}
            >
              {Number(otherMoment?.unseen) > 0 ? <PulseHalo size={46} /> : null}
              <Avatar
                name={other.display_name}
                uri={other.avatar_url}
                userId={other.id}
                size={otherMoment || mood ? 36 : 40}
                online={!blocked && isOnline}
                ring={!!otherMoment || !!mood}
                ringColors={
                  Number(otherMoment?.unseen) > 0 ? MOMENT_RING
                  : otherMoment ? ['#5B5675', '#3A3550']
                  : mood?.colors
                }
              />
            </Pressable>
            <Pressable onPress={() => setCard(other)} style={{ flexShrink: 1 }} accessibilityLabel={`${other.display_name}’s profile`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Txt weight="bold" size={17} numberOfLines={1} style={{ flexShrink: 1 }}>{other.display_name}</Txt>
                <NameBadge badge={other.badge} userId={other.id} size={15} />
                {isMuted ? <Icon name="belloff" size={14} color={colors.textDim} /> : null}
              </View>
              <Txt size={12} numberOfLines={1} color={colors.textDim}>
                <Txt weight={live ? 'semibold' : 'regular'} size={12} color={live ? colors.online : colors.textDim}>{status}</Txt>
                {extras.length ? ` · ${extras.join(' · ')}` : ''}
              </Txt>
            </Pressable>
          </View>
        )}
      </ScreenHeader>
    <Animated.View style={[{ flex: 1 }, shakeStyle]}>
    <KeyboardAvoid>
      {pinnedMsg && !pinnedMsg.deleted ? (
        <Pressable onPress={() => jumpTo(pinnedMsg.id)} style={({ pressed }) => [styles.pinnedBar, pressed && { opacity: 0.8 }]} accessibilityLabel="Go to the pinned message">
          <Icon name="pin" size={16} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <Txt weight="bold" size={12} color={colors.accent}>Pinned message</Txt>
            <Txt size={14} numberOfLines={1}>{snippetOf(pinnedMsg)}</Txt>
          </View>
        </Pressable>
      ) : null}
      {messages === null ? (
        <View style={styles.skeletons}>
          {[180, 120, 220, 90, 160].map((w, i) => (
            <Skeleton key={i} width={w} height={38} radius={18} style={{ alignSelf: i % 2 ? 'flex-end' : 'flex-start' }} />
          ))}
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={items}
          inverted
          onScrollToIndexFailed={({ index, averageItemLength }) => {
            listRef.current?.scrollToOffset({ offset: index * (averageItemLength || 80), animated: true });
            setTimeout(() => listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true }), 400);
          }}
          keyExtractor={(it) => it.key}
          renderItem={renderItem}
          onEndReached={loadOlder}
          onEndReachedThreshold={0.4}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingVertical: 10, flexGrow: 1 }}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.accent} style={{ margin: 16 }} /> : null}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Avatar name={isGroup ? group?.name ?? other.display_name : other.display_name} uri={isGroup ? group?.photo_url : other.avatar_url} size={72} />
              <Txt weight="bold" size={18} style={{ marginTop: 12 }}>{isGroup ? group?.name ?? other.display_name : other.display_name}</Txt>
              <Txt size={14} color={colors.textDim}>{isGroup ? `${members.length || ''} members` : `@${other.username}`}</Txt>
              <Txt size={15} color={colors.textDim} style={{ marginTop: 14, textAlign: 'center' }}>
                {isGroup ? 'No messages yet. Say hi to the group!' : 'No messages yet. Say hi, or send a snap.'}
              </Txt>
            </View>
          }
        />
      )}

      {otherTyping && !blocked && (
        <View style={styles.typingRow}>
          <Glass radius={20} strong style={styles.typingBubble}>
            <TypingDots />
          </Glass>
        </View>
      )}

      {editing && (
        <View style={styles.replyBar}>
          <Gradient colors={['#FFD873', '#FF8A3D']} style={styles.replyAccent} />
          <View style={{ flex: 1 }}>
            <Txt weight="bold" size={13} color="#FFC24B">Editing message</Txt>
            <Txt size={14} color={colors.textDim} numberOfLines={1}>{snippetOf(editing)}</Txt>
          </View>
          <Pressable onPress={cancelEdit} hitSlop={10} accessibilityLabel="Cancel editing">
            <Icon name="close" size={18} color={colors.textDim} />
          </Pressable>
        </View>
      )}

      {mentionList.length > 0 && !blocked && !unsynced ? <MentionSuggest people={mentionList} onPick={pickMention} /> : null}

      {replyTo && (
        <View style={styles.replyBar}>
          <Gradient colors={gradients.primary} style={styles.replyAccent} />
          <View style={{ flex: 1 }}>
            <Txt weight="bold" size={13} color={colors.accent}>
              Replying to {replyTo.sender_id === myId ? 'yourself' : isGroup ? nameOf(replyTo.sender_id) : other.display_name}
            </Txt>
            <Txt size={14} color={colors.textDim} numberOfLines={1}>{snippetOf(replyTo)}</Txt>
          </View>
          <Pressable onPress={() => setReplyTo(null)} hitSlop={10} accessibilityLabel="Cancel reply">
            <Icon name="close" size={18} color={colors.textDim} />
          </Pressable>
        </View>
      )}

      {scheduled.length > 0 && !blocked && !unsynced ? (
        <Pressable onPress={() => setScheduledOpen(true)} style={styles.scheduledPill} accessibilityLabel="Your scheduled messages">
          <Icon name="clock" size={15} color={colors.accent} />
          <Txt weight="bold" size={13} color={colors.text}>
            {scheduled.length} scheduled · next {dateTimeLabel(scheduled[0].send_at)}
          </Txt>
        </Pressable>
      ) : null}

      {blocked ? (
        <View style={[styles.blockedBar, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          {block.i_blocked ? (
            <>
              <Txt size={15} color={colors.textDim} style={{ textAlign: 'center' }}>
                You blocked {other.display_name}. Unblock to send messages.
              </Txt>
              <PrimaryButton title="Unblock" onPress={doUnblock} style={{ alignSelf: 'stretch' }} />
            </>
          ) : (
            <Txt size={15} color={colors.textDim} style={{ textAlign: 'center' }}>
              You can’t send messages in this chat.
            </Txt>
          )}
        </View>
      ) : unsynced ? (
        <View style={[styles.blockedBar, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          <Txt size={15} color={colors.textDim} style={{ textAlign: 'center' }}>
            {syncStatus === 'incoming'
              ? `${other.display_name} wants to sync with you. Sync back to message each other.`
              : syncStatus === 'outgoing'
                ? `Waiting for ${other.display_name} to sync back.`
                : `You and ${other.display_name} aren’t synced. Sync to message each other again.`}
          </Txt>
          <SyncButton user={{ id: initialOther.id, display_name: other.display_name }} status={syncStatus} onChanged={syncs.reload} />
        </View>
      ) : (
      <>
      {isGroup && !recording ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 44 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 6 }}>
          <Pressable onPress={() => setTopic('')} style={[styles.topicChip, !topic && styles.topicOn]}>
            <Txt size={13} weight="bold" color="#fff">All</Txt>
          </Pressable>
          {topics.map((name) => (
            <Pressable key={name} onPress={() => setTopic(name)} style={[styles.topicChip, topic === name && styles.topicOn]}>
              <Txt size={13} weight="semibold" color="#fff">#{name}</Txt>
            </Pressable>
          ))}
          <Pressable onPress={() => setTopicOpen(true)} style={styles.topicChip}>
            <Txt size={13} weight="bold" color="#fff">+ Topic</Txt>
          </Pressable>
        </ScrollView>
      ) : null}
      <View ref={inputFrost} style={[styles.inputBar, { paddingBottom: keyboardOpen ? 10 : Math.max(insets.bottom, 10) }]}>
        {recording ? (
          <VoiceRecorder onCancel={() => setRecording(false)} onSend={onSendVoice} />
        ) : (
        <>
        <Pressable
          onPress={() => setAttachOpen(true)}
          style={({ pressed }) => [styles.roundBtn, pressed && { backgroundColor: colors.glassPressed }]}
          accessibilityLabel="Send a photo or snap"
        >
          <Icon name="plus" size={22} color={colors.text} />
        </Pressable>
        {!editing && (
          <Pressable
            onPress={() => setStickerOpen(true)}
            style={({ pressed }) => [styles.roundBtn, pressed && { backgroundColor: colors.glassPressed }]}
            accessibilityLabel="Send a sticker"
          >
            <Icon name="sticker" size={21} color={colors.text} />
          </Pressable>
        )}
        <TextInput
          ref={inputRef}
          style={styles.input}
          value={text}
          onChangeText={onChangeText}
          onSelectionChange={(e) => setCaret(e.nativeEvent.selection?.end ?? null)}
          onSubmitEditing={() => { if (text.trim()) onSend(); }}
          submitBehavior="submit"
          returnKeyType="send"
          placeholder="Message"
          placeholderTextColor={colors.textFaint}
          selectionColor={colors.pink}
          multiline
          maxLength={4000}
        />
        {canSend ? (
          <Pressable
            onPress={() => onSend()}
            onLongPress={editing ? undefined : () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); setSendOptsOpen(true); }}
            delayLongPress={300}
            style={({ pressed }) => [styles.glow, pressed && { transform: [{ scale: 0.92 }] }]}
            accessibilityLabel="Send message. Hold for effects and scheduling."
          >
            <Gradient colors={gradients.primary} style={styles.sendBtn}>
              <Icon name="send" size={20} color="#fff" />
            </Gradient>
          </Pressable>
        ) : (
          <>
            <Pressable onPress={() => onPick(isGroup ? 'camera' : 'snap')} style={({ pressed }) => [styles.roundBtn, pressed && { backgroundColor: colors.glassPressed }]} accessibilityLabel={isGroup ? 'Camera' : 'Take a snap'}>
              <Icon name="camera" size={20} color={colors.snap} />
            </Pressable>
            <Pressable
              onPress={() => {
                const now = Date.now();
                if (now - lastMicTap.current < 320) {
                  lastMicTap.current = 0;
                  onPick('videosnap');
                  return;
                }
                lastMicTap.current = now;
                setTimeout(() => {
                  if (Date.now() - lastMicTap.current >= 300) setRecording(true);
                }, 320);
              }}
              style={({ pressed }) => [styles.glow, pressed && { transform: [{ scale: 0.92 }] }]}
              accessibilityLabel="Record a voice note. Double tap for a video message."
            >
              <Gradient colors={gradients.primary} style={styles.sendBtn}>
                <Icon name="mic" size={21} color="#fff" />
              </Gradient>
            </Pressable>
          </>
        )}
        </>
        )}
      </View>
      </>
      )}

      <StickerSheet visible={stickerOpen} myId={myId} onClose={() => setStickerOpen(false)} onPick={onSendSticker} />
      <AttachSheet visible={attachOpen} onClose={() => setAttachOpen(false)} onPick={onPick} allowSnaps={!isGroup} />
      <SendPreview preview={preview} recipient={other.display_name} onCancel={() => setPreview(null)} onSend={onSendPreview} />
      <MediaViewer message={viewing} isSnap={viewing?.type === 'snap'} onClose={closeViewer} />
      <OptionsSheet
        visible={menuOpen}
        title={`@${other.username}`}
        onClose={() => setMenuOpen(false)}
        options={isGroup ? [
          { icon: 'group', label: 'Group info', onPress: () => { setMenuOpen(false); navigation.navigate('GroupInfo', { chatId }); } },
          { icon: 'search', label: 'Search in chat', onPress: () => { setMenuOpen(false); setSearchOpen(true); } },
          { icon: 'clock', label: vanishMs ? 'Disappearing messages on' : 'Disappearing messages', onPress: () => { setMenuOpen(false); setVanishOpen(true); } },
          { icon: 'doc', label: 'Export chat', onPress: exportChat },
          { icon: 'star', label: 'Starred messages', onPress: () => { setMenuOpen(false); navigation.navigate('Starred'); } },
          { icon: 'sparkle', label: 'Chat theme', onPress: () => { setMenuOpen(false); setThemeOpen(true); } },
          { icon: isMuted ? 'bell' : 'belloff', label: isMuted ? 'Unmute notifications' : 'Mute notifications', onPress: () => { setMenuOpen(false); isMuted ? mute(null) : setMuteOpen(true); } },
          { icon: 'grid', label: 'Gallery', onPress: () => { setMenuOpen(false); navigation.navigate('Gallery', { chatId, other }); } },
          { icon: 'leaf', label: 'Chat garden', onPress: () => { setMenuOpen(false); setGardenOpen(true); } },
          { icon: 'trash', label: 'Clear chat', color: colors.danger, onPress: clearChatForMe },
        ] : [
          { icon: 'user', label: `View ${other.display_name}’s profile`, onPress: () => { setMenuOpen(false); setCard(other); } },
          { icon: 'search', label: 'Search in chat', onPress: () => { setMenuOpen(false); setSearchOpen(true); } },
          { icon: 'clock', label: vanishMs ? 'Disappearing messages on' : 'Disappearing messages', onPress: () => { setMenuOpen(false); setVanishOpen(true); } },
          { icon: 'doc', label: 'Export chat', onPress: exportChat },
          { icon: 'star', label: 'Starred messages', onPress: () => { setMenuOpen(false); navigation.navigate('Starred'); } },
          ...(!blocked && !unsynced ? [{ icon: 'sparkle', label: 'Chat theme', onPress: () => { setMenuOpen(false); setThemeOpen(true); } }] : []),
          { icon: isMuted ? 'bell' : 'belloff', label: isMuted ? 'Unmute notifications' : 'Mute notifications', onPress: () => { setMenuOpen(false); isMuted ? mute(null) : setMuteOpen(true); } },
          { icon: 'grid', label: 'Gallery', onPress: () => { setMenuOpen(false); navigation.navigate('Gallery', { chatId, other }); } },
          { icon: 'leaf', label: 'Chat garden', onPress: () => { setMenuOpen(false); setGardenOpen(true); } },
          { icon: 'trash', label: 'Clear chat', color: colors.danger, onPress: clearChatForMe },
          block.i_blocked
            ? { icon: 'block', label: `Unblock ${other.display_name}`, onPress: doUnblock }
            : { icon: 'block', label: `Block ${other.display_name}`, color: colors.danger, onPress: confirmBlock },
          { icon: 'flag', label: `Report ${other.display_name}`, color: colors.danger, onPress: reportUser },
        ]}
      />
      <ReportSheet target={reportTarget} onClose={() => setReportTarget(null)} onBlock={doBlock} />
      <ChatThemeSheet visible={themeOpen} current={chatThemeKey} onClose={() => setThemeOpen(false)} onPick={pickChatTheme} onLocked={openAura} />
      <SendOptionsSheet
        visible={sendOptsOpen}
        text={text}
        isAura={isAura}
        onClose={() => setSendOptsOpen(false)}
        onEffect={onSendWithEffect}
        onSchedule={onSchedule}
        onUpsell={openAura}
      />
      <ScheduledSheet visible={scheduledOpen} items={scheduled} onClose={() => setScheduledOpen(false)} onCancel={cancelScheduled} />
      <OptionsSheet
        visible={muteOpen}
        title="Mute notifications for…"
        onClose={() => setMuteOpen(false)}
        options={[
          { icon: 'belloff', label: '1 hour', onPress: () => mute(1) },
          { icon: 'belloff', label: '8 hours', onPress: () => mute(8) },
          { icon: 'belloff', label: '1 week', onPress: () => mute(24 * 7) },
          { icon: 'belloff', label: 'Always', onPress: () => mute('always') },
        ]}
      />
      <UserCard
        visible={!!card}
        user={card}
        chatId={!isGroup && card?.id === other.id ? chatId : undefined}
        garden={!isGroup && card?.id === other.id ? gardenState(garden) : undefined}
        muteLabel={muteLabel}
        onClose={() => setCard(null)}
        onGallery={!isGroup && card?.id === other.id ? () => { setCard(null); navigation.navigate('Gallery', { chatId, other }); } : undefined}
        onGarden={!isGroup && card?.id === other.id ? () => { setCard(null); setGardenOpen(true); } : undefined}
        onTheme={!isGroup && card?.id === other.id && !blocked && !unsynced ? () => { setCard(null); setThemeOpen(true); } : undefined}
        onMute={!isGroup && card?.id === other.id ? () => { setCard(null); isMuted ? mute(null) : setMuteOpen(true); } : undefined}
        onReport={card ? () => setReportTarget({ reporterId: myId, userId: card.id, name: card.display_name, alreadyBlocked: false }) : undefined}
      />
      <OptionsSheet
        visible={vanishOpen}
        title="Messages disappear after…"
        onClose={() => setVanishOpen(false)}
        options={[
          { icon: 'clock', label: '24 hours', onPress: () => setVanish(24 * 60 * 60 * 1000) },
          { icon: 'clock', label: '7 days', onPress: () => setVanish(7 * 24 * 60 * 60 * 1000) },
          { icon: 'close', label: 'Turn off', onPress: () => setVanish(0) },
        ]}
      />
      <Modal visible={pollOpen} transparent animationType="slide" onRequestClose={() => setPollOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={() => setPollOpen(false)} />
        <View style={styles.sheetBox}>
          <Txt weight="bold" size={18}>New poll</Txt>
          <TextInput value={pollQ} onChangeText={setPollQ} placeholder="Question" placeholderTextColor={colors.textFaint} style={styles.sheetInput} />
          <TextInput value={pollA} onChangeText={setPollA} placeholder="Choice 1" placeholderTextColor={colors.textFaint} style={styles.sheetInput} />
          <TextInput value={pollB} onChangeText={setPollB} placeholder="Choice 2" placeholderTextColor={colors.textFaint} style={styles.sheetInput} />
          <Pressable onPress={sendPoll}><Gradient colors={gradients.primary} style={styles.sheetBtn}><Txt weight="bold" color="#fff">Send poll</Txt></Gradient></Pressable>
        </View>
      </Modal>
      <Modal visible={placeOpen} transparent animationType="slide" onRequestClose={() => setPlaceOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={() => setPlaceOpen(false)} />
        <View style={styles.sheetBox}>
          <Txt weight="bold" size={18}>Share a place</Txt>
          <TextInput value={place} onChangeText={setPlace} placeholder="Place or address" placeholderTextColor={colors.textFaint} style={styles.sheetInput} />
          <Pressable onPress={() => sendPlace(false)}><Gradient colors={gradients.primary} style={styles.sheetBtn}><Txt weight="bold" color="#fff">Send place</Txt></Gradient></Pressable>
          <Pressable onPress={() => sendPlace(true)} style={{ marginTop: 8 }}><Txt weight="semibold" color={colors.accent}>Use this phone’s location</Txt></Pressable>
        </View>
      </Modal>
      <Modal visible={topicOpen} transparent animationType="fade" onRequestClose={() => setTopicOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={() => setTopicOpen(false)} />
        <View style={styles.sheetBox}>
          <Txt weight="bold" size={18}>New topic</Txt>
          <TextInput value={topicName} onChangeText={setTopicName} placeholder="Topic name" placeholderTextColor={colors.textFaint} style={styles.sheetInput} />
          <Pressable onPress={addTopic}><Gradient colors={gradients.primary} style={styles.sheetBtn}><Txt weight="bold" color="#fff">Add topic</Txt></Gradient></Pressable>
        </View>
      </Modal>
      <CapsuleComposer visible={capsuleOpen} recipient={other.display_name} onClose={() => setCapsuleOpen(false)} onSend={onSendCapsule} />
      <GardenSheet visible={gardenOpen} garden={garden} name={other.display_name} onClose={() => setGardenOpen(false)} />
      <GardenCelebration
        celebration={celebration}
        onClose={() => {
          setCelebration(null);
          setGardenOpen(true); // show them the garden right after the party
        }}
      />
      <MessageActions
        message={actionFor}
        mine={actionFor?.sender_id === myId}
        myReaction={actionFor?.reactions?.[myId]}
        canReply={!blocked && !actionFor?.deleted}
        canEdit={!blocked && !unsynced && canEdit(actionFor)}
        canSaveSticker={actionFor?.type === 'sticker' && !actionFor?.deleted && isCustomSticker(actionFor?.body)}
        onEdit={() => startEdit(actionFor)}
        onSaveSticker={onSaveSticker}
        onReport={reportMessage}
        onClose={() => setActionFor(null)}
        onReact={onReact}
        onReply={() => startReply(actionFor)}
        onCopy={onCopy}
        onDelete={onDelete}
        canForward={api.canForward(actionFor)}
        onForward={onForward}
        starred={!!actionFor && starredIds.has(actionFor.id)}
        onStar={actionFor && !actionFor.deleted && actionFor.type !== 'snap' ? onStar : undefined}
        canPin={!!actionFor && !actionFor.deleted && !blocked && !['snap', 'system'].includes(actionFor.type)}
        pinned={!!actionFor && pinnedId === actionFor.id}
        onPin={onPin}
        onDeleteForMe={onDeleteForMe}
      />
      <ForwardSheet message={forwardFor} currentChatId={chatId} onClose={() => setForwardFor(null)} onSend={doForward} />
      <ChatSearchSheet
        visible={searchOpen}
        chatId={chatId}
        hidden={isHidden}
        nameOf={(uid) => (uid === myId ? 'You' : isGroup ? nameOf(uid) : other.display_name)}
        onClose={() => setSearchOpen(false)}
        onPick={(m) => {
          setSearchOpen(false);
          setTimeout(() => jumpTo(m.id), 250);
        }}
      />
    </KeyboardAvoid>
    </Animated.View>
    <EffectOverlay play={effectPlay} onDone={() => setEffectPlay(null)} />
    </Screen>
  );
}

function TypingDots() {
  const dots = [useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current];
  useEffect(() => {
    const loops = dots.map((d, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(d, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(d, { toValue: 0, duration: 300, useNativeDriver: true }),
          Animated.delay((2 - i) * 150),
        ])
      )
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, []);
  return (
    <View style={{ flexDirection: 'row', gap: 5 }}>
      {dots.map((d, i) => (
        <Animated.View
          key={i}
          style={{
            width: 7, height: 7, borderRadius: 4, backgroundColor: i === 1 ? colors.pink : i === 2 ? colors.cyan : colors.violet,
            opacity: d.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
            transform: [{ translateY: d.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  headerTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  gardenBtn: { height: 40, minWidth: 40, paddingHorizontal: 6, borderRadius: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  headerBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  skeletons: { flex: 1, justifyContent: 'flex-end', padding: 14, gap: 10 },
  pinnedBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8,
    backgroundColor: 'rgba(20,14,48,0.82)', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  dayWrap: { alignItems: 'center', marginVertical: 12 },
  systemPill: { paddingHorizontal: 14, paddingVertical: 7, maxWidth: '86%' },
  dayPill: { paddingHorizontal: 14, paddingVertical: 5 },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  typingRow: { paddingHorizontal: 10, paddingBottom: 6 },
  typingBubble: { alignSelf: 'flex-start', paddingHorizontal: 16, paddingVertical: 14 },
  replyBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(11,8,32,0.6)',
    paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)',
  },
  replyAccent: { width: 3, alignSelf: 'stretch', borderRadius: 2 },
  scheduledPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', marginBottom: 8,
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999,
    backgroundColor: 'rgba(11,8,32,0.7)', borderWidth: 1, borderColor: 'rgba(185,164,255,0.45)',
  },
  inputBar: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 10,
    backgroundColor: 'rgba(11,8,32,0.6)', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)',
  },
  topicChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)' },
  topicOn: { backgroundColor: '#7B5CFF' },
  sheetBox: { backgroundColor: colors.sheet, padding: 18, gap: 10, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  sheetInput: { color: colors.text, backgroundColor: colors.glass, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  sheetBtn: { height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  roundBtn: {
    width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder,
  },
  input: {
    flex: 1, minHeight: 46, maxHeight: 140, color: colors.text,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
    fontFamily: font.medium, fontSize: 16, borderRadius: 23,
    paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12,
  },
  glow: {
    borderRadius: 23, shadowColor: colors.pink, shadowOpacity: 0.6, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },
  sendBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  blockedBar: {
    backgroundColor: 'rgba(11,8,32,0.7)', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 20, paddingTop: 16, gap: 12, alignItems: 'center',
  },
});
