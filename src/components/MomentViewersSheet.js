import React, { useEffect, useState } from 'react';
import { Modal, Pressable, View, FlatList, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Txt from './Txt';
import Avatar from './Avatar';
import NameBadge from './NameBadge';
import Sheet, { Grabber } from './Sheet';
import { momentViewers } from '../lib/api';
import { listTime } from '../lib/format';
import { colors } from '../theme';

// Who has seen one of your moments.
export default function MomentViewersSheet({ momentId, onClose }) {
  const insets = useSafeAreaInsets();
  const [people, setPeople] = useState(null);

  useEffect(() => {
    if (!momentId) return setPeople(null);
    momentViewers(momentId).then(setPeople).catch(() => setPeople([]));
  }, [momentId]);

  return (
    <Modal visible={!!momentId} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingHorizontal: 18, paddingBottom: insets.bottom + 16, maxHeight: '70%' }}>
        <Grabber />
        <Txt weight="extrabold" size={20} style={{ marginBottom: 8 }}>
          {people ? `Seen by ${people.length}` : 'Seen by'}
        </Txt>
        {people === null ? (
          <ActivityIndicator color={colors.pink} style={{ margin: 24 }} />
        ) : (
          <FlatList
            data={people}
            keyExtractor={(p) => p.id}
            renderItem={({ item }) => (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                <Avatar name={item.display_name} uri={item.avatar_url} userId={item.id} size={42} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Txt weight="bold" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{item.display_name}</Txt>
                    <NameBadge badge={item.badge} userId={item.id} size={13} />
                  </View>
                  <Txt size={13} color={colors.textDim}>
                    @{item.username}
                    {item.watch_count > 1 ? <Txt weight="bold" size={13} color="#E9E2FF">{`  ·  watched ${item.watch_count}×`}</Txt> : null}
                  </Txt>
                </View>
                <Txt size={12} color={colors.textDim}>{listTime(item.viewed_at)}</Txt>
              </View>
            )}
            ListFooterComponent={
              people.length && people.every((p) => p.watch_count == null) ? (
                <Txt size={12} color={colors.textFaint} style={{ textAlign: 'center', marginTop: 10 }}>
                  ✦ See who watched more than once with Pulse Aura.
                </Txt>
              ) : null
            }
            ListEmptyComponent={
              <Txt size={14} color={colors.textDim} style={{ textAlign: 'center', marginVertical: 20 }}>
                Nobody has seen this one yet.
              </Txt>
            }
          />
        )}
      </Sheet>
    </Modal>
  );
}
