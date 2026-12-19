import React, { useEffect, useState } from 'react';
import { Modal, View, Pressable, FlatList, ActivityIndicator, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Txt from './Txt';
import Sheet, { Grabber } from './Sheet';
import { Field } from './ui';
import { searchChat } from '../lib/api';
import { dateTimeLabel, snippetOf } from '../lib/format';
import { colors } from '../theme';

// Search the messages of the chat you're in. Tapping a result jumps to it.
export default function ChatSearchSheet({ visible, chatId, hidden, nameOf, onClose, onPick }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [term, setTerm] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) {
      setTerm('');
      setResults([]);
    }
  }, [visible]);

  useEffect(() => {
    if (term.trim().length < 2) {
      setResults([]);
      return;
    }
    let alive = true;
    setBusy(true);
    const t = setTimeout(() => {
      searchChat(chatId, term)
        .then((rows) => alive && setResults(rows.filter((m) => !hidden?.(m))))
        .catch(() => alive && setResults([]))
        .finally(() => alive && setBusy(false));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [term, chatId]);

  // Show the words you searched for in bold.
  const highlight = (body) => {
    const t = term.trim().toLowerCase();
    const i = body.toLowerCase().indexOf(t);
    if (i < 0 || !t) return body;
    const start = Math.max(0, i - 30);
    return (
      <>
        {start > 0 ? '…' : ''}
        {body.slice(start, i)}
        <Txt weight="extrabold" size={15} color={colors.accent}>{body.slice(i, i + t.length)}</Txt>
        {body.slice(i + t.length)}
      </>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <Sheet style={{ height: height * 0.8, paddingTop: 10, paddingHorizontal: 16, paddingBottom: insets.bottom + 12 }}>
        <Grabber />
        <Txt weight="extrabold" size={22} style={{ marginTop: 6, marginBottom: 10 }}>Search this chat</Txt>
        <Field placeholder="Type a word…" value={term} onChangeText={setTerm} autoFocus returnKeyType="search" />
        <FlatList
          data={results}
          keyExtractor={(m) => m.id}
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1, marginTop: 10 }}
          ListEmptyComponent={
            busy ? (
              <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} />
            ) : (
              <Txt size={14} color={colors.textDim} style={{ textAlign: 'center', marginTop: 30 }}>
                {term.trim().length < 2 ? 'Type at least 2 letters' : 'Nothing found'}
              </Txt>
            )
          }
          renderItem={({ item: m }) => (
            <Pressable onPress={() => onPick(m)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.glassPressed }]}>
              <View style={styles.top}>
                <Txt weight="bold" size={13} color={colors.accent} numberOfLines={1} style={{ flex: 1 }}>{nameOf(m.sender_id)}</Txt>
                <Txt size={12} color={colors.textDim}>{dateTimeLabel(m.created_at)}</Txt>
              </View>
              <Txt size={15} numberOfLines={2}>{m.body ? highlight(m.body) : snippetOf(m)}</Txt>
            </Pressable>
          )}
        />
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.scrim },
  row: { paddingHorizontal: 10, paddingVertical: 11, borderRadius: 14, gap: 3 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
