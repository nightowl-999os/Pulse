import React, { useEffect, useState } from 'react';
import { View, Pressable, Modal, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { usePresence } from '../context/PresenceContext';
import { useSyncs } from '../hooks/useSyncs';
import * as api from '../lib/api';
import { callsSupported, callsUnavailableReason } from '../lib/calls';
import { confirm, notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import { lastSeenLabel, dateTimeLabel } from '../lib/format';
import Sheet, { Grabber } from './Sheet';
import Avatar from './Avatar';
import NameBadge from './NameBadge';
import SyncButton from './SyncButton';
import Txt from './Txt';
import Icon from './Icon';
import { Gradient } from './Glass';
import { colors, gradients, activeMood, isFree } from '../theme';
import AsyncStorage from '@react-native-async-storage/async-storage';

function Action({ icon, label, onPress, disabled }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.action, disabled && { opacity: 0.4 }, pressed && { transform: [{ scale: 0.94 }] }]} accessibilityLabel={label}>
      <Gradient colors={gradients.primary} style={styles.actionIcon}>
        <Icon name={icon} size={20} color="#fff" />
      </Gradient>
      <Txt weight="semibold" size={12}>{label}</Txt>
    </Pressable>
  );
}

function Row({ icon, label, value, onPress, danger }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.glassPressed }]}>
      <Icon name={icon} size={19} color={danger ? colors.danger : colors.text} />
      <Txt weight="semibold" size={15} color={danger ? colors.danger : colors.text} style={{ flex: 1 }}>{label}</Txt>
      {value ? <Txt size={13} color={colors.textDim}>{value}</Txt> : null}
      {onPress && !danger ? <Icon name="chevron" size={16} color={colors.textDim} /> : null}
    </Pressable>
  );
}

/**
 * Someone's profile card: who they are, quick actions, what you share, and safety options.
 * `chatId` is your one-to-one chat with them (when opened from that chat); the on* props add chat-only rows.
 */
export default function UserCard({ visible, user, chatId, garden, muteLabel, onClose, onGallery, onGarden, onTheme, onMute, onReport }) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { session } = useAuth();
  const myId = session.user.id;
  const { online: onlineIds } = usePresence() ?? {};
  const { byId, list, reload } = useSyncs(visible ? myId : null);
  const [profile, setProfile] = useState(null);
  const [groups, setGroups] = useState(null);
  const [block, setBlock] = useState({ i_blocked: false, blocked_me: false });
  const [moment, setMoment] = useState(null);
  const [pinned, setPinned] = useState([]);
  const [busy, setBusy] = useState(null);
  const [limited, setLimited] = useState(false);

  const id = user?.id;
  useEffect(() => {
    if (!visible || !id) return;
    setProfile(null);
    setGroups(null);
    api.getProfile(id).then(setProfile).catch(() => setProfile(user));
    api.groupsInCommon(id).then(setGroups).catch(() => setGroups([]));
    api.blockStatus(id).then(setBlock).catch(() => {});
    api.momentsFeed().then((f) => setMoment(f.find((a) => a.user_id === id) ?? null)).catch(() => {});
    setPinned([]);
    api.pinnedMoments(id).then((list) => setPinned(list ?? [])).catch(() => {});
    setLimited(false);
    AsyncStorage.getItem('pulse.viewonce.v1').then(async (on) => {
      if (on !== '1' || !id) return;
      const seenKey = `pulse.viewonce.seen.${id}.v1`;
      const seen = await AsyncStorage.getItem(seenKey);
      if (seen === '1') setLimited(true);
      else AsyncStorage.setItem(seenKey, '1').catch(() => {});
    }).catch(() => {});
  }, [visible, id]);

  if (!user) return null;
  const p = { ...user, ...(profile ?? {}) };
  const isMe = id === myId;
  const sync = byId[id] ?? 'none';
  const syncedSince = list?.find((s) => s.user_id === id && s.status === 'synced')?.since;
  const blocked = block.i_blocked || block.blocked_me;
  const canTalk = sync === 'synced' && !blocked && !isMe;
  const mood = activeMood(p.mood, p.mood_until);
  const online = onlineIds?.has?.(id);

  const openChat = async () => {
    setBusy('chat');
    try {
      const cid = chatId ?? (await api.openDirectChat(id));
      onClose();
      if (!chatId) navigation.navigate('Chat', { chatId: cid, other: p });
    } catch (e) {
      notify('Couldn’t open the chat', friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const call = async (kind) => {
    if (!callsSupported) return notify('Calls need the full app', callsUnavailableReason());
    setBusy(kind);
    try {
      const cid = chatId ?? (await api.openDirectChat(id));
      const c = await api.startCall(cid, kind);
      onClose();
      navigation.navigate('Call', { callId: c.id, incoming: false, peer: p, kind });
    } catch (e) {
      notify('Couldn’t start the call', friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const toggleBlock = async () => {
    if (block.i_blocked) {
      try {
        await api.unblockUser(myId, id);
        setBlock((b) => ({ ...b, i_blocked: false }));
      } catch (e) {
        notify('Something went wrong', friendlyError(e));
      }
      return;
    }
    const ok = await confirm(`Block ${p.display_name}?`, 'They won’t be able to message, call or sync with you. You can unblock them later.', { confirmText: 'Block', destructive: true });
    if (!ok) return;
    try {
      await api.blockUser(myId, id);
      setBlock((b) => ({ ...b, i_blocked: true }));
      reload();
    } catch (e) {
      notify('Something went wrong', friendlyError(e));
    }
  };

  const unsync = async () => {
    const ok = await confirm(`Unsync with ${p.display_name}?`, 'You won’t be able to message or call each other until one of you syncs again. Your chat history stays.', { confirmText: 'Unsync', destructive: true });
    if (!ok) return;
    try {
      await api.removeSync(id);
      reload();
    } catch (e) {
      notify('Something went wrong', friendlyError(e));
    }
  };

  const status = isMe ? 'This is you'
    : blocked ? ''
    : online ? 'Online now'
    : p.last_seen ? lastSeenLabel(p.last_seen).replace(/^last/, 'Last') : '';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingBottom: insets.bottom + 12, maxHeight: '88%' }}>
        <Grabber />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 8, gap: 14 }}>
          {/* Who they are */}
          <View style={{ alignItems: 'center', gap: 4 }}>
            <Pressable
              disabled={!moment}
              onPress={() => { onClose(); navigation.navigate('Moments', { startUserId: id }); }}
              accessibilityLabel={moment ? `See ${p.display_name}’s moments` : undefined}
            >
              <Avatar name={p.display_name} uri={p.avatar_url} userId={id} size={96} ring={!!moment || !!mood} ringColors={moment ? gradients.primary : mood?.colors} online={!blocked && online} />
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
              <Txt weight="extrabold" size={22}>{p.display_name}</Txt>
              <NameBadge badge={p.badge} userId={id} size={18} />
            </View>
            <Txt size={14} color={colors.textDim}>@{p.username}</Txt>
            <View style={styles.chips}>
              {status ? <View style={styles.chip}><Txt size={12} color={online ? colors.online : colors.textDim} weight="semibold">{status}</Txt></View> : null}
              {mood && !blocked ? <View style={styles.chip}><Txt size={12} weight="semibold">{mood.emoji} {mood.label}</Txt></View> : null}
              {isFree(p.free_until) && !blocked ? <View style={[styles.chip, { backgroundColor: 'rgba(75,240,176,0.16)' }]}><Txt size={12} weight="bold" color={colors.online}>Free to talk</Txt></View> : null}
              {moment ? <View style={styles.chip}><Txt size={12} weight="semibold">✨ Moment live</Txt></View> : null}
            </View>
          </View>

          {/* Quick actions */}
          {!isMe && (
            canTalk ? (
              <View style={styles.actions}>
                {!chatId && <Action icon="send" label={busy === 'chat' ? '…' : 'Message'} onPress={openChat} disabled={!!busy} />}
                <Action icon="phone" label={busy === 'audio' ? '…' : 'Voice call'} onPress={() => call('audio')} disabled={!!busy} />
                <Action icon="video" label={busy === 'video' ? '…' : 'Video call'} onPress={() => call('video')} disabled={!!busy} />
                {moment ? <Action icon="sparkle" label="Moments" onPress={() => { onClose(); navigation.navigate('Moments', { startUserId: id }); }} /> : null}
              </View>
            ) : !blocked ? (
              <View style={{ alignItems: 'center', gap: 8 }}>
                <Txt size={13} color={colors.textDim} style={{ textAlign: 'center' }}>
                  {sync === 'incoming' ? `${p.display_name} wants to sync with you.`
                    : sync === 'outgoing' ? `Waiting for ${p.display_name} to sync back.`
                    : `Sync with ${p.display_name} to message and call each other.`}
                </Txt>
                <SyncButton user={{ id, display_name: p.display_name }} status={sync} onChanged={reload} />
              </View>
            ) : null
          )}

          {/* Pinned moments (Pulse Aura) */}
          {pinned.length > 0 && !blocked ? (
            <Pressable
              onPress={() => {
                onClose();
                navigation.navigate('Moments', {
                  pinnedOf: { user_id: id, username: p.username, display_name: p.display_name, avatar_url: p.avatar_url, badge: p.badge },
                });
              }}
              style={({ pressed }) => [styles.card, styles.row, pressed && { backgroundColor: colors.glassPressed }]}
              accessibilityLabel={`${isMe ? 'Your' : `${p.display_name}’s`} pinned moments`}
            >
              <Icon name="pin" size={19} color="#E9E2FF" />
              <Txt weight="semibold" size={15} style={{ flex: 1 }}>{isMe ? 'Your pinned moments' : 'Pinned moments'}</Txt>
              <Txt size={13} color={colors.textDim}>{pinned.length}</Txt>
              <Icon name="chevron" size={16} color={colors.textDim} />
            </Pressable>
          ) : null}

          {/* What you share */}
          {!isMe && !limited && (
            <View style={styles.card}>
              {syncedSince ? <Row icon="sync" label="Synced since" value={dateTimeLabel(syncedSince).split(',')[0]} /> : null}
              {garden && garden.streak > 0 ? <Row icon="leaf" label="Chat streak" value={`🔥 ${garden.streak} day${garden.streak === 1 ? '' : 's'}`} onPress={onGarden} /> : null}
              {onGarden && !(garden && garden.streak > 0) ? <Row icon="leaf" label="Chat garden" onPress={onGarden} /> : null}
              {onGallery ? <Row icon="grid" label="Photos & videos" onPress={onGallery} /> : null}
              {onTheme ? <Row icon="sparkle" label="Chat theme" onPress={onTheme} /> : null}
              {onMute ? <Row icon="bell" label="Notifications" value={muteLabel} onPress={onMute} /> : null}
            </View>
          )}

          {/* Groups in common */}
          {!isMe && !limited && (
            groups === null ? (
              <ActivityIndicator color={colors.pink} />
            ) : groups.length ? (
              <View style={styles.card}>
                <Txt weight="bold" size={13} color={colors.textDim} style={{ paddingHorizontal: 14, paddingTop: 12 }}>
                  {groups.length} group{groups.length === 1 ? '' : 's'} in common
                </Txt>
                {groups.slice(0, 8).map((g) => (
                  <Pressable
                    key={g.id}
                    onPress={() => { onClose(); navigation.navigate('Chat', { chatId: g.id, group: { id: g.id, name: g.name, photo_url: g.photo_url } }); }}
                    style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.glassPressed }]}
                  >
                    <Avatar name={g.name} uri={g.photo_url} size={34} />
                    <Txt weight="semibold" size={15} style={{ flex: 1 }} numberOfLines={1}>{g.name}</Txt>
                    <Txt size={12} color={colors.textDim}>{Number(g.member_count)} members</Txt>
                  </Pressable>
                ))}
              </View>
            ) : null
          )}

          {/* Safety */}
          {!isMe && (
            <View style={styles.card}>
              {sync === 'synced' ? <Row icon="close" label="Unsync" onPress={unsync} danger /> : null}
              <Row icon="block" label={block.i_blocked ? `Unblock ${p.display_name}` : `Block ${p.display_name}`} onPress={toggleBlock} danger />
              {onReport ? <Row icon="flag" label={`Report ${p.display_name}`} onPress={() => { onClose(); onReport(); }} danger /> : null}
            </View>
          )}
        </ScrollView>
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.glassStrong },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 18 },
  action: { alignItems: 'center', gap: 6, minWidth: 64 },
  actionIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 20, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13 },
});
