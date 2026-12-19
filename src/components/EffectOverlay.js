import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import Txt from './Txt';

const native = Platform.OS !== 'web';
const rand = (a, b) => a + Math.random() * (b - a);
const CONFETTI = ['#FF4F9A', '#FFC24B', '#4BF0B0', '#36D1FF', '#9C8CFF', '#FF7A59', '#FFFFFF'];
const SPARKS = ['#FFD36E', '#FF7AD9', '#7CF5FF', '#B9A4FF', '#FFFFFF', '#4BF0B0'];
const HEARTS = ['💖', '❤️', '💕', '💗', '💘', '🩷'];

// One falling piece of confetti.
function Confetto({ w, h, delay }) {
  const t = useRef(new Animated.Value(0)).current;
  const p = useMemo(() => ({
    x: rand(0, w), drift: rand(-60, 60), size: rand(7, 12), color: CONFETTI[Math.floor(Math.random() * CONFETTI.length)],
    spin: rand(360, 900) * (Math.random() < 0.5 ? -1 : 1), dur: rand(1700, 2600), round: Math.random() < 0.3,
  }), []);
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: p.dur, delay, easing: Easing.in(Easing.quad), useNativeDriver: native }).start();
  }, []);
  return (
    <Animated.View
      style={{
        position: 'absolute', left: p.x, top: -20, width: p.size, height: p.round ? p.size : p.size * 0.45,
        borderRadius: p.round ? p.size / 2 : 2, backgroundColor: p.color,
        opacity: t.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
        transform: [
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, h + 40] }) },
          { translateX: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, p.drift, p.drift * 0.4] }) },
          { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
        ],
      }}
    />
  );
}

// One heart floating up.
function Heart({ w, h, delay }) {
  const t = useRef(new Animated.Value(0)).current;
  const p = useMemo(() => ({
    x: rand(10, w - 40), sway: rand(20, 50), size: rand(22, 40), emoji: HEARTS[Math.floor(Math.random() * HEARTS.length)], dur: rand(1900, 2700),
  }), []);
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: p.dur, delay, easing: Easing.out(Easing.quad), useNativeDriver: native }).start();
  }, []);
  return (
    <Animated.View
      style={{
        position: 'absolute', left: p.x, top: h - 40,
        opacity: t.interpolate({ inputRange: [0, 0.1, 0.75, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -h * 0.85] }) },
          { translateX: t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, p.sway, 0, -p.sway, 0] }) },
          { scale: t.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0.3, 1.1, 0.9] }) },
        ],
      }}
    >
      <Txt size={p.size} style={{ lineHeight: p.size * 1.25 }}>{p.emoji}</Txt>
    </Animated.View>
  );
}

// One firework: a flash, then sparks flying out and falling.
function Burst({ x, y, delay, color }) {
  const t = useRef(new Animated.Value(0)).current;
  const sparks = useMemo(
    () => Array.from({ length: 18 }, (_, i) => {
      const a = (i / 18) * Math.PI * 2 + rand(-0.1, 0.1);
      const r = rand(70, 120);
      return { dx: Math.cos(a) * r, dy: Math.sin(a) * r, size: rand(4, 7), color: Math.random() < 0.6 ? color : SPARKS[Math.floor(Math.random() * SPARKS.length)] };
    }),
    []
  );
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 1300, delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, []);
  return (
    <View style={{ position: 'absolute', left: x, top: y }}>
      <Animated.View
        style={{
          position: 'absolute', left: -40, top: -40, width: 80, height: 80, borderRadius: 40, backgroundColor: color,
          opacity: t.interpolate({ inputRange: [0, 0.08, 0.3], outputRange: [0, 0.55, 0], extrapolate: 'clamp' }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 0.3], outputRange: [0.2, 1.6], extrapolate: 'clamp' }) }],
        }}
      />
      {sparks.map((s, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute', width: s.size, height: s.size, borderRadius: s.size / 2, backgroundColor: s.color,
            opacity: t.interpolate({ inputRange: [0, 0.05, 0.7, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, s.dx] }) },
              { translateY: t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, s.dy, s.dy + 40] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

// Full-screen message effect. `play` is { key, effect } (change key to replay). Taps pass straight through.
export default function EffectOverlay({ play, onDone }) {
  const { width: w, height: h } = useWindowDimensions();

  useEffect(() => {
    if (!play) return;
    if (Platform.OS !== 'web') {
      if (play.effect === 'shake') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    const t = setTimeout(() => onDone?.(), play.effect === 'shake' ? 700 : 3200);
    return () => clearTimeout(t);
  }, [play?.key]);

  if (!play || play.effect === 'shake') return null;

  let parts = null;
  if (play.effect === 'confetti') {
    parts = Array.from({ length: 70 }, (_, i) => <Confetto key={i} w={w} h={h} delay={rand(0, 500)} />);
  } else if (play.effect === 'hearts') {
    parts = Array.from({ length: 26 }, (_, i) => <Heart key={i} w={w} h={h} delay={rand(0, 900)} />);
  } else if (play.effect === 'fireworks') {
    parts = Array.from({ length: 5 }, (_, i) => (
      <Burst key={i} x={rand(w * 0.15, w * 0.85)} y={rand(h * 0.15, h * 0.55)} delay={i * 320 + rand(0, 120)} color={SPARKS[i % SPARKS.length]} />
    ));
  }

  return (
    <View key={play.key} pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 50, elevation: 50 }]}>
      {parts}
    </View>
  );
}

// Shakes whatever it wraps when `shakeKey` changes (for the "Screen shake" effect).
export function useShake() {
  const x = useRef(new Animated.Value(0)).current;
  const shake = () => {
    x.setValue(0);
    Animated.sequence(
      [14, -14, 11, -11, 7, -7, 3, 0].map((v) => Animated.timing(x, { toValue: v, duration: 55, useNativeDriver: native }))
    ).start();
  };
  return { shakeStyle: { transform: [{ translateX: x }] }, shake };
}
