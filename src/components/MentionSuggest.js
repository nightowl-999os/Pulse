import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Frosted from './Frosted';
import Avatar from './Avatar';
import Txt from './Txt';
import { colors } from '../theme';

// The little list of people that pops up above the typing box after "@".
export default function MentionSuggest({ people, onPick, style }) {
  if (!people?.length) return null;
  return (
    <Frosted radius={20} style={[styles.box, style]}>
      {people.map((p) => (
        <Pressable
          key={p.id ?? p.user_id}
          onPress={() => onPick(p)}
          style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.glassPressed }]}
          accessibilityRole="button"
          accessibilityLabel={`Tag ${p.display_name}`}
        >
          <Avatar name={p.display_name} uri={p.avatar_url} userId={p.id ?? p.user_id} size={32} />
          <View style={{ flex: 1 }}>
            <Txt weight="bold" size={14} numberOfLines={1}>{p.display_name}</Txt>
            <Txt size={12} color={colors.textDim} numberOfLines={1}>@{p.username}</Txt>
          </View>
        </Pressable>
      ))}
    </Frosted>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: 10, marginBottom: 6, paddingVertical: 4, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 7 },
});
