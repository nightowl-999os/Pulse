import React, { useState } from 'react';
import { View, FlatList, Pressable, TextInput, StyleSheet } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { openDirectChat, sendMessage } from '../lib/api';
import { makeId } from '../lib/format';
import { notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import { useSyncs } from '../hooks/useSyncs';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Avatar from '../components/Avatar';
import Txt from '../components/Txt';
import { Gradient } from '../components/Glass';
import { colors, font, gradients } from '../theme';

// Send one message to several synced people. This is a broadcast list, not a group chat.
export default function BroadcastScreen({ navigation }) {
  const { session } = useAuth();
  const myId = session.user.id;
  const { synced, loading } = useSyncs(myId);
  const [picked, setPicked] = useState({});
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const toggle = (id) => setPicked((p) => ({ ...p, [id]: !p[id] }));
  const ids = Object.keys(picked).filter((id) => picked[id]);

  const send = async () => {
    const body = text.trim();
    if (!body || !ids.length || busy) return;
    setBusy(true);
    let failed = 0;
    for (const id of ids) {
      try {
        const chatId = await openDirectChat(id);
        await sendMessage({ chat_id: chatId, sender_id: myId, client_id: makeId(), type: 'text', body });
      } catch {
        failed += 1;
      }
    }
    setBusy(false);
    if (failed === ids.length) return notify('Couldn’t send', friendlyError(new Error('Try again.')));
    notify(failed ? 'Sent to some people' : 'Sent', failed ? `${failed} didn’t get it.` : `Sent to ${ids.length}.`);
    setText('');
    navigation.goBack();
  };

  return (
    <Screen>
      <ScreenHeader title="Broadcast" onBack={() => navigation.goBack()} />
      <Txt size={13} color={colors.textDim} style={{ paddingHorizontal: 18, paddingBottom: 8 }}>
        Each person gets a private message. They don’t see who else got it.
      </Txt>
      <FlatList
        data={synced}
        keyExtractor={(p) => p.user_id}
        ListEmptyComponent={<Txt size={15} color={colors.textDim} style={{ textAlign: 'center', marginTop: 30 }}>{loading ? 'Loading…' : 'Sync with people first.'}</Txt>}
        renderItem={({ item }) => {
          const on = !!picked[item.user_id];
          return (
            <Pressable onPress={() => toggle(item.user_id)} style={styles.row}>
              <Avatar name={item.display_name} uri={item.avatar_url} userId={item.user_id} size={44} />
              <Txt weight="semibold" size={16} style={{ flex: 1 }}>{item.display_name}</Txt>
              <View style={[styles.box, on && styles.boxOn]} />
            </Pressable>
          );
        }}
      />
      <View style={styles.bar}>
        <TextInput value={text} onChangeText={setText} placeholder="Message" placeholderTextColor={colors.textFaint} style={styles.input} />
        <Pressable onPress={send} disabled={busy}>
          <Gradient colors={gradients.primary} style={styles.send}>
            <Txt weight="bold" color="#fff">{busy ? '…' : 'Send'}</Txt>
          </Gradient>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 10 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.glassBorder },
  boxOn: { backgroundColor: '#9C8CFF', borderColor: '#9C8CFF' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  input: { flex: 1, color: colors.text, fontFamily: font.medium, fontSize: 16, backgroundColor: colors.glass, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  send: { height: 46, paddingHorizontal: 16, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
