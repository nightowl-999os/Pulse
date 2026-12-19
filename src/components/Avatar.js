import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing, Platform } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Txt from './Txt';
import { useAuraOf } from '../context/AuraContext';
import { AURA_COLORS } from '../lib/aura';
import { avatarGradients, colors, gradients } from '../theme';

function pick(seed = '') {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return avatarGradients[h % avatarGradients.length];
}

// A gradient ring that slowly turns: the Pulse Aura look.
function SpinningRing({ size, ringColors, children }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 4200, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' })
    );
    loop.start();
    return () => loop.stop();
  }, []);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const big = size * 1.5;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', left: (size - big) / 2, top: (size - big) / 2, width: big, height: big, transform: [{ rotate }] }}>
        <LinearGradient colors={ringColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
      </Animated.View>
      {children}
    </View>
  );
}

// ring: true draws a colorful story-style ring (used for unread chats and your own profile).
// userId: lets the avatar show the Aura ring when that person is a Pulse Aura member
// (or pass aura={true/false} to decide yourself).
export default function Avatar({ name = '', uri, size = 48, online = false, ring = false, ringColors, userId, aura }) {
  const auraFromId = useAuraOf(aura === undefined ? userId : null);
  const auraOn = aura ?? auraFromId;
  const ringCols = ringColors ?? (auraOn ? AURA_COLORS : gradients.primary);
  const initials =
    name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '·';
  const dot = Math.max(11, size * 0.26);

  // Aura with no other ring: a thin glowing ring inside the same space, so layouts don't move.
  const auraOnly = auraOn && !ring;
  const auraW = Math.max(2, Math.round(size * 0.05));
  const faceSize = auraOnly ? size - 2 * (auraW + 2) : size;

  const face = uri ? (
    <Image
      source={{ uri }}
      style={{ width: faceSize, height: faceSize, borderRadius: faceSize / 2, backgroundColor: colors.glassStrong }}
      contentFit="cover"
      transition={150}
    />
  ) : (
    <LinearGradient
      colors={pick(name)}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: faceSize, height: faceSize, borderRadius: faceSize / 2, alignItems: 'center', justifyContent: 'center' }}
    >
      <Txt weight="extrabold" size={faceSize * 0.38} color="#fff" style={{ lineHeight: faceSize * 0.5 }}>
        {initials}
      </Txt>
    </LinearGradient>
  );

  const outer = ring ? size + 8 : size;
  const gap = (inner) => <View style={{ padding: 2, borderRadius: (inner + 4) / 2, backgroundColor: colors.gap }}>{face}</View>;

  let body;
  if (ring && auraOn) {
    body = <SpinningRing size={outer} ringColors={ringCols}>{gap(size)}</SpinningRing>;
  } else if (ring) {
    body = (
      <LinearGradient
        colors={ringCols}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: outer, height: outer, borderRadius: outer / 2, alignItems: 'center', justifyContent: 'center' }}
      >
        {gap(size)}
      </LinearGradient>
    );
  } else if (auraOnly) {
    body = <SpinningRing size={size} ringColors={AURA_COLORS}>{gap(faceSize)}</SpinningRing>;
  } else {
    body = face;
  }

  return (
    <View style={{ width: outer, height: outer }}>
      {body}
      {online && (
        <View
          style={{
            position: 'absolute', right: ring ? 2 : -1, bottom: ring ? 2 : -1,
            width: dot, height: dot, borderRadius: dot / 2,
            backgroundColor: colors.online, borderWidth: 2.5, borderColor: colors.gap,
          }}
        />
      )}
    </View>
  );
}
