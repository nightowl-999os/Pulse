import React, { useEffect, useMemo, useRef } from 'react';
import { View, Animated, Easing, StyleSheet } from 'react-native';
import Txt from './Txt';

const rand = (a, b) => a + Math.random() * (b - a);

// One drifting particle that loops forever with its own speed and path.
function Particle({ type, width, height, glow }) {
  const t = useRef(new Animated.Value(0)).current;
  const cfg = useMemo(() => ({
    x: rand(0.05, 0.95) * width,
    drift: rand(-30, 30),
    size: type === 'fireflies' ? rand(4, 8) : rand(14, 22),
    duration: type === 'leaves' ? rand(5200, 8000) : type === 'petals' ? rand(4200, 6500) : rand(3000, 5200),
    delay: rand(0, 3500),
    spin: rand(-1, 1) > 0 ? 1 : -1,
  }), [type, width]);

  useEffect(() => {
    let alive = true;
    const run = () => {
      t.setValue(0);
      Animated.timing(t, { toValue: 1, duration: cfg.duration, easing: Easing.linear, useNativeDriver: true }).start(({ finished }) => {
        if (finished && alive) run();
      });
    };
    const start = setTimeout(run, cfg.delay);
    return () => {
      alive = false;
      clearTimeout(start);
      t.stopAnimation();
    };
  }, []);

  const falling = type === 'petals' || type === 'leaves';
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: falling ? [-30, height + 20] : [height + 10, -20] });
  const translateX = t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, cfg.drift, 0, -cfg.drift, 0] });
  const opacity = t.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 1, 0] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${cfg.spin * (falling ? 300 : 0)}deg`] });

  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: cfg.x, top: 0, opacity, transform: [{ translateY }, { translateX }, { rotate }] }}>
      {type === 'fireflies' ? (
        <View style={{ width: cfg.size, height: cfg.size, borderRadius: cfg.size, backgroundColor: glow, shadowColor: glow, shadowOpacity: 1, shadowRadius: 6, elevation: 4 }} />
      ) : (
        <Txt size={cfg.size} style={{ lineHeight: cfg.size * 1.25 }}>
          {type === 'petals' ? '🌸' : type === 'leaves' ? '🍂' : '✨'}
        </Txt>
      )}
    </Animated.View>
  );
}

export default function GardenParticles({ type = 'sparkles', count = 14, width, height, glow = '#fff' }) {
  if (!width || !height) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: count }).map((_, i) => (
        <Particle key={`${type}-${i}`} type={type} width={width} height={height} glow={glow} />
      ))}
    </View>
  );
}
