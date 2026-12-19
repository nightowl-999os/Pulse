import React, { useEffect, useMemo, useState } from 'react';
import { Modal, View, Pressable, FlatList, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Txt from './Txt';
import Icon from './Icon';
import Avatar from './Avatar';
import Sheet, { Grabber } from './Sheet';
import { Gradient } from './Glass';
import { Field, PrimaryButton } from './ui';
import { fetchChats } from '../lib/api';
import { snippetOf } from '../lib/format';
import { colors, gradients } from '../theme';

const MAX = 5;

// Pick up to 5 chats to forward a message to.
export default function ForwardSheet({ message, currentChatId, onClose, onSend }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [chats, setChats] = useState(null);
  const [term, setTerm] = useState('');
  const [picked, setPicked] = useState([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!message) return;
    setPicked([]);
    setTerm('');
    setSending(false);
    fetchChats().then(setChats).catch(() => setChats([]));
  }, [message?.id]);

  const list = useMemo(() => {
    const t = term.trim().toLowerCase();
    // The chat you're in goes to the bottom of the list.
    const all = [...(chats ?? [])].sort((a, b) => (a.chat_id === currentChatId) - (b.chat_id === currentChatId));
    if (!t) return all;
    return all.filter((c) =>
      c.is_group
        ? (c.group_name ?? '').toLowerCase().includes(t)
        : (c.other_display_name ?? '').toLowerCase().includes(t) || (c.other_username ?? '').includes(t)
    );
  }, [chats, term, currentChatId]);

  const has = (c) => picked.some((p) => p.chat_id === c.chat_id);
  const toggle = (c) => {
    if (has(c)) setPicked((p) => p.filter((x) => x.chat_id !== c.chat_id));
    else if (picked.length < MAX) setPicked((p) => [...p, c]);
  };

  const send = async () => {
    if (!picked.length || sending) return;
    setSending(true);
    try {
      await onSend(picked);
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={!!message} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <Sheet style={{ height: height * 0.82, paddingTop: 10, paddingHorizontal: 16, paddingBottom: insets.bottom + 12 }}>
        <Grabber />
        <Txt weight="extrabold" size={22} style={{ marginTop: 6 }}>Forward to…</Txt>
        {message ? (
          <Txt size={13} color={colors.textDim} numberOfLines={1} style={{ marginTop: 2 }}>
            {snippetOf(message)}
          </Txt>
        ) : null}
        <Field placeholder="Search chats" value={term} onChangeText={setTerm} style={{ marginTop: 12 }} />
        <FlatList
          data={list}
          keyExtractor={(c) => c.chat_id}
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1, marginTop: 10 }}
          ListEmptyComponent={
            <Txt size={14} color={colors.textDim} style={{ textAlign: 'center', marginTop: 30 }}>
              {chats === null ? 'Loading your chats…' : 'No chats found'}
            </Txt>
          }
          renderItem={({ item: c }) => {
            const on = has(c);
            const name = c.is_group ? c.group_name : c.other_display_name;
            return (
              <Pressable
                onPress={() => toggle(c)}
                style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.glassPressed }]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={name}
              >
                <Avatar name={name ?? ''} uri={c.is_group ? c.group_photo : c.other_avatar_url} size={44} />
                <View style={{ flex: 1 }}>
                  <Txt weight="semibold" size={16} numberOfLines={1}>{name}</Txt>
                  <Txt size={13} color={colors.textDim} numberOfLines={1}>
                    {c.is_group ? `${c.member_count ?? ''} members` : `@${c.other_username}`}
                  </Txt>
                </View>
                {on ? (
                  <Gradient colors={gradients.primary} style={styles.tick}>
                    <Icon name="check" size={15} color="#fff" />
                  </Gradient>
                ) : (
                  <View style={[styles.tick, styles.tickOff]} />
                )}
              </Pressable>
            );
          }}
        />
        <Txt size={12} color={colors.textDim} style={{ textAlign: 'center', marginVertical: 8 }}>
          {picked.length ? `${picked.length} of ${MAX} chosen` : `Choose up to ${MAX} chats`}
        </Txt>
        <PrimaryButton
          title={picked.length ? `Forward to ${picked.length === 1 ? (picked[0].is_group ? picked[0].group_name : picked[0].other_display_name) : `${picked.length} chats`}` : 'Forward'}
          onPress={send}
          loading={sending}
          disabled={!picked.length}
        />
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.scrim },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, paddingVertical: 9, borderRadius: 16 },
  tick: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  tickOff: { borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)' },
});
