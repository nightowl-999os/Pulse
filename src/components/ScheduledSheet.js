import React from 'react';
import { Modal, View, Pressable, FlatList } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Sheet, { Grabber } from './Sheet';
import Txt from './Txt';
import Icon from './Icon';
import { effectOf } from '../lib/aura';
import { dateTimeLabel } from '../lib/format';
import { colors } from '../theme';

// Your messages waiting to be sent in this chat.
export default function ScheduledSheet({ visible, items, onClose, onCancel }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingHorizontal: 18, paddingBottom: insets.bottom + 16, maxHeight: '70%' }}>
        <Grabber />
        <Txt weight="extrabold" size={20}>Scheduled messages</Txt>
        <Txt size={13} color={colors.textDim} style={{ marginBottom: 10 }}>
          Pulse sends these at the time shown (within a minute), even if your phone is off.
        </Txt>
        <FlatList
          data={items}
          keyExtractor={(s) => s.id}
          renderItem={({ item }) => {
            const fx = effectOf(item.effect);
            return (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.07)' }}>
                <Icon name="clock" size={20} color={colors.accent} />
                <View style={{ flex: 1 }}>
                  <Txt size={15} numberOfLines={2}>{item.body}</Txt>
                  <Txt size={12} color={colors.textDim}>
                    {dateTimeLabel(item.send_at)}{fx ? ` · ${fx.emoji} ${fx.label}` : ''}
                  </Txt>
                </View>
                <Pressable onPress={() => onCancel(item)} hitSlop={8} accessibilityLabel="Cancel this scheduled message"
                  style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.glassStrong }}>
                  <Txt weight="bold" size={13} color={colors.danger}>Cancel</Txt>
                </Pressable>
              </View>
            );
          }}
          ListEmptyComponent={
            <Txt size={14} color={colors.textDim} style={{ textAlign: 'center', marginVertical: 20 }}>Nothing scheduled.</Txt>
          }
        />
      </Sheet>
    </Modal>
  );
}
