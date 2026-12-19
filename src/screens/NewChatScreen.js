import React, { useEffect, useState } from 'react';
import { View, FlatList, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { usePresence } from '../context/PresenceContext';
import { searchUsers, openDirectChat } from '../lib/api';
import { friendlyError } from '../lib/errors';
import { notify, confirm } from '../lib/dialog';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass, { Gradient } from '../components/Glass';
import Avatar from '../components/Avatar';
import NameBadge from '../components/NameBadge';
import Txt from '../components/Txt';
import { Field, Skeleton } from '../components/ui';
import { colors, gradients } from '../theme';
import Icon from '../components/Icon';
import SyncButton from '../components/SyncButton';
import { useSyncs } from '../hooks/useSyncs';

export default function NewChatScreen({ navigation }) {
  const { session } = useAuth();
  const { online } = usePresence();
  const myId = session.user.id;
  const [term, setTerm] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState(null);
  const { byId, synced, incoming, reload } = useSyncs(myId);

  useEffect(() => {
    if (term.trim().replace(/^@/, '').length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const rows = await searchUsers(term, myId);
        if (alive) setResults(rows);
      } catch {
        if (alive) setResults([]);
      } finally {
        if (alive) setLoading(false);
      }
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [term, myId]);

  const start = async (user) => {
    setOpening(user.id);
    try {
      const chatId = await openDirectChat(user.id);
      navigation.replace('Chat', { chatId, other: user });
    } catch (e) {
      notify('Couldn’t open the chat', friendlyError(e));
      setOpening(null);
    }
  };

  const typed = term.trim().replace(/^@/, '').length >= 2;
  // Before you search: the people you're synced with, ready to message.
  const shown = typed
    ? results
    : synced.map((s) => ({ id: s.user_id, username: s.username, display_name: s.display_name, avatar_url: s.avatar_url, badge: s.badge }));

  return (
    <Screen>
      <ScreenHeader title="New chat" onBack={() => navigation.goBack()} />
      <View style={{ padding: 16, paddingBottom: 8 }}>
        <Field placeholder="Search by name or @username" value={term} onChangeText={setTerm} returnKeyType="search" />
        <Pressable onPress={() => navigation.navigate('NewGroup')} style={({ pressed }) => [{ marginTop: 12 }, pressed && { transform: [{ scale: 0.985 }] }]}>
          <Glass radius={20} style={styles.row}>
            <Gradient colors={['#FFD873', '#FF8A3D']} style={styles.groupIcon}>
              <Icon name="group" size={24} color="#fff" />
            </Gradient>
            <View style={{ flex: 1 }}>
              <Txt weight="bold" size={16}>New group</Txt>
              <Txt size={13} color={colors.textDim}>You’ll be the President 👑</Txt>
            </View>
            <Icon name="chevron" size={18} color={colors.textDim} />
          </Glass>
        </Pressable>
        {incoming.length > 0 && (
          <Pressable onPress={() => navigation.navigate('Syncs')} style={{ marginTop: 10 }}>
            <Glass radius={20} strong style={styles.row}>
              <Gradient colors={['#4BF0B0', '#36D1FF']} style={styles.groupIcon}>
                <Icon name="sync" size={24} color="#fff" />
              </Gradient>
              <View style={{ flex: 1 }}>
                <Txt weight="bold" size={16}>{incoming.length} sync request{incoming.length === 1 ? '' : 's'}</Txt>
                <Txt size={13} color={colors.textDim}>Tap to see who wants to sync</Txt>
              </View>
              <Icon name="chevron" size={18} color={colors.textDim} />
            </Glass>
          </Pressable>
        )}
        {!typed && synced.length > 0 && (
          <Txt weight="bold" size={14} color={colors.textDim} style={{ marginTop: 14 }}>Your syncs</Txt>
        )}
      </View>

      {loading && results.length === 0 ? (
        <View style={{ paddingHorizontal: 16, gap: 10, paddingTop: 8 }}>
          {[0, 1, 2].map((i) => (
            <Glass key={i} radius={22} style={styles.row}>
              <Skeleton width={48} height={48} radius={24} />
              <View style={{ gap: 8, flex: 1 }}>
                <Skeleton width="50%" height={14} />
                <Skeleton width="30%" height={12} />
              </View>
            </Glass>
          ))}
        </View>
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(u) => u.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, gap: 10 }}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => (byId[item.id] === 'synced' || !typed) && start(item)}
              style={({ pressed }) => pressed && { transform: [{ scale: 0.985 }] }}
            >
              <Glass radius={22} style={styles.row}>
                <Avatar name={item.display_name} uri={item.avatar_url} userId={item.id} size={48} online={online.has(item.id)} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Txt weight="bold" size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{item.display_name}</Txt>
                    <NameBadge badge={item.badge} userId={item.id} size={14} />
                  </View>
                  <Txt size={14} color={colors.textDim}>@{item.username}</Txt>
                </View>
                {opening === item.id ? (
                  <ActivityIndicator color={colors.pink} />
                ) : (
                  <SyncButton
                    user={item}
                    status={typed ? byId[item.id] ?? 'none' : 'synced'}
                    onChanged={reload}
                    onMessage={() => start(item)}
                  />
                )}
              </Glass>
            </Pressable>
          )}
          ListEmptyComponent={
            <Txt size={15} color={colors.textDim} style={styles.hint}>
              {typed
                ? 'Nobody matches that. Check the spelling, or ask your friend for their exact username.'
                : 'Search for someone by name or @username, then tap Sync. Once they sync back, you can message each other.'}
            </Txt>
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 12 },
  pill: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
  groupIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  hint: { textAlign: 'center', marginTop: 28, paddingHorizontal: 24 },
});
