import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Pressable, Animated, Easing, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Txt from './Txt';
import Icon from './Icon';
import Sheet, { Grabber } from './Sheet';
import { Gradient } from './Glass';
import { PrimaryButton, TextButton } from './ui';
import { PRESETS, MAX_PULSE_MS, MAX_TAPS, playPulse } from '../lib/pulse';
import { colors, gradients } from '../theme';

// Shows the rhythm as dots on a line, lighting up as it plays.
export function PulseLine({ pattern, active = -1, width = 220, light = false }) {
  const span = Math.max(1, pattern?.length ? pattern[pattern.length - 1] : 1);
  return (
    <View style={{ width, height: 18, justifyContent: 'center' }}>
      <View style={{ height: 2, borderRadius: 1, backgroundColor: light ? 'rgba(255,255,255,0.35)' : colors.glassBorder }} />
      {(pattern || []).map((t, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: (pattern.length === 1 ? 0.5 : t / span) * (width - 12),
            width: 12, height: 12, borderRadius: 6,
            backgroundColor: i <= active ? '#fff' : light ? 'rgba(255,255,255,0.55)' : colors.pink,
            transform: [{ scale: i === active ? 1.35 : 1 }],
          }}
        />
      ))}
    </View>
  );
}

// Tap a rhythm on the big pad (or pick a preset); your friend's phone vibrates in that rhythm.
export default function PulsePad({ visible, recipient, onClose, onSend }) {
  const insets = useSafeAreaInsets();
  const [taps, setTaps] = useState([]);
  const [active, setActive] = useState(-1);
  const startRef = useRef(0);
  const stopRef = useRef(null);
  const ripple = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      stopRef.current?.();
      setTaps([]);
      setActive(-1);
    }
  }, [visible]);

  const full = taps.length >= MAX_TAPS || (taps.length > 0 && Date.now() - startRef.current > MAX_PULSE_MS);

  const tap = () => {
    if (full) return;
    const now = Date.now();
    if (!taps.length) startRef.current = now;
    const t = taps.length ? now - startRef.current : 0;
    if (t > MAX_PULSE_MS) return;
    setTaps((p) => [...p, t]);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    ripple.setValue(0);
    Animated.timing(ripple, { toValue: 1, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  };

  const play = (pattern = taps) => {
    stopRef.current?.();
    setActive(-1);
    stopRef.current = playPulse(pattern, (i) => {
      setActive(i);
      ripple.setValue(0);
      Animated.timing(ripple, { toValue: 1, duration: 380, useNativeDriver: true }).start();
    });
    const end = (pattern[pattern.length - 1] || 0) + 500;
    setTimeout(() => setActive(-1), end);
  };

  const usePreset = (p) => {
    setTaps(p.pattern);
    play(p.pattern);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingHorizontal: 20, paddingBottom: insets.bottom + 16 }}>
        <Grabber />
        <Txt weight="extrabold" size={22}>Send a pulse</Txt>
        <Txt size={14} color={colors.textDim}>
          Tap a rhythm on the circle. {recipient}’s phone will vibrate in exactly that rhythm.
        </Txt>

        <View style={styles.padWrap}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ripple,
              {
                opacity: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
                transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
              },
            ]}
          />
          <Pressable onPressIn={tap} accessibilityLabel="Tap your rhythm" style={({ pressed }) => pressed && { transform: [{ scale: 0.96 }] }}>
            <Gradient colors={gradients.primary} style={styles.pad}>
              <Icon name="pulse" size={52} color="#fff" />
              <Txt weight="bold" size={14} color="#fff" style={{ marginTop: 6 }}>
                {full ? 'Got it' : taps.length ? `${taps.length} tap${taps.length === 1 ? '' : 's'}` : 'Tap here'}
              </Txt>
            </Gradient>
          </Pressable>
        </View>

        <View style={{ alignItems: 'center', minHeight: 24 }}>
          {taps.length > 0 && <PulseLine pattern={taps} active={active} width={260} />}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presets}>
          {PRESETS.map((p) => (
            <Pressable key={p.key} onPress={() => usePreset(p)} style={({ pressed }) => [styles.preset, pressed && { backgroundColor: colors.glassPressed }]}>
              <Txt size={15}>{p.emoji}</Txt>
              <Txt weight="semibold" size={13}>{p.label}</Txt>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.row}>
          <TextButton title="Clear" color={colors.textDim} onPress={() => setTaps([])} style={{ flex: 1 }} />
          <TextButton title="Feel it" color={colors.accent} onPress={() => taps.length && play()} style={{ flex: 1 }} />
        </View>
        <PrimaryButton
          title={`Send pulse to ${recipient}`}
          disabled={taps.length < 2}
          onPress={() => {
            stopRef.current?.();
            onSend(taps);
          }}
        />
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  padWrap: { alignItems: 'center', justifyContent: 'center', height: 210, marginTop: 6 },
  pad: { width: 170, height: 170, borderRadius: 85, alignItems: 'center', justifyContent: 'center' },
  ripple: { position: 'absolute', width: 170, height: 170, borderRadius: 85, borderWidth: 3, borderColor: colors.pink },
  presets: { gap: 8, paddingVertical: 12 },
  preset: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9,
    borderRadius: 999, backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder,
  },
  row: { flexDirection: 'row' },
});
