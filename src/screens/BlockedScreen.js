import React, { useCallback, useState } from 'react';
import { View, FlatList, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { myBlockedUsers, unblockUser } from '../lib/api';
import { friendlyError } from '../lib/errors';
import { notify, confirm } from '../lib/dialog';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass from '../components/Glass';
import Avatar from '../components/Avatar';
import Txt from '../components/Txt';
import { Skeleton } from '../components/ui';
import { colors } from '../theme';

export default function BlockedScreen({ navigation }) {
  const { session } = useAuth();
  const myId = session.user.id;
  const [people, setPeople] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(() => {
    myBlockedUsers().then(setPeople).catch(() => setPeople([]));
  }, []);
  useFocusEffect(load);

  const unblock = async (p) => {
    setBusy(p.id);
    try {
      await unblockUser(myId, p.id);
      setPeople((list) => list.filter((x) => x.id !== p.id));
    } catch (e) {
      notify('Couldn’t unblock', friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <ScreenHeader title="Blocked people" onBack={() => navigation.goBack()} />
      {people === null ? (
        <View style={{ padding: 16, gap: 10 }}>
          {[0, 1, 2].map((i) => (
            <Glass key={i} radius={22} style={styles.row}>
              <Skeleton width={48} height={48} radius={24} />
              <Skeleton width="45%" height={14} />
            </Glass>
          ))}
        </View>
      ) : (
        <FlatList
          data={people}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
          renderItem={({ item }) => (
            <Glass radius={22} style={styles.row}>
              <Avatar name={item.display_name} uri={item.avatar_url} size={48} />
              <View style={{ flex: 1 }}>
                <Txt weight="bold" size={16}>{item.display_name}</Txt>
                <Txt size={14} color={colors.textDim}>@{item.username}</Txt>
              </View>
              {busy === item.id ? (
                <ActivityIndicator color={colors.pink} />
              ) : (
                <Pressable onPress={() => unblock(item)} style={({ pressed }) => [styles.pill, pressed && { backgroundColor: colors.glassPressed }]} hitSlop={6}>
                  <Txt weight="bold" size={14} color={colors.accent}>Unblock</Txt>
                </Pressable>
              )}
            </Glass>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Txt weight="bold" size={18}>No one is blocked</Txt>
              <Txt size={15} color={colors.textDim} style={{ textAlign: 'center' }}>
                To block someone, open your chat with them and tap the three dots at the top.
              </Txt>
            </View>
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 12 },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
});
