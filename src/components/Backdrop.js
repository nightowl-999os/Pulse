import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing, AccessibilityInfo, StyleSheet, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Stop, Circle } from 'react-native-svg';
import { colors, backdrop } from '../theme';

// Soft glowing color clouds that drift slowly behind every screen.
// Positions and movement; the colours come from the current app theme.
const BLOBS = [
  { x: 0.05, y: 0.06, r: 0.75, o: 0.6, dx: 26, dy: 18, t: 11000 },
  { x: 1.0, y: 0.28, r: 0.7, o: 0.45, dx: -22, dy: 26, t: 13000 },
  { x: 0.1, y: 0.78, r: 0.75, o: 0.32, dx: 24, dy: -20, t: 12000 },
  { x: 0.95, y: 0.98, r: 0.6, o: 0.24, dx: -18, dy: -16, t: 14000 },
];

// A fixed sprinkle of stars for the Galaxy theme.
const STARS = Array.from({ length: 70 }, (_, i) => {
  const r = (n) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  return { x: r(1), y: r(2), s: 0.6 + r(3) * 1.6, o: 0.25 + r(4) * 0.6 };
});

function Blob({ blob, index, width, height, animate }) {
  const v = useRef(new Animated.Value(0)).current;
  const size = blob.r * Math.max(width, height);

  useEffect(() => {
    if (!animate) return;
    let loop;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 1, duration: blob.t, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: blob.t, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ])
      );
      loop.start();
    });
    return () => loop?.stop();
  }, [animate]);

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: blob.x * width - size / 2,
        top: blob.y * height - size / 2,
        width: size,
        height: size,
        transform: [
          { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, blob.dx] }) },
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, blob.dy] }) },
        ],
      }}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={`blob${index}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={blob.color} stopOpacity={blob.o} />
            <Stop offset="0.55" stopColor={blob.color} stopOpacity={blob.o * 0.35} />
            <Stop offset="1" stopColor={blob.color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#blob${index})`} />
      </Svg>
    </Animated.View>
  );
}

export default function Backdrop({ animate = false, dim = 0 }) {
  const { width, height } = useWindowDimensions();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={[backdrop.top, backdrop.mid, colors.base]} style={StyleSheet.absoluteFill} />
      {backdrop.stars ? (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          {STARS.map((st, i) => (
            <Circle key={i} cx={st.x * width} cy={st.y * height} r={st.s} fill="#ffffff" opacity={st.o} />
          ))}
        </Svg>
      ) : null}
      {BLOBS.map((b, i) => (
        <Blob key={i} blob={{ ...b, color: backdrop.blobs[i] }} index={i} width={width} height={height} animate={animate} />
      ))}
      {dim > 0 && <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(6,4,18,${dim})` }]} />}
    </View>
  );
}
