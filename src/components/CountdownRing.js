import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '../theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export default function CountdownRing({ duration = 10000, running, size = 40, onDone }) {
  const p = useRef(new Animated.Value(0)).current;
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;

  useEffect(() => {
    if (!running) return;
    const anim = Animated.timing(p, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: false });
    anim.start(({ finished }) => finished && onDone?.());
    return () => anim.stop();
  }, [running]);

  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.22)" strokeWidth={3} fill="none" />
      <AnimatedCircle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={colors.snap}
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${c} ${c}`}
        strokeDashoffset={p.interpolate({ inputRange: [0, 1], outputRange: [0, c] })}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </Svg>
  );
}
