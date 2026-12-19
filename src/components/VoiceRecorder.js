import React, { useEffect, useRef, useState } from 'react';
import { View, Pressable, Animated, StyleSheet } from 'react-native';
import {
  useAudioRecorder, useAudioRecorderState, AudioModule, RecordingPresets, setAudioModeAsync,
} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import Txt from './Txt';
import Icon from './Icon';
import { Gradient } from './Glass';
import { notify } from '../lib/dialog';
import { colors, gradients } from '../theme';

import { useAura } from '../context/AuraContext';
import { VOICE_MAX_MS, VOICE_MAX_MS_AURA } from '../lib/aura';
const BARS = 40;

const clock = (msTotal) => {
  const s = Math.floor(msTotal / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// Squeeze the loudness readings down to a fixed number of bars (0–1).
function shrink(levels, n = BARS) {
  if (!levels.length) return Array(n).fill(0.15);
  const out = [];
  for (let i = 0; i < n; i++) {
    const from = Math.floor((i * levels.length) / n);
    const to = Math.max(from + 1, Math.floor(((i + 1) * levels.length) / n));
    const slice = levels.slice(from, to);
    out.push(Math.round((slice.reduce((a, b) => a + b, 0) / slice.length) * 100) / 100);
  }
  return out;
}

// Replaces the typing bar while you record. Starts recording as soon as it appears.
export default function VoiceRecorder({ onCancel, onSend }) {
  const { isAura } = useAura();
  const MAX_MS = isAura ? VOICE_MAX_MS_AURA : VOICE_MAX_MS;
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const state = useAudioRecorderState(recorder, 100);
  const levels = useRef([]);
  const [live, setLive] = useState([]);
  const [started, setStarted] = useState(false);
  const blink = useRef(new Animated.Value(1)).current;
  const finishing = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const perm = await AudioModule.requestRecordingPermissionsAsync();
        if (!perm.granted) {
          notify('Microphone is off', 'Allow microphone access in your phone settings to send voice notes.');
          return onCancel();
        }
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        setStarted(true);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      } catch (e) {
        notify('Couldn’t start recording', e?.message ?? 'Try again.');
        onCancel();
      }
    })();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blink, { toValue: 0.2, duration: 500, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 1, duration: 500, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      if (!finishing.current) recorder.stop().catch(() => {});
      setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    };
  }, []);

  // Turn microphone loudness (decibels, about -60…0) into bar heights.
  useEffect(() => {
    if (!state.isRecording || state.metering == null) return;
    const level = Math.max(0.08, Math.min(1, (state.metering + 60) / 60));
    levels.current.push(level);
    setLive((prev) => [...prev.slice(-27), level]);
  }, [state.durationMillis]);

  useEffect(() => {
    if (state.durationMillis >= MAX_MS) finish(true);
  }, [state.durationMillis]);

  const finish = async (send) => {
    if (finishing.current) return;
    finishing.current = true;
    const duration = state.durationMillis;
    try {
      await recorder.stop();
    } catch {}
    if (!send || duration < 700 || !recorder.uri) return onCancel();
    onSend({ uri: recorder.uri, durationMs: duration, waveform: shrink(levels.current) });
  };

  return (
    <View style={styles.bar}>
      <Pressable onPress={() => finish(false)} style={styles.trash} hitSlop={8} accessibilityLabel="Cancel voice note">
        <Icon name="trash" size={20} color={colors.danger} />
      </Pressable>
      <View style={styles.middle}>
        <Animated.View style={[styles.dot, { opacity: blink }]} />
        <Txt weight="bold" size={15} style={{ width: 46 }}>{clock(state.durationMillis || 0)}</Txt>
        <View style={styles.wave}>
          {(live.length ? live : Array(14).fill(0.1)).map((l, i) => (
            <View key={i} style={[styles.waveBar, { height: 4 + l * 24, opacity: started ? 1 : 0.4 }]} />
          ))}
        </View>
      </View>
      <Pressable onPress={() => finish(true)} disabled={!started} style={({ pressed }) => pressed && { transform: [{ scale: 0.92 }] }} accessibilityLabel="Send voice note">
        <Gradient colors={gradients.primary} style={styles.send}>
          <Icon name="send" size={20} color="#fff" />
        </Gradient>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  trash: {
    width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,92,122,0.14)', borderWidth: 1, borderColor: 'rgba(255,92,122,0.35)',
  },
  middle: {
    flex: 1, height: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 23,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
  wave: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2, height: 30, overflow: 'hidden' },
  waveBar: { width: 3, borderRadius: 2, backgroundColor: colors.pink },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
