import React, { useEffect, useMemo, useState } from 'react';
import { Modal, View, Pressable, TextInput, FlatList, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Sheet, { Grabber } from './Sheet';
import { Gradient } from './Glass';
import Avatar from './Avatar';
import Txt from './Txt';
import Icon from './Icon';
import { closeFriends, setCloseFriends } from '../lib/api';
import { notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import { colors, font, gradients } from '../theme';

export const AUDIENCES = {
  syncs: { label: 'All syncs', emoji: '👥', text: 'Everyone you’re synced with' },
  close: { label: 'Close friends', emoji: '⭐', text: 'Only your close friends list' },
  custom: { label: 'Only some people', emoji: '🎯', text: 'Pick exactly who can see it' },
};

// Tick people from your syncs. people: [{ user_id, display_name, username, avatar_url }]
export function PeoplePicker({ visible, title, subtitle, people, selected, onDone, onClose, doneText = 'Done', allowNone = false }) {
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState(new Set());
  const [q, setQ] = useState('');

  useEffect(() => {
    if (visible) {
      setPicked(new Set(selected ?? []));
      setQ('');
    }
  }, [visible]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const all = people ?? [];
    if (!t) return all;
    return all.filter((p) => p.username?.toLowerCase().includes(t) || p.display_name?.toLowerCase().includes(t));
  }, [people, q]);

  const toggle = (id) =>
    setPicked((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingBottom: insets.bottom + 14, maxHeight: '82%' }}>
        <Grabber />
        <View style={{ paddingHorizontal: 20 }}>
          <Txt weight="extrabold" size={21}>{title}</Txt>
          {subtitle ? <Txt size={14} color={colors.textDim} style={{ marginTop: 2 }}>{subtitle}</Txt> : null}
          <View style={styles.search}>
            <Icon name="search" size={17} color={colors.textDim} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search your syncs"
              placeholderTextColor={colors.textFaint}
              style={styles.searchInput}
              autoCorrect={false}
              autoCapitalize="none"
            />
          </View>
        </View>
        {people == null ? (
          <ActivityIndicator color={colors.accent} style={{ margin: 30 }} />
        ) : (
          <FlatList
            data={list}
            keyExtractor={(p) => p.user_id}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 8 }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <Txt size={14} color={colors.textDim} style={{ textAlign: 'center', padding: 24 }}>
                {people.length ? 'Nobody matches that.' : 'Sync with people first, then you can pick them here.'}
              </Txt>
            }
            renderItem={({ item: p }) => {
              const on = picked.has(p.user_id);
              return (
                <Pressable
                  onPress={() => toggle(p.user_id)}
                  style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.glassPressed }]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                >
                  <Avatar name={p.display_name} uri={p.avatar_url} userId={p.user_id} size={40} />
                  <View style={{ flex: 1 }}>
                    <Txt weight="bold" size={15} numberOfLines={1}>{p.display_name}</Txt>
                    <Txt size={12} color={colors.textDim} numberOfLines={1}>@{p.username}</Txt>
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
        )}
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <Pressable
            disabled={!allowNone && picked.size === 0}
            onPress={() => onDone([...picked])}
            style={({ pressed }) => [{ opacity: !allowNone && picked.size === 0 ? 0.5 : 1 }, pressed && { transform: [{ scale: 0.98 }] }]}
          >
            <Gradient colors={gradients.primary} horizontal style={styles.done}>
              <Txt weight="extrabold" size={15} color="#fff">
                {doneText}{picked.size ? ` · ${picked.size}` : ''}
              </Txt>
            </Gradient>
          </Pressable>
        </View>
      </Sheet>
    </Modal>
  );
}

// Your close friends list (used by "Close friends" moments). Edits save straight away.
export function CloseFriendsSheet({ visible, people, onClose, onSaved }) {
  const [current, setCurrent] = useState(null);
  useEffect(() => {
    if (!visible) return;
    setCurrent(null);
    closeFriends().then(setCurrent).catch(() => setCurrent([]));
  }, [visible]);
  const save = async (ids) => {
    try {
      await setCloseFriends(ids);
      onSaved?.(ids);
      onClose();
    } catch (e) {
      notify('Couldn’t save', friendlyError(e));
    }
  };
  return (
    <PeoplePicker
      visible={visible && current != null}
      title="⭐ Close friends"
      subtitle="Only these people see moments you share with Close friends. Nobody is told they were added or removed."
      people={people}
      selected={current ?? []}
      onDone={save}
      onClose={onClose}
      doneText="Save list"
      allowNone
    />
  );
}

// Who can see this moment: all syncs, close friends, or picked people.
export function AudienceSheet({ visible, value, customCount = 0, onPick, onEditClose, onClose }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingHorizontal: 12, paddingBottom: insets.bottom + 16 }}>
        <Grabber />
        <Txt weight="extrabold" size={21} style={{ paddingHorizontal: 8, marginBottom: 6 }}>Who can see this?</Txt>
        {Object.entries(AUDIENCES).map(([key, a]) => {
          const on = value === key;
          return (
            <Pressable
              key={key}
              onPress={() => onPick(key)}
              style={({ pressed }) => [styles.aud, on && styles.audOn, pressed && { backgroundColor: colors.glassPressed }]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
            >
              <Txt size={24}>{a.emoji}</Txt>
              <View style={{ flex: 1 }}>
                <Txt weight="bold" size={16}>{a.label}</Txt>
                <Txt size={13} color={colors.textDim}>
                  {key === 'custom' && on && customCount ? `${customCount} ${customCount === 1 ? 'person' : 'people'} picked · tap to change` : a.text}
                </Txt>
              </View>
              {on ? <Icon name="check" size={20} color={colors.accent} /> : null}
            </Pressable>
          );
        })}
        <Pressable onPress={onEditClose} style={({ pressed }) => [styles.editClose, pressed && { opacity: 0.7 }]}>
          <Icon name="star" size={16} color={colors.accent} />
          <Txt weight="bold" size={14} color={colors.accent}>Edit close friends</Txt>
        </Pressable>
        <Txt size={12} color={colors.textFaint} style={{ paddingHorizontal: 10, marginTop: 4 }}>
          People you @tag can always see it.
        </Txt>
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, marginBottom: 6, paddingHorizontal: 14, height: 44,
    borderRadius: 22, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
  searchInput: { flex: 1, color: colors.text, fontFamily: font.medium, fontSize: 15, outlineStyle: 'none' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, paddingVertical: 8, borderRadius: 16 },
  tick: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  tickOff: { borderWidth: 2, borderColor: colors.glassBorder },
  done: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  aud: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 20, borderWidth: 1, borderColor: 'transparent' },
  audOn: { borderColor: 'rgba(185,164,255,0.5)', backgroundColor: 'rgba(185,164,255,0.12)' },
  editClose: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 10 },
});
