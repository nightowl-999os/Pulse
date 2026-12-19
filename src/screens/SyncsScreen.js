import React, { useState } from 'react';
import { View, SectionList, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useSyncs } from '../hooks/useSyncs';
import { openDirectChat, removeSync, blockUser } from '../lib/api';
import { confirm, notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass, { Gradient } from '../components/Glass';
import Avatar from '../components/Avatar';
import NameBadge from '../components/NameBadge';
import SyncButton from '../components/SyncButton';
import InviteCard from '../components/InviteCard';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import { colors, gradients } from '../theme';

export default function SyncsScreen({ navigation }) {
  const { session, profile } = useAuth();
  const myId = session.user.id;
  const insets = useSafeAreaInsets();
  const { synced, incoming, outgoing, reload, loading } = useSyncs(myId);
  const [opening, setOpening] = useState(null);

  const message = async (s) => {
    setOpening(s.user_id);
    try {
      const chatId = await openDirectChat(s.user_id);
      navigation.navigate('Chat', {
        chatId,
        other: { id: s.user_id, username: s.username, display_name: s.display_name, avatar_url: s.avatar_url, badge: s.badge },
      });
    } catch (e) {
      notify('Couldn’t open the chat', friendlyError(e));
    } finally {
      setOpening(null);
    }
  };

  const notNow = async (s) => {
    try {
      await removeSync(s.user_id);
      reload();
    } catch (e) {
      notify('Something went wrong', friendlyError(e));
    }
  };

  const block = async (s) => {
    const ok = await confirm(
      `Block ${s.display_name}?`,
      'They won’t be able to sync with you or message you. You can unblock them later from Profile → Blocked people.',
      { confirmText: 'Block', destructive: true }
    );
    if (!ok) return;
    try {
      await blockUser(myId, s.user_id);
      reload();
    } catch (e) {
      notify('Something went wrong', friendlyError(e));
    }
  };

  const unsync = async (s) => {
    const ok = await confirm(
      `Unsync with ${s.display_name}?`,
      'You won’t be able to message or call each other, or see each other’s moments, until one of you syncs again. Your chat history stays.',
      { confirmText: 'Unsync', destructive: true }
    );
    if (!ok) return;
    try {
      await removeSync(s.user_id);
      reload();
    } catch (e) {
      notify('Something went wrong', friendlyError(e));
    }
  };

  const sections = [
    { key: 'incoming', title: `Requests${incoming.length ? ` · ${incoming.length}` : ''}`, data: incoming },
    { key: 'outgoing', title: 'Waiting for them', data: outgoing },
    { key: 'synced', title: `Synced${synced.length ? ` · ${synced.length}` : ''}`, data: synced },
  ].filter((s) => s.data.length || s.key === 'synced');

  const user = (s) => ({ id: s.user_id, display_name: s.display_name });

  const renderItem = ({ item, section }) => (
    <Glass radius={22} style={styles.row}>
      <Avatar name={item.display_name} uri={item.avatar_url} userId={item.user_id} size={48} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Txt weight="bold" size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{item.display_name}</Txt>
          <NameBadge badge={item.badge} userId={item.user_id} size={14} />
        </View>
        <Txt size={13} color={colors.textDim}>@{item.username}</Txt>
      </View>
      {section.key === 'incoming' ? (
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <SyncButton user={user(item)} status="incoming" onChanged={reload} />
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <Pressable onPress={() => notNow(item)} hitSlop={6}>
              <Txt weight="semibold" size={13} color={colors.textDim}>Not now</Txt>
            </Pressable>
            <Pressable onPress={() => block(item)} hitSlop={6}>
              <Txt weight="semibold" size={13} color={colors.danger}>Block</Txt>
            </Pressable>
          </View>
        </View>
      ) : section.key === 'outgoing' ? (
        <SyncButton user={user(item)} status="outgoing" onChanged={reload} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {opening === item.user_id ? (
            <ActivityIndicator color={colors.pink} />
          ) : (
            <SyncButton user={user(item)} status="synced" onMessage={() => message(item)} />
          )}
          <Pressable onPress={() => unsync(item)} style={styles.unsync} hitSlop={6} accessibilityLabel={`Unsync with ${item.display_name}`}>
            <Icon name="close" size={16} color={colors.textDim} />
          </Pressable>
        </View>
      )}
    </Glass>
  );

  return (
    <Screen>
      <ScreenHeader title="Syncs" onBack={() => navigation.goBack()} />
      {loading ? (
        <ActivityIndicator color={colors.pink} style={{ marginTop: 40 }} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(s) => s.user_id}
          renderItem={renderItem}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 10 }}
          renderSectionHeader={({ section }) => (
            <Txt weight="bold" size={14} color={colors.textDim} style={{ marginTop: 10, marginBottom: 2 }}>{section.title}</Txt>
          )}
          ListHeaderComponent={
            <View style={{ gap: 12 }}>
              <Glass radius={20} highlight={false} style={styles.note}>
                <Icon name="sync" size={22} color={colors.accent} />
                <Txt size={13} color={colors.textDim} style={{ flex: 1, lineHeight: 19 }}>
                  On Pulse, you can only message, call and see the moments of people you’re synced with. Send a sync, and once they sync back, you’re connected.
                </Txt>
              </Glass>
              <InviteCard compact name={profile?.display_name} />
              <Pressable onPress={() => navigation.navigate('NewChat')} style={({ pressed }) => pressed && { transform: [{ scale: 0.985 }] }}>
                <Gradient colors={gradients.primary} horizontal style={styles.find}>
                  <Icon name="search" size={18} color="#fff" />
                  <Txt weight="bold" size={15} color="#fff">Find people to sync with</Txt>
                </Gradient>
              </Pressable>
            </View>
          }
          renderSectionFooter={({ section }) =>
            section.key === 'synced' && !section.data.length ? (
              <Txt size={14} color={colors.textDim} style={{ textAlign: 'center', marginTop: 8 }}>
                You’re not synced with anyone yet.
              </Txt>
            ) : null
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  find: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 999 },
  unsync: {
    width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder,
  },
});
