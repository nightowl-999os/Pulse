import React, { useEffect, useRef } from 'react';
import { Animated, Easing, AccessibilityInfo } from 'react-native';

// A soft ring that keeps pulsing outward: marks moments you haven't seen yet.
export default function PulseHalo({ size, color = '#4BF0B0', active = true }) {
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) return;
    let loop;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return v.setValue(0.4);
      loop = Animated.loop(
        Animated.timing(v, { toValue: 1, duration: 1700, easing: Easing.out(Easing.quad), useNativeDriver: true })
      );
      loop.start();
    });
    return () => loop?.stop();
  }, [active]);

  if (!active) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }],
      }}
    />
  );
}
