import React, { useState } from 'react';
import { Modal, View, Pressable, StyleSheet, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Txt from './Txt';
import Sheet, { Grabber } from './Sheet';
import { Gradient } from './Glass';
import { TextButton } from './ui';
import { setMood, setFree } from '../lib/api';
import { notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import { MOODS, activeMood, isFree, colors } from '../theme';
import { minutesLeft } from '../lib/format';

// Set your mood ring (lasts 24h) and "free to talk" (lasts 1h).
export default function StatusSheet({ visible, profile, onClose, onChanged }) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const current = activeMood(profile?.mood, profile?.mood_until) ? profile.mood : null;
  const free = isFree(profile?.free_until);

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
      await onChanged?.();
    } catch (e) {
      notify('Couldn’t update your status', friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingHorizontal: 20, paddingBottom: insets.bottom + 16 }}>
        <Grabber />
        <Txt weight="extrabold" size={22}>Your vibe</Txt>
        <Txt size={14} color={colors.textDim}>
          Your mood ring glows around your photo for friends. It fades after 24 hours.
        </Txt>

        <View style={styles.grid}>
          {Object.entries(MOODS).map(([key, m]) => {
            const on = current === key;
            return (
              <Pressable
                key={key}
                disabled={busy}
                onPress={() => run(() => setMood(profile.id, on ? null : key))}
                style={({ pressed }) => [styles.mood, on && styles.moodOn, pressed && { opacity: 0.8 }]}
              >
                <Gradient colors={m.colors} style={styles.swatch}>
                  <Txt size={20} style={{ lineHeight: 26 }}>{m.emoji}</Txt>
                </Gradient>
                <Txt weight={on ? 'bold' : 'semibold'} size={13}>{m.label}</Txt>
              </Pressable>
            );
          })}
        </View>
        {current && <TextButton title="Clear my mood" color={colors.textDim} onPress={() => run(() => setMood(profile.id, null))} />}

        <View style={styles.freeRow}>
          <View style={{ flex: 1 }}>
            <Txt weight="bold" size={16}>Free to talk</Txt>
            <Txt size={13} color={colors.textDim}>
              {free ? `On for ${minutesLeft(profile.free_until)} more minutes` : 'Let friends know now’s a good time, for the next hour'}
            </Txt>
          </View>
          <Switch
            value={free}
            disabled={busy}
            onValueChange={(v) => run(() => setFree(profile.id, v ? 60 : 0))}
            trackColor={{ true: colors.online, false: 'rgba(255,255,255,0.2)' }}
            thumbColor="#fff"
          />
        </View>
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16, marginBottom: 4 },
  mood: {
    width: '30%', flexGrow: 1, alignItems: 'center', gap: 6, paddingVertical: 12, borderRadius: 18,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
  moodOn: { backgroundColor: 'rgba(255,255,255,0.18)', borderColor: 'rgba(255,255,255,0.6)' },
  swatch: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  freeRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, padding: 16, borderRadius: 18,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
});
