import React, { useCallback, useState } from 'react';
import { View, FlatList, Pressable, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { useAuth } from '../context/AuthContext';
import { myStarred, starMessage } from '../lib/api';
import { friendlyError } from '../lib/errors';
import { notify, confirm } from '../lib/dialog';
import { dateTimeLabel, snippetOf } from '../lib/format';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass from '../components/Glass';
import Avatar from '../components/Avatar';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import { Skeleton } from '../components/ui';
import { colors } from '../theme';

// Every message you starred, in every chat. Tap one to jump to it; hold to unstar.
export default function StarredScreen({ navigation }) {
  const { session } = useAuth();
  const myId = session.user.id;
  const [rows, setRows] = useState(null);

  const load = useCallback(() => {
    myStarred().then(setRows).catch(() => setRows([]));
  }, []);
  useFocusEffect(load);

  const open = (r) => {
    const params = r.is_group
      ? { chatId: r.chat_id, group: { id: r.chat_id, name: r.group_name, photo_url: r.group_photo }, jumpTo: r.message_id }
      : {
          chatId: r.chat_id,
          other: { id: r.other_id, username: r.other_username, display_name: r.other_display_name, avatar_url: r.other_avatar_url },
          jumpTo: r.message_id,
        };
    navigation.push('Chat', params);
  };

  const unstar = (r) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    confirm('Unstar this message?', snippetOf(r), { confirmText: 'Unstar' }).then(async (ok) => {
      if (!ok) return;
      setRows((list) => list.filter((x) => x.message_id !== r.message_id));
      try {
        await starMessage(r.message_id, false);
      } catch (e) {
        load();
        notify('Couldn’t unstar', friendlyError(e));
      }
    });
  };

  return (
    <Screen>
      <ScreenHeader title="Starred messages" onBack={() => navigation.goBack()} />
      {rows === null ? (
        <View style={{ padding: 16, gap: 10 }}>
          {[0, 1, 2, 3].map((i) => (
            <Glass key={i} radius={22} style={styles.row}>
              <Skeleton width={40} height={40} radius={20} />
              <View style={{ flex: 1, gap: 8 }}>
                <Skeleton width="40%" height={12} />
                <Skeleton width="80%" height={14} />
              </View>
            </Glass>
          ))}
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.message_id}
          contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Txt size={46}>⭐</Txt>
              <Txt weight="bold" size={18} style={{ marginTop: 10 }}>No starred messages</Txt>
              <Txt size={14} color={colors.textDim} style={{ textAlign: 'center', marginTop: 6 }}>
                Hold any message and tap Star to keep it here, so you can find it again easily.
              </Txt>
            </View>
          }
          renderItem={({ item: r }) => {
            const chatName = r.is_group ? r.group_name : r.other_display_name;
            const from = r.sender_id === myId ? 'You' : r.sender_name ?? 'Someone';
            return (
              <Pressable onPress={() => open(r)} onLongPress={() => unstar(r)} delayLongPress={320}>
                {({ pressed }) => (
                  <Glass radius={22} style={[styles.row, pressed && { backgroundColor: colors.glassPressed }]}>
                    <Avatar name={chatName ?? ''} uri={r.is_group ? r.group_photo : r.other_avatar_url} size={40} />
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={styles.top}>
                        <Txt weight="bold" size={13} color={colors.accent} numberOfLines={1} style={{ flexShrink: 1 }}>
                          {from}{r.is_group || r.sender_id === myId ? ` · ${chatName}` : ''}
                        </Txt>
                        <Txt size={12} color={colors.textDim}>{dateTimeLabel(r.created_at)}</Txt>
                      </View>
                      <Txt size={15} numberOfLines={3}>{snippetOf(r)}</Txt>
                    </View>
                    <Icon name="star" size={16} color="#FFC24B" />
                  </Glass>
                )}
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
});
