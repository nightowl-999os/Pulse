import React, { useCallback, useState } from 'react';
import { View, ScrollView, Pressable, Modal, KeyboardAvoidingView, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { useAuth } from '../context/AuthContext';
import * as api from '../lib/api';
import { confirm, notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass, { Gradient } from '../components/Glass';
import Sheet, { Grabber } from '../components/Sheet';
import Avatar from '../components/Avatar';
import NameBadge from '../components/NameBadge';
import PresidentBadge from '../components/PresidentBadge';
import PeoplePicker from '../components/PeoplePicker';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import { Field, PrimaryButton, TextButton } from '../components/ui';
import { colors, gradients } from '../theme';

function Bar({ value, max }) {
  const pct = Math.max(0.04, Math.min(1, max ? value / max : 0));
  return (
    <View style={styles.track}>
      <Gradient colors={['#FFD873', '#FF8A3D']} horizontal style={{ width: `${pct * 100}%`, height: '100%', borderRadius: 999 }} />
    </View>
  );
}

export default function GroupInfoScreen({ route, navigation }) {
  const { chatId } = route.params;
  const { session } = useAuth();
  const myId = session.user.id;
  const insets = useSafeAreaInsets();

  const [meta, setMeta] = useState(null);
  const [members, setMembers] = useState(null);
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [toAdd, setToAdd] = useState([]);

  const load = useCallback(async () => {
    try {
      const [m, list] = await Promise.all([api.groupMeta(chatId), api.groupMembers(chatId)]);
      setMeta(m);
      setMembers(list);
    } catch (e) {
      notify('Couldn’t load the group', friendlyError(e));
    }
  }, [chatId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const amPresident = meta?.president_id === myId;
  const president = members?.find((m) => m.is_president);
  const me = members?.find((m) => m.is_me);
  const eligible = members ? members.filter((m) => !m.is_president).length : 0;
  const votes = members ? members.filter((m) => m.voted).length : 0;
  const needed = Math.floor(eligible / 2) + 1;

  const run = async (fn, after) => {
    setBusy(true);
    try {
      const result = await fn();
      await load();
      after?.(result);
    } catch (e) {
      notify('Something went wrong', friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const vote = async () => {
    const ok = await confirm(
      `Nullify ${president?.display_name}?`,
      `If more than half of the members vote (${needed} of ${eligible}), they stop being President and the most active member takes over.`,
      { confirmText: 'Vote to nullify', destructive: true }
    );
    if (!ok) return;
    run(() => api.voteNullify(chatId), (r) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      if (r?.nullified) notify('The President has been nullified', 'The most active member is now the President 👑');
    });
  };

  const changePhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (res.canceled || !res.assets?.length) return;
    run(() => api.changeGroupPhoto(myId, chatId, res.assets[0].uri, res.assets[0].mimeType ?? 'image/jpeg'));
  };

  const remove = async (m) => {
    const ok = await confirm(`Remove ${m.display_name}?`, 'They’ll leave the group and stop getting its messages.', { confirmText: 'Remove', destructive: true });
    if (ok) run(() => api.removeGroupMember(chatId, m.id));
  };

  const leave = async () => {
    const ok = await confirm(
      'Leave this group?',
      amPresident ? 'You’re the President. The most active member will take over when you leave.' : 'You’ll stop getting its messages.',
      { confirmText: 'Leave', destructive: true }
    );
    if (!ok) return;
    setBusy(true);
    try {
      await api.leaveGroup(chatId);
      navigation.navigate('Chats');
    } catch (e) {
      setBusy(false);
      notify('Couldn’t leave', friendlyError(e));
    }
  };

  if (!meta || !members) {
    return (
      <Screen>
        <ScreenHeader title="Group info" onBack={() => navigation.goBack()} />
        <ActivityIndicator color={colors.pink} style={{ marginTop: 40 }} />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Group info" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 14 }}>
        {/* Group photo and name */}
        <View style={styles.hero}>
          <Pressable onPress={amPresident ? changePhoto : undefined} disabled={!amPresident || busy}>
            <Avatar name={meta.name} uri={meta.photo_url} size={104} ring />
            {amPresident && (
              <Gradient colors={gradients.primary} style={styles.editBadge}>
                <Icon name="camera" size={14} color="#fff" />
              </Gradient>
            )}
          </Pressable>
          <Pressable
            disabled={!amPresident}
            onPress={() => { setNewName(meta.name); setRenaming(true); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}
          >
            <Txt weight="extrabold" size={24} style={{ textAlign: 'center' }}>{meta.name}</Txt>
            {amPresident && <Icon name="text" size={16} color={colors.textDim} />}
          </Pressable>
          <Txt size={14} color={colors.textDim}>{members.length} members</Txt>
        </View>

        {/* The President, and the vote to nullify them */}
        <Glass radius={24} style={{ padding: 16, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="crown" size={20} color="#FFC24B" />
            <Txt weight="extrabold" size={17}>
              {president ? (amPresident ? 'You’re the President' : `${president.display_name} is the President`) : 'No President right now'}
            </Txt>
          </View>
          {president && eligible > 0 && (
            <>
              <Txt size={13} color={colors.textDim}>
                {votes
                  ? `${votes} of ${needed} votes needed to nullify ${amPresident ? 'you' : 'them'}.`
                  : `Members can vote to nullify the President. It takes ${needed} of ${eligible} votes.`}
              </Txt>
              <Bar value={votes} max={needed} />
              {!amPresident && me && (
                me.voted ? (
                  <TextButton title="Withdraw my vote" color={colors.textDim} onPress={() => run(() => api.withdrawVote(chatId))} />
                ) : (
                  <PrimaryButton title="Vote to nullify the President" gradient={['#FFB547', '#FF5C7A']} onPress={vote} loading={busy} />
                )
              )}
            </>
          )}
          <Txt size={12} color={colors.textFaint}>
            When the President is nullified, the most active member (most messages in the last 30 days) becomes the new President.
          </Txt>
        </Glass>

        {/* Members */}
        <View style={styles.sectionRow}>
          <Txt weight="bold" size={15}>Members</Txt>
          {amPresident && (
            <Pressable onPress={() => { setToAdd([]); setAdding(true); }} style={styles.addBtn}>
              <Icon name="plus" size={16} color={colors.text} />
              <Txt weight="bold" size={13}>Add people</Txt>
            </Pressable>
          )}
        </View>
        <Glass radius={24} highlight={false}>
          {members.map((m, i) => (
            <View key={m.id} style={[styles.member, i < members.length - 1 && styles.divider]}>
              <Avatar name={m.display_name} uri={m.avatar_url} userId={m.id} size={46} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                  <Txt weight="bold" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{m.is_me ? 'You' : m.display_name}</Txt>
                  <NameBadge badge={m.badge} userId={m.id} size={14} />
                  {m.is_president && <PresidentBadge />}
                </View>
                <Txt size={12} color={colors.textDim}>
                  @{m.username} · {Number(m.messages_30d)} message{Number(m.messages_30d) === 1 ? '' : 's'} this month
                </Txt>
                {m.voted && <Txt weight="semibold" size={12} color="#FFB547">Voted to nullify</Txt>}
              </View>
              {amPresident && !m.is_me && (
                <Pressable onPress={() => remove(m)} style={styles.removeBtn} hitSlop={6} accessibilityLabel={`Remove ${m.display_name}`}>
                  <Icon name="trash" size={17} color={colors.danger} />
                </Pressable>
              )}
            </View>
          ))}
        </Glass>

        {amPresident && (
          <Txt size={12} color={colors.textFaint} style={{ textAlign: 'center' }}>
            As President, you can rename the group, change its photo, and add or remove people.
          </Txt>
        )}

        <TextButton title="Leave group" color={colors.danger} onPress={leave} />
      </ScrollView>

      {/* Rename */}
      <Modal visible={renaming} transparent animationType="slide" onRequestClose={() => setRenaming(false)} statusBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={() => setRenaming(false)} />
        <KeyboardAvoidingView behavior="padding">
          <Sheet style={{ padding: 20, paddingBottom: insets.bottom + 20, gap: 14 }}>
            <Grabber />
            <Txt weight="extrabold" size={20}>Rename group</Txt>
            <Field value={newName} onChangeText={setNewName} maxLength={60} autoFocus autoCapitalize="sentences" />
            <PrimaryButton
              title="Save name"
              disabled={!newName.trim() || newName.trim() === meta.name}
              loading={busy}
              onPress={() => run(() => api.renameGroup(chatId, newName.trim()), () => setRenaming(false))}
            />
          </Sheet>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add people */}
      <Modal visible={adding} animationType="slide" onRequestClose={() => setAdding(false)} statusBarTranslucent>
        <Screen>
          <ScreenHeader title="Add people" onBack={() => setAdding(false)} />
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 110 }} keyboardShouldPersistTaps="handled">
            <PeoplePicker myId={myId} selected={toAdd} onChange={setToAdd} exclude={members.map((m) => m.id)} />
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
            <PrimaryButton
              title={toAdd.length ? `Add ${toAdd.length} ${toAdd.length === 1 ? 'person' : 'people'}` : 'Choose people'}
              disabled={!toAdd.length}
              loading={busy}
              onPress={() => run(() => api.addGroupMembers(chatId, toAdd.map((p) => p.id)), () => setAdding(false))}
            />
          </View>
        </Screen>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', marginVertical: 6 },
  editBadge: {
    position: 'absolute', right: 2, bottom: 6, width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.gap,
  },
  track: { height: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999,
    backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder,
  },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  removeBtn: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,92,122,0.12)', borderWidth: 1, borderColor: 'rgba(255,92,122,0.3)',
  },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: 'rgba(11,8,32,0.85)' },
});
