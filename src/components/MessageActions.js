import React from 'react';
import { Modal, Pressable, View, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import Txt from './Txt';
import Icon from './Icon';
import Sheet from './Sheet';
import { colors, REACTIONS } from '../theme';
import { snippetOf } from '../lib/format';

function Action({ icon, label, color = colors.text, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.glassPressed }]}>
      <Icon name={icon} size={20} color={color} />
      <Txt weight="semibold" size={16} color={color}>{label}</Txt>
    </Pressable>
  );
}

// Long-press menu: react, reply, forward, copy, star, pin, delete.
export default function MessageActions({
  message, mine, myReaction, canReply = true, canEdit = false, canSaveSticker = false,
  onClose, onReact, onReply, onCopy, onDelete, onReport, onEdit, onSaveSticker,
  canForward = false, onForward, starred = false, onStar, canPin = false, pinned = false, onPin, onDeleteForMe,
}) {
  const { height } = useWindowDimensions();
  return (
    <Modal visible={!!message} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose}>
        {message && (
          <Pressable onPress={() => {}}>
          <Sheet card style={{ paddingVertical: 10 }}>
            {canReply && <View style={styles.emojiRow}>
              {REACTIONS.map((e) => (
                <Pressable
                  key={e}
                  onPress={() => onReact(e)}
                  style={({ pressed }) => [styles.emoji, myReaction === e && styles.emojiOn, pressed && { transform: [{ scale: 1.2 }] }]}
                >
                  <Txt size={26} style={{ lineHeight: 34 }}>{e}</Txt>
                </Pressable>
              ))}
            </View>}
            <View style={styles.preview}>
              <Txt size={14} color={colors.textDim} numberOfLines={3}>{snippetOf(message)}</Txt>
            </View>
            <ScrollView style={{ maxHeight: height * 0.55 }} bounces={false}>
            {canReply && <Action icon="reply" label="Reply" onPress={onReply} />}
            {canForward && onForward && <Action icon="forward" label="Forward" onPress={onForward} />}
            {canEdit && <Action icon="edit" label="Edit" onPress={onEdit} />}
            {message.type === 'text' && !message.deleted && <Action icon="copy" label="Copy text" onPress={onCopy} />}
            {canSaveSticker && <Action icon="sticker" label="Save sticker" onPress={onSaveSticker} />}
            {onStar && !message.deleted && message.type !== 'snap' && (
              <Action icon="star" label={starred ? 'Unstar' : 'Star'} onPress={onStar} />
            )}
            {canPin && onPin && <Action icon="pin" label={pinned ? 'Unpin from top' : 'Pin to top of chat'} onPress={onPin} />}
            {onDeleteForMe && <Action icon="trash" label="Delete for me" color={colors.danger} onPress={onDeleteForMe} />}
            {mine && !message.deleted && <Action icon="trash" label="Delete for everyone" color={colors.danger} onPress={onDelete} />}
            {!mine && !message.deleted && <Action icon="flag" label="Report message" color={colors.danger} onPress={onReport} />}
            </ScrollView>
          </Sheet>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.scrim, justifyContent: 'center', padding: 24 },

  emojiRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 6 },
  emoji: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  emojiOn: { backgroundColor: 'rgba(255,255,255,0.18)' },
  preview: { marginHorizontal: 16, marginVertical: 8, padding: 12, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.25)' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 14 },
});
