import React, { useEffect, useMemo, useState } from 'react';
import { View, Pressable, ScrollView, StyleSheet } from 'react-native';
import Txt from './Txt';
import Avatar from './Avatar';
import NameBadge from './NameBadge';
import Icon from './Icon';
import { Field } from './ui';
import { Gradient } from './Glass';
import { searchUsers } from '../lib/api';
import { useSyncs } from '../hooks/useSyncs';
import { colors, gradients } from '../theme';

// Pick people: your existing chats are suggested, and you can search anyone by name or @username.
export default function PeoplePicker({ myId, selected, onChange, exclude = [] }) {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState([]);
  // Only people you're synced with can be added to groups.
  const { synced, byId } = useSyncs(myId);
  const suggested = useMemo(
    () => synced.map((s) => ({ id: s.user_id, username: s.username, display_name: s.display_name, avatar_url: s.avatar_url, badge: s.badge })),
    [synced]
  );

  useEffect(() => {
    if (term.trim().replace(/^@/, '').length < 2) return setResults([]);
    let alive = true;
    const t = setTimeout(() => {
      searchUsers(term, myId).then((r) => alive && setResults(r)).catch(() => {});
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [term]);

  const skip = new Set(exclude);
  const list = useMemo(
    () => (term.trim().length >= 2 ? results : suggested).filter((p) => !skip.has(p.id)),
    [term, results, suggested, exclude.join(',')]
  );
  const canAdd = (p) => byId[p.id] === 'synced';
  const chosen = new Set(selected.map((p) => p.id));

  const toggle = (p) => onChange(chosen.has(p.id) ? selected.filter((x) => x.id !== p.id) : [...selected, p]);

  return (
    <View style={{ gap: 12 }}>
      {selected.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {selected.map((p) => (
            <Pressable key={p.id} onPress={() => toggle(p)} style={styles.chip} accessibilityLabel={`Remove ${p.display_name}`}>
              <Avatar name={p.display_name} uri={p.avatar_url} size={26} />
              <Txt weight="semibold" size={13} numberOfLines={1} style={{ maxWidth: 90 }}>{p.display_name}</Txt>
              <Icon name="close" size={14} color={colors.textDim} />
            </Pressable>
          ))}
        </ScrollView>
      )}

      <Field placeholder="Search by name or @username" value={term} onChangeText={setTerm} returnKeyType="search" />

      <Txt weight="bold" size={13} color={colors.textDim}>
        {term.trim().length >= 2 ? 'Search results' : 'People you’re synced with'}
      </Txt>
      <View style={{ gap: 4 }}>
        {list.map((p) => {
          const on = chosen.has(p.id);
          const allowed = canAdd(p);
          return (
            <Pressable
              key={p.id}
              onPress={() => allowed && toggle(p)}
              disabled={!allowed}
              style={({ pressed }) => [styles.row, !allowed && { opacity: 0.5 }, pressed && { backgroundColor: colors.glassPressed }]}
            >
              <Avatar name={p.display_name} uri={p.avatar_url} userId={p.id} size={44} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Txt weight="bold" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{p.display_name}</Txt>
                  <NameBadge badge={p.badge} userId={p.id} size={13} />
                </View>
                <Txt size={13} color={colors.textDim}>@{p.username}</Txt>
              </View>
              {!allowed ? (
                <Txt weight="semibold" size={12} color={colors.textDim}>Not synced</Txt>
              ) : on ? (
                <Gradient colors={gradients.primary} style={styles.check}>
                  <Txt weight="extrabold" size={13} color="#fff">✓</Txt>
                </Gradient>
              ) : (
                <View style={[styles.check, styles.checkOff]} />
              )}
            </Pressable>
          );
        })}
        {!list.length && (
          <Txt size={14} color={colors.textDim} style={{ textAlign: 'center', marginVertical: 16 }}>
            {term.trim().length >= 2 ? 'Nobody matches that.' : 'You can add people you’re synced with. Sync with someone first from New chat.'}
          </Txt>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingRight: 10, paddingVertical: 4,
    borderRadius: 999, backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 16 },
  check: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  checkOff: { borderWidth: 2, borderColor: colors.glassBorder },
});
