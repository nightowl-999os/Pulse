import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, FlatList, Pressable, RefreshControl, StyleSheet, TextInput, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { fetchChats, myChatPrefs, setChatPrefs, markRead, searchAllMessages } from '../lib/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import OptionsSheet from '../components/OptionsSheet';
import { notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import { useAuth } from '../context/AuthContext';
import { useAura } from '../context/AuraContext';
import { AURA_COLORS } from '../lib/aura';
import { inviteOnWhatsApp } from '../lib/invite';
import InviteCard from '../components/InviteCard';
import PlayBanner from '../components/PlayBanner';
import NotifyPrompt from '../components/NotifyPrompt';
import AccountSheet from '../components/AccountSheet';
import { useSyncs } from '../hooks/useSyncs';
import { usePresence } from '../context/PresenceContext';
import Screen from '../components/Screen';
import Glass, { Gradient } from '../components/Glass';
import GradientText from '../components/GradientText';
import Avatar from '../components/Avatar';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import { Skeleton, PrimaryButton } from '../components/ui';
import { listTime, ms } from '../lib/format';
import { colors, font, gradients, activeMood, isFree, MOMENT_RING } from '../theme';
import StatusSheet from '../components/StatusSheet';
import NameBadge from '../components/NameBadge';
import PulseHalo from '../components/PulseHalo';
import QuickMenu from '../components/QuickMenu';
import { momentsFeed, cleanupMyExpiredMoments } from '../lib/api';

// A pin next to the time for pinned chats.
const PinMark = ({ on }) => (on ? <Icon name="pin" size={13} color={colors.textDim} /> : null);
// Official accounts (Pulse, Nightschool, Bolt Vault) carry the "verified" badge.
const isOfficial = (c) => !c.is_group && c.other_badge === 'verified';
// The number on the badge; "marked unread" chats just get a dot.
const badgeText = (chat) => {
  const n = Number(chat.unread_count) || 0;
  return n > 99 ? '99+' : n > 0 ? String(n) : '';
};

// A small box at the top of the chat list that keeps the official accounts together.
function OfficialStrip({ items, onOpen, onLongPress, onToggle }) {
  return (
    <Glass radius={20} style={styles.offCard}>
      <View style={styles.offHead}>
        <View style={styles.offTitle}>
          <Icon name="pulse" size={13} color={colors.accent} />
          <Txt weight="semibold" size={12} color={colors.textDim}>Official channels</Txt>
        </View>
        <Pressable onPress={onToggle} hitSlop={12} style={styles.offToggle} accessibilityLabel="Expand official channels">
          <Txt weight="semibold" size={12} color={colors.textDim}>Expand</Txt>
          <View style={{ transform: [{ rotate: '90deg' }] }}>
            <Icon name="chevron" size={13} color={colors.textDim} />
          </View>
        </Pressable>
      </View>
      <View style={styles.offGrid}>
        {items.map((c) => {
          const n = Number(c.unread_count) || 0;
          return (
            <Pressable
              key={c.chat_id}
              onPress={() => onOpen(c)}
              onLongPress={() => onLongPress(c)}
              delayLongPress={320}
              style={({ pressed }) => [styles.offItem, pressed && { opacity: 0.7 }]}
            >
              <View>
                <Avatar name={c.other_display_name} uri={c.other_avatar_url} userId={c.other_id} size={30} />
                {n > 0 ? (
                  <Gradient colors={gradients.primary} style={styles.offBadge}>
                    <Txt weight="extrabold" size={9} color="#fff" style={{ lineHeight: 12 }}>{n > 99 ? '99+' : n}</Txt>
                  </Gradient>
                ) : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt weight="semibold" size={12} numberOfLines={1}>{c.other_display_name}</Txt>
                <Txt size={10} color={n > 0 ? colors.accent : colors.textDim} numberOfLines={1}>{n > 0 ? n + ' new' : 'Official'}</Txt>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Glass>
  );
}

function ChatRow({ chat, myId, online, onPress, onLongPress, moment, onOpenMoments }) {
  if (chat.is_group) return <GroupRow chat={chat} onPress={onPress} onLongPress={onLongPress} />;
  const mine = chat.last_message_sender === myId;
  const unread = Number(chat.unread_count) || (chat.marked_unread ? 1 : 0);
  const read = mine && ms(chat.other_last_read) >= ms(chat.last_message_at);
  const isSnap = chat.last_message_preview?.startsWith('📸');
  const mood = activeMood(chat.other_mood, chat.other_mood_until);
  const free = isFree(chat.other_free_until);
  const streak = Number(chat.streak) || 0;

  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} delayLongPress={320} style={({ pressed }) => [{ marginHorizontal: 14, marginBottom: 10 }, pressed && { transform: [{ scale: 0.985 }] }]}>
      {({ pressed }) => (
        <Glass radius={24} strong={unread > 0} style={[styles.row, pressed && { backgroundColor: colors.glassPressed }]}>
          <Pressable
            onPress={moment ? onOpenMoments : onPress}
            onLongPress={onLongPress}
            hitSlop={4}
            accessibilityLabel={moment ? `See ${chat.other_display_name}’s moments` : undefined}
            style={{ alignItems: 'center', justifyContent: 'center' }}
          >
            {moment?.unseen > 0 ? <PulseHalo size={62} /> : null}
            <Avatar
              name={chat.other_display_name}
              uri={chat.other_avatar_url}
              userId={chat.other_id}
              size={54}
              online={online}
              ring={!!moment || !!mood || unread > 0}
              ringColors={moment?.unseen > 0 ? MOMENT_RING : moment ? ['#5B5675', '#3A3550'] : mood ? mood.colors : gradients.primary}
            />
          </Pressable>
          <View style={styles.rowBody}>
            <View style={styles.line}>
              <Txt weight="bold" size={17} numberOfLines={1} style={{ flexShrink: 1 }}>{chat.other_display_name}</Txt>
              <NameBadge badge={chat.other_badge} userId={chat.other_id} size={15} />
              {mood ? <Txt size={14}>{mood.emoji}</Txt> : null}
              {free ? (
                <View style={styles.freeChip}>
                  <Txt weight="extrabold" size={10} color={colors.base} style={{ lineHeight: 14 }}>FREE</Txt>
                </View>
              ) : null}
              <View style={{ flex: 1 }} />
              {streak >= 2 ? <Txt weight="bold" size={12} color={colors.snap}>🔥{streak}</Txt> : null}
              <PinMark on={!!chat.pinned_at} />
              <Txt weight={unread ? 'bold' : 'regular'} size={12} color={unread ? colors.accent : colors.textDim}>
                {listTime(chat.last_message_at)}
              </Txt>
            </View>
            <View style={styles.line}>
              {mine && (
                <Txt weight="extrabold" size={13} color={read ? colors.read : colors.textDim}>{read ? '✓✓ ' : '✓ '}</Txt>
              )}
              <Txt
                weight={unread ? 'semibold' : 'regular'}
                size={15}
                color={isSnap && !mine ? colors.snap : unread ? colors.text : colors.textDim}
                numberOfLines={1}
                style={{ flex: 1 }}
              >
                {chat.last_message_preview}
              </Txt>
              {unread > 0 && (
                <Gradient colors={gradients.primary} style={styles.badge}>
                  <Txt weight="extrabold" size={12} color="#fff" style={{ lineHeight: 16 }}>
                    {badgeText(chat)}
                  </Txt>
                </Gradient>
              )}
            </View>
          </View>
        </Glass>
      )}
    </Pressable>
  );
}

function GroupRow({ chat, onPress, onLongPress }) {
  const unread = Number(chat.unread_count) || (chat.marked_unread ? 1 : 0);
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} delayLongPress={320} style={({ pressed }) => [{ marginHorizontal: 14, marginBottom: 10 }, pressed && { transform: [{ scale: 0.985 }] }]}>
      {({ pressed }) => (
        <Glass radius={24} strong={unread > 0} style={[styles.row, pressed && { backgroundColor: colors.glassPressed }]}>
          <View>
            <Avatar name={chat.group_name} uri={chat.group_photo} size={54} ring={unread > 0} />
            <View style={styles.groupTag}>
              <Icon name="group" size={12} color="#fff" />
            </View>
          </View>
          <View style={styles.rowBody}>
            <View style={styles.line}>
              <Txt weight="bold" size={17} numberOfLines={1} style={{ flexShrink: 1 }}>{chat.group_name}</Txt>
              <View style={{ flex: 1 }} />
              <PinMark on={!!chat.pinned_at} />
              <Txt weight={unread ? 'bold' : 'regular'} size={12} color={unread ? colors.accent : colors.textDim}>
                {listTime(chat.last_message_at)}
              </Txt>
            </View>
            <View style={styles.line}>
              <Txt weight={unread ? 'semibold' : 'regular'} size={15} color={unread ? colors.text : colors.textDim} numberOfLines={1} style={{ flex: 1 }}>
                {chat.last_message_preview}
              </Txt>
              {unread > 0 && (
                <Gradient colors={gradients.primary} style={styles.badge}>
                  <Txt weight="extrabold" size={12} color="#fff" style={{ lineHeight: 16 }}>{badgeText(chat)}</Txt>
                </Gradient>
              )}
            </View>
          </View>
        </Glass>
      )}
    </Pressable>
  );
}

function SkeletonRows() {
  return (
    <View style={{ paddingTop: 4 }}>
      {Array.from({ length: 6 }).map((_, i) => (
        <Glass key={i} radius={24} style={[styles.row, { marginHorizontal: 14, marginBottom: 10 }]}>
          <Skeleton width={54} height={54} radius={27} />
          <View style={{ flex: 1, gap: 10 }}>
            <Skeleton width={`${45 + ((i * 17) % 30)}%`} height={14} />
            <Skeleton width={`${60 + ((i * 11) % 30)}%`} height={12} />
          </View>
        </Glass>
      ))}
    </View>
  );
}

export default function ChatListScreen({ navigation }) {
  const { session, profile, refreshProfile } = useAuth();
  const { isAura } = useAura();
  const [accountsOpen, setAccountsOpen] = useState(false);
  const { incoming: syncRequests } = useSyncs(session.user.id);
  const { online } = usePresence();
  const insets = useSafeAreaInsets();
  const myId = session.user.id;

  const [chats, setChats] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const [chatMenu, setChatMenu] = useState(null); // the chat whose options are open
  const [filter, setFilter] = useState('');
  const [hits, setHits] = useState([]);
  const [folders, setFolders] = useState([]);
  const [folderId, setFolderId] = useState('all');
  const [folderMenu, setFolderMenu] = useState(null);
  const [newFolder, setNewFolder] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [compactOff, setCompactOff] = useState(true); // official channels as a small strip
  useEffect(() => {
    AsyncStorage.getItem('pulse.compactOfficials.v1').then((v) => { if (v === '0') setCompactOff(false); }).catch(() => {});
  }, []);
  const toggleOff = () =>
    setCompactOff((on) => {
      const next = !on;
      AsyncStorage.setItem('pulse.compactOfficials.v1', next ? '1' : '0').catch(() => {});
      return next;
    });
  const myMood = activeMood(profile?.mood, profile?.mood_until);
  const meFree = isFree(profile?.free_until);
  const timer = useRef(null);

  const [moments, setMoments] = useState({}); // user_id -> { total, unseen }

  const loadMoments = useCallback(async () => {
    try {
      const feed = await momentsFeed();
      const map = {};
      feed.forEach((a) => (map[a.user_id] = { total: Number(a.total), unseen: Number(a.unseen) }));
      setMoments(map);
    } catch {}
  }, []);

  useEffect(() => {
    cleanupMyExpiredMoments(myId, isAura);
  }, [myId, isAura]);

  const load = useCallback(async () => {
    loadMoments();
    try {
      const [list, prefs] = await Promise.all([fetchChats(), myChatPrefs().catch(() => [])]);
      const byChat = new Map((prefs ?? []).map((p) => [p.chat_id, p]));
      setChats(
        list.map((c) => {
          const p = byChat.get(c.chat_id);
          if (!p) return c;
          // After "Clear chat", the old last message isn't shown.
          const cleared = p.cleared_at && ms(p.cleared_at) >= ms(c.last_message_at);
          return {
            ...c,
            pinned_at: p.pinned_at,
            archived: p.archived,
            marked_unread: p.marked_unread,
            last_message_preview: cleared ? '' : c.last_message_preview,
          };
        })
      );
    } catch {
      setChats((c) => c ?? []);
    }
  }, []);

  const loadSoon = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(load, 250);
  }, [load]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    AsyncStorage.getItem('pulse.folders.v1').then((raw) => {
      try { setFolders(raw ? JSON.parse(raw) : []); } catch { setFolders([]); }
    }).catch(() => {});
  }, []);

  const saveFolders = (next) => {
    setFolders(next);
    AsyncStorage.setItem('pulse.folders.v1', JSON.stringify(next)).catch(() => {});
  };

  useEffect(() => {
    const q = filter.trim();
    if (q.length < 2) { setHits([]); return undefined; }
    let alive = true;
    const t = setTimeout(() => {
      searchAllMessages(q).then((rows) => { if (alive) setHits(rows ?? []); }).catch(() => { if (alive) setHits([]); });
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [filter]);

  useEffect(() => {
    const ch = supabase
      .channel(`inbox:${myId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chats' }, loadSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_members' }, loadSoon)
      .subscribe();
    return () => {
      clearTimeout(timer.current);
      supabase.removeChannel(ch);
    };
  }, [myId, loadSoon]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Pinned chats first, archived chats in their own list.
  const archivedCount = (chats ?? []).filter((c) => c.archived).length;
  const sorted = useMemo(() => {
    if (!chats) return chats;
    const inView = chats.filter((c) => !!c.archived === showArchived);
    const pinned = inView.filter((c) => c.pinned_at).sort((a, b) => ms(a.pinned_at) - ms(b.pinned_at));
    return [...pinned, ...inView.filter((c) => !c.pinned_at)];
  }, [chats, showArchived]);
  useEffect(() => {
    if (showArchived && chats && !archivedCount) setShowArchived(false);
  }, [archivedCount]);

  const updateChat = (chatId, patch) => setChats((list) => list?.map((c) => (c.chat_id === chatId ? { ...c, ...patch } : c)));
  const changePrefs = async (c, prefs, patch) => {
    setChatMenu(null);
    updateChat(c.chat_id, patch);
    try {
      await setChatPrefs(c.chat_id, prefs);
    } catch (e) {
      load();
      notify('Couldn’t change that', friendlyError(e));
    }
  };
  const chatOptions = (c) => {
    if (!c) return [];
    const unread = (Number(c.unread_count) || 0) > 0 || c.marked_unread;
    return [
      c.pinned_at
        ? { icon: 'pin', label: 'Unpin chat', onPress: () => changePrefs(c, { pinned: false }, { pinned_at: null }) }
        : { icon: 'pin', label: 'Pin to top', onPress: () => changePrefs(c, { pinned: true }, { pinned_at: new Date().toISOString(), archived: false }) },
      c.archived
        ? { icon: 'archive', label: 'Unarchive', onPress: () => changePrefs(c, { archived: false }, { archived: false }) }
        : { icon: 'archive', label: 'Archive', onPress: () => changePrefs(c, { archived: true }, { archived: true, pinned_at: null }) },
      unread
        ? {
            icon: 'check',
            label: 'Mark as read',
            onPress: () => {
              markRead(c.chat_id);
              changePrefs(c, { unread: false }, { marked_unread: false, unread_count: 0 });
            },
          }
        : { icon: 'unread', label: 'Mark as unread', onPress: () => changePrefs(c, { unread: true }, { marked_unread: true }) },
      { icon: 'archive', label: 'Add to folder', onPress: () => { setChatMenu(null); setFolderMenu(c); } },
    ];
  };

  const visible = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const folder = folders.find((x) => x.id === folderId);
    const base = !chats ? chats : folder ? chats.filter((c) => folder.chatIds.includes(c.chat_id)) : sorted;
    if (!chats || !f) return folder ? base : sorted;
    return chats.filter((c) =>
      c.is_group
        ? (c.group_name ?? '').toLowerCase().includes(f)
        : c.other_display_name.toLowerCase().includes(f) || c.other_username.includes(f)
    );
  }, [chats, filter, sorted, folders, folderId]);

  const officials = useMemo(() => (chats ?? []).filter((c) => isOfficial(c) && !c.archived), [chats]);
  const stripOn = officials.length > 0 && !filter.trim() && folderId === 'all' && !showArchived;
  const compactOn = stripOn && compactOff;
  const listData = useMemo(() => (compactOn && visible ? visible.filter((c) => !isOfficial(c)) : visible), [visible, compactOn]);

  const newMoments = Object.entries(moments).filter(([uid, m]) => uid !== myId && m.unseen > 0).length;
  const unreadTotal = (chats ?? []).reduce((n, c) => n + (Number(c.unread_count) || 0), 0);

  const openChat = (c) =>
    c.is_group
      ? navigation.navigate('Chat', { chatId: c.chat_id, group: { id: c.chat_id, name: c.group_name, photo_url: c.group_photo } })
      : navigation.navigate('Chat', {
      chatId: c.chat_id,
      other: {
        id: c.other_id,
        username: c.other_username,
        display_name: c.other_display_name,
        avatar_url: c.other_avatar_url,
        last_seen: c.other_last_seen,
        badge: c.other_badge,
      },
    });

  return (
    <Screen>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <View style={styles.headerTop}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <View style={{ alignSelf: 'flex-start' }}>
              <GradientText weight="extrabold" size={38} numberOfLines={1} style={{ letterSpacing: -1.8, lineHeight: 46 }}>pulse</GradientText>
            </View>
            <Txt size={14} color={colors.textDim}>
              {unreadTotal > 0 ? `${unreadTotal} unread message${unreadTotal === 1 ? '' : 's'}` : `Hey ${profile?.display_name?.split(' ')[0] ?? ''} 👋`}
            </Txt>
          </View>
          <Pressable
            onPress={() => navigation.navigate('Profile')}
            onLongPress={() => setAccountsOpen(true)}
            delayLongPress={350}
            hitSlop={10}
            accessibilityLabel="Your profile. Hold to switch account."
          >
            <Avatar name={profile?.display_name ?? ''} uri={profile?.avatar_url} size={42} ring aura={isAura} ringColors={myMood ? myMood.colors : isAura ? undefined : gradients.cool} />
          </Pressable>
        </View>
        <Pressable onPress={() => setStatusOpen(true)} style={({ pressed }) => [styles.statusPill, pressed && { opacity: 0.8 }]}>
          {myMood ? (
            <Gradient colors={myMood.colors} style={styles.statusDot}><Txt size={12} style={{ lineHeight: 16 }}>{myMood.emoji}</Txt></Gradient>
          ) : (
            <View style={[styles.statusDot, { backgroundColor: colors.glassStrong }]}><Txt size={12} style={{ lineHeight: 16 }}>✨</Txt></View>
          )}
          <Txt weight="semibold" size={13}>
            {myMood ? myMood.label : 'Set your vibe'}
            {meFree ? ' · free to talk' : ''}
          </Txt>
        </Pressable>
        <NotifyPrompt style={{ marginTop: 12 }} />
        <PlayBanner style={{ marginTop: 10 }} />
        {chats?.length > 0 && (
          <Glass radius={18} style={styles.search}>
            <Icon name="search" size={18} color={colors.textDim} />
            <TextInput
              value={filter}
              onChangeText={setFilter}
              placeholder="Search chats and messages"
              placeholderTextColor={colors.textFaint}
              style={styles.searchInput}
              autoCapitalize="none"
              autoCorrect={false}
              selectionColor={colors.pink}
            />
          </Glass>
        )}
        {chats?.length > 0 && !showArchived ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Pressable onPress={() => setFolderId('all')} style={[styles.chip, folderId === 'all' && styles.chipOn]}>
              <Txt size={13} weight="bold" color="#fff">All</Txt>
            </Pressable>
            {folders.map((f) => (
              <Pressable key={f.id} onPress={() => setFolderId(f.id)} style={[styles.chip, folderId === f.id && styles.chipOn]}>
                <Txt size={13} weight="semibold" color="#fff">{f.name}</Txt>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </View>

      {chats === null ? (
        <SkeletonRows />
      ) : (
        <FlatList
          data={listData}
          keyExtractor={(c) => c.chat_id}
          ListHeaderComponent={
            <>
            {compactOn ? <OfficialStrip items={officials} onOpen={openChat} onLongPress={setChatMenu} onToggle={toggleOff} /> : null}
            {stripOn && !compactOn ? (
              <Pressable onPress={toggleOff} hitSlop={10} style={styles.offCompact} accessibilityLabel="Compact official channels">
                <Txt weight="semibold" size={12} color={colors.textDim}>Compact channels</Txt>
                <View style={{ transform: [{ rotate: '-90deg' }] }}>
                  <Icon name="chevron" size={13} color={colors.textDim} />
                </View>
              </Pressable>
            ) : null}
            {filter.trim().length >= 2 && hits.length > 0 ? (
              <View style={{ marginHorizontal: 14, marginBottom: 8 }}>
                <Txt weight="bold" size={13} color={colors.textDim} style={{ marginBottom: 6 }}>Messages</Txt>
                {hits.slice(0, 8).map((h) => {
                  const chat = (chats ?? []).find((c) => c.chat_id === h.chat_id);
                  return (
                    <Pressable key={h.id} onPress={() => chat && openChat(chat)} style={{ paddingVertical: 8 }}>
                      <Txt weight="semibold" size={14}>{chat ? (chat.is_group ? chat.group_name : chat.other_display_name) : 'Chat'}</Txt>
                      <Txt size={13} color={colors.textDim} numberOfLines={1}>{h.body}</Txt>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {showArchived && !filter ? (
              <Pressable onPress={() => setShowArchived(false)} style={styles.archivedRow} accessibilityLabel="Back to all chats">
                <Icon name="back" size={18} color={colors.text} />
                <Txt weight="bold" size={16}>Archived chats</Txt>
                <Txt size={13} color={colors.textDim} style={{ flex: 1, textAlign: 'right' }}>Hold a chat to unarchive</Txt>
              </Pressable>
            ) : archivedCount > 0 && !filter ? (
              <Pressable onPress={() => setShowArchived(true)} style={styles.archivedRow} accessibilityLabel="Open archived chats">
                <Icon name="archive" size={18} color={colors.textDim} />
                <Txt weight="semibold" size={15}>Archived</Txt>
                <View style={{ flex: 1 }} />
                <Txt weight="bold" size={14} color={colors.textDim}>{archivedCount}</Txt>
              </Pressable>
            ) : null}
            {!showArchived && syncRequests.length > 0 ? (
              <Pressable onPress={() => navigation.navigate('Syncs')} style={{ marginHorizontal: 14, marginBottom: 10 }}>
                <Glass radius={22} strong style={styles.syncBanner}>
                  <Gradient colors={['#4BF0B0', '#36D1FF']} style={styles.syncBannerIcon}>
                    <Icon name="sync" size={22} color="#fff" />
                  </Gradient>
                  <View style={{ flex: 1 }}>
                    <Txt weight="bold" size={15}>
                      {syncRequests.length === 1
                        ? `${syncRequests[0].display_name} wants to sync`
                        : `${syncRequests.length} people want to sync`}
                    </Txt>
                    <Txt size={13} color={colors.textDim}>Tap to sync back</Txt>
                  </View>
                  <Icon name="chevron" size={18} color={colors.textDim} />
                </Glass>
              </Pressable>
            ) : null}
            </>
          }
          renderItem={({ item }) => (
            <ChatRow
              chat={item}
              myId={myId}
              online={online.has(item.other_id)}
              onPress={() => openChat(item)}
              onLongPress={() => setChatMenu(item)}
              moment={moments[item.other_id]}
              onOpenMoments={() => navigation.navigate('Moments', { startUserId: item.other_id })}
            />
          )}
          ListFooterComponent={
            !filter && chats.length > 0 && chats.length < 6 ? (
              <InviteCard compact name={profile?.display_name} style={{ marginHorizontal: 14, marginTop: 8 }} />
            ) : null
          }
          contentContainerStyle={{ paddingTop: 4, paddingBottom: insets.bottom + 120, flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.pink} colors={[colors.pink]} progressBackgroundColor={colors.sheet} />}
          ListEmptyComponent={
            filter ? (
              <Txt size={15} color={colors.textDim} style={{ textAlign: 'center', marginTop: 40 }}>
                No chats match “{filter}”.
              </Txt>
            ) : (
              <View style={styles.emptyWrap}>
                {/* No chats yet: inviting friends is the main thing to do. */}
                <InviteCard name={profile?.display_name} />
                <Pressable onPress={() => navigation.navigate('NewChat')} style={{ paddingVertical: 16, alignItems: 'center' }}>
                  <Txt size={15} color={colors.textDim}>
                    Friends already here? <Txt weight="bold" size={15} color={colors.accent}>Find them by username</Txt>
                  </Txt>
                </Pressable>
              </View>
            )
          }
        />
      )}

      <View style={[styles.bottomButtons, { bottom: insets.bottom + 24 }]} pointerEvents="box-none">
        {chats?.length > 0 && (
          <Pressable
            onPress={() => navigation.navigate('NewChat')}
            accessibilityLabel="Start a new chat"
            style={({ pressed }) => [styles.fabWrap, pressed && { transform: [{ scale: 0.95 }] }]}
          >
            <Gradient colors={gradients.primary} horizontal style={styles.fab}>
              <Icon name="plus" size={22} color="#fff" />
              <Txt weight="extrabold" size={16} color="#fff">New chat</Txt>
            </Gradient>
          </Pressable>
        )}
      </View>
      <OptionsSheet
        visible={!!folderMenu}
        title="Add to folder"
        onClose={() => { setFolderMenu(null); setNewFolder(''); }}
        options={[
          ...folders.map((f) => ({
            icon: 'archive',
            label: f.name,
            onPress: () => {
              const next = folders.map((x) => x.id === f.id ? { ...x, chatIds: [...new Set([...x.chatIds, folderMenu.chat_id])] } : x);
              saveFolders(next);
              setFolderMenu(null);
            },
          })),
          {
            icon: 'plus',
            label: newFolder.trim() ? `Create “${newFolder.trim()}”` : 'Type a name below first',
            onPress: () => {
              const name = newFolder.trim();
              if (!name || !folderMenu) return;
              saveFolders([...folders, { id: String(Date.now()), name, chatIds: [folderMenu.chat_id] }]);
              setNewFolder('');
              setFolderMenu(null);
            },
          },
        ]}
      />
      {folderMenu ? (
        <TextInput
          value={newFolder}
          onChangeText={setNewFolder}
          placeholder="New folder name"
          placeholderTextColor={colors.textFaint}
          style={styles.folderInput}
        />
      ) : null}
      <OptionsSheet
        visible={!!chatMenu}
        title={chatMenu ? (chatMenu.is_group ? chatMenu.group_name : chatMenu.other_display_name) : ''}
        options={chatOptions(chatMenu)}
        onClose={() => setChatMenu(null)}
      />
      <QuickMenu
        bottom={insets.bottom + 24}
        count={newMoments + syncRequests.length}
        halo={newMoments > 0}
        items={[
          {
            key: 'moments',
            label: 'Moments',
            sub: newMoments > 0 ? `${newMoments} new from your syncs` : 'Watch & post moments',
            icon: 'moments',
            colors: MOMENT_RING,
            count: newMoments,
            countColor: colors.online,
            onPress: () => navigation.navigate('Moments'),
          },
          {
            key: 'syncs',
            label: 'Syncs',
            sub: syncRequests.length > 0 ? `${syncRequests.length} waiting for you` : 'Your people',
            icon: 'sync',
            colors: gradients.mint,
            count: syncRequests.length,
            onPress: () => navigation.navigate('Syncs'),
          },
          {
            key: 'broadcast',
            label: 'Broadcast',
            sub: 'Send one message to several people',
            icon: 'send',
            colors: gradients.cool,
            onPress: () => navigation.navigate('Broadcast'),
          },
          {
            key: 'invite',
            label: 'Invite friends',
            sub: 'Send your link on WhatsApp',
            icon: 'send',
            colors: ['#25D366', '#128C7E'],
            onPress: () => inviteOnWhatsApp(profile?.display_name).catch(() => {}),
          },
          {
            key: 'aura',
            label: 'Pulse Aura',
            sub: isAura ? 'You’re glowing ✦' : 'Effects, ghost mode & more',
            icon: 'sparkle',
            colors: AURA_COLORS.slice(0, 3),
            onPress: () => navigation.navigate('Aura'),
          },
          {
            key: 'settings',
            label: 'Settings',
            sub: 'Themes, app icon & more',
            icon: 'gear',
            colors: gradients.primary,
            onPress: () => navigation.navigate('Settings'),
          },
        ]}
      />
      <StatusSheet
        visible={statusOpen}
        profile={profile}
        onClose={() => setStatusOpen(false)}
        onChanged={refreshProfile}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 18, paddingBottom: 12, gap: 14 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  searchInput: { flex: 1, color: colors.text, fontFamily: font.medium, fontSize: 15, paddingVertical: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.1)' },
  chipOn: { backgroundColor: '#7B5CFF' },
  offCard: { marginHorizontal: 14, marginBottom: 10, padding: 10 },
  offHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 2 },
  offTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  offToggle: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 2 },
  offGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  offItem: { flexBasis: '30%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)' },
  offBadge: { position: 'absolute', top: -5, right: -6, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  offCompact: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 2, marginHorizontal: 18, marginBottom: 6, paddingVertical: 2 },
  folderInput: { position: 'absolute', left: 18, right: 18, bottom: 24, color: colors.text, backgroundColor: colors.sheet, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 12 },
  rowBody: { flex: 1, gap: 3 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupTag: {
    position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#FF8A3D', alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: colors.gap,
  },
  archivedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginBottom: 10, paddingHorizontal: 16, paddingVertical: 12 },
  freeChip: { backgroundColor: colors.online, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6 },
  statusPill: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 5, paddingRight: 12, paddingVertical: 5,
    borderRadius: 999, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
  statusDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center' },
  emptyWrap: { flex: 1, justifyContent: 'center', padding: 22, marginTop: -40 },
  empty: { alignItems: 'center', gap: 10, padding: 28 },
  emptyIcon: { width: 78, height: 78, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  bottomButtons: { position: 'absolute', right: 18, height: 58, flexDirection: 'row', alignItems: 'center' },
  fabWrap: {
    borderRadius: 30,
    shadowColor: colors.pink, shadowOpacity: 0.55, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10,
  },
  fab: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 22, paddingVertical: 16, borderRadius: 30 },
});
