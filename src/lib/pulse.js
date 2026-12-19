import { Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';

// A pulse is a list of tap times in milliseconds, starting at 0.
export const MAX_PULSE_MS = 6000;
export const MAX_TAPS = 30;
const BUZZ = 140; // how long each tap vibrates (Android). Shorter buzzes are too weak to feel on many phones.
const MIN_GAP = 80; // keeps quick taps from blurring into one long buzz

export const PRESETS = [
  { key: 'heartbeat', label: 'Heartbeat', emoji: '💓', pattern: [0, 180, 900, 1080, 1800, 1980] },
  { key: 'knock', label: 'Knock knock', emoji: '🚪', pattern: [0, 260, 1100, 1360] },
  { key: 'miss', label: 'Miss you', emoji: '🫶', pattern: [0, 400, 800, 1600, 2000, 2400] },
  { key: 'hurry', label: 'Hurry up', emoji: '⚡', pattern: [0, 120, 240, 360, 480, 600, 720, 840] },
];

// Plays a pulse as vibration. onBeat(i) fires on each tap so the screen can flash in time.
// Each beat is its own single buzz: the simplest vibration Android has, so it works on every phone
// (one long "pattern" vibration is ignored or garbled by some Android phones).
// Returns a function that stops it.
export function playPulse(pattern, onBeat) {
  const times = (pattern || []).slice(0, MAX_TAPS).map((t) => Math.max(0, Math.min(MAX_PULSE_MS, Number(t) || 0)));

  // Keep beats far enough apart that each buzz is felt separately.
  const beats = [];
  times.forEach((t, i) => beats.push(i === 0 ? t : Math.max(t, beats[i - 1] + BUZZ + MIN_GAP)));

  const timers = beats.map((t, i) =>
    setTimeout(() => {
      onBeat?.(i);
      if (Platform.OS === 'android') Vibration.vibrate(BUZZ);
      else if (Platform.OS === 'ios') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    }, t)
  );

  return () => {
    timers.forEach(clearTimeout);
    if (Platform.OS === 'android') Vibration.cancel();
  };
}

export const pulseLength = (pattern) => (pattern?.length ? pattern[pattern.length - 1] : 0);
