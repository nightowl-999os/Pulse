import React, { useState } from 'react';
import { Pressable, View, ActivityIndicator, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import Txt from './Txt';
import Icon from './Icon';
import { Gradient } from './Glass';
import { sendSync, acceptSync, removeSync } from '../lib/api';
import { confirm, notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import { colors, gradients } from '../theme';

// One button that does the right thing for where you stand with someone:
// Sync → Requested (tap to cancel) · Sync back · Message (when synced)
export default function SyncButton({ user, status = 'none', onChanged, onMessage }) {
  const [busy, setBusy] = useState(false);

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
      onChanged?.();
    } catch (e) {
      notify('Something went wrong', friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  if (busy) return <View style={styles.pill}><ActivityIndicator color={colors.pink} /></View>;

  if (status === 'synced') {
    return (
      <Pressable onPress={onMessage} accessibilityLabel={`Message ${user.display_name}`}>
        <Gradient colors={gradients.primary} horizontal style={styles.pill}>
          <Txt weight="bold" size={14} color="#fff">Message</Txt>
        </Gradient>
      </Pressable>
    );
  }

  if (status === 'outgoing') {
    return (
      <Pressable
        onPress={async () => {
          const ok = await confirm('Cancel your sync request?', `${user.display_name} won’t see it anymore.`, { confirmText: 'Cancel request', destructive: true });
          if (ok) run(() => removeSync(user.id));
        }}
        style={[styles.pill, styles.ghost]}
        accessibilityLabel="Requested. Tap to cancel"
      >
        <Txt weight="bold" size={14} color={colors.textDim}>Requested</Txt>
      </Pressable>
    );
  }

  if (status === 'incoming') {
    return (
      <Pressable
        onPress={() => run(async () => {
          await acceptSync(user.id);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        })}
        accessibilityLabel={`Sync back with ${user.display_name}`}
      >
        <Gradient colors={['#4BF0B0', '#36D1FF']} horizontal style={styles.pill}>
          <Icon name="sync" size={16} color="#fff" />
          <Txt weight="bold" size={14} color="#fff">Sync back</Txt>
        </Gradient>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={() => run(async () => {
        await sendSync(user.id);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      })}
      onLongPress={async () => {
        const ok = await confirm(
          'Sync for 24 hours?',
          `You and ${user.display_name} stay synced until tomorrow. After that, this phone ends the sync.`,
          { confirmText: 'Sync 24 hours' }
        );
        if (!ok) return;
        run(async () => {
          await sendSync(user.id);
          await AsyncStorage.setItem(`pulse.tempsync.${user.id}.v1`, String(Date.now() + 24 * 60 * 60 * 1000));
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        });
      }}
      accessibilityLabel={`Sync with ${user.display_name}`}
    >
      <Gradient colors={gradients.primary} horizontal style={styles.pill}>
        <Icon name="sync" size={16} color="#fff" />
        <Txt weight="bold" size={14} color="#fff">Sync</Txt>
      </Gradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, minWidth: 92, justifyContent: 'center' },
  ghost: { backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder },
});
