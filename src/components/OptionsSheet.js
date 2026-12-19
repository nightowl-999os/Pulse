import React from 'react';
import { Modal, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Txt from './Txt';
import Icon from './Icon';
import Sheet, { Grabber } from './Sheet';
import { colors } from '../theme';

// Bottom sheet with a short list of actions.
export default function OptionsSheet({ visible, title, options = [], onClose }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingHorizontal: 10, paddingBottom: insets.bottom + 12 }}>
        <Grabber />
        {title ? <Txt weight="bold" size={13} color={colors.textDim} style={styles.title}>{title}</Txt> : null}
        {options.map((o) => (
          <Pressable
            key={o.label}
            onPress={o.onPress}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.glassPressed }]}
          >
            <Icon name={o.icon} size={21} color={o.color ?? colors.text} />
            <Txt weight="semibold" size={16} color={o.color ?? colors.text}>{o.label}</Txt>
          </Pressable>
        ))}
        <Pressable onPress={onClose} style={({ pressed }) => [styles.cancel, pressed && { opacity: 0.7 }]}>
          <Txt weight="bold" size={16} color={colors.textDim}>Cancel</Txt>
        </Pressable>
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.scrim },
  title: { paddingHorizontal: 14, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 15, borderRadius: 16 },
  cancel: { alignItems: 'center', paddingVertical: 14, marginTop: 4 },
});
