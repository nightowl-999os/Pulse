import React from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Txt from './Txt';
import Icon from './Icon';
import { AURA_COLORS, badgeOf } from '../lib/aura';

// "✦ AURA" label for Aura-only things (with a lock for people who aren't members).
export default function AuraTag({ locked = false, label = 'AURA', style }) {
  return (
    <LinearGradient
      colors={AURA_COLORS.slice(0, 4)}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8 }, style]}
    >
      {locked ? <Icon name="lock" size={10} color="#1A1030" /> : null}
      <Txt weight="extrabold" size={10} color="#1A1030" style={{ letterSpacing: 0.6, lineHeight: 14 }}>✦ {label}</Txt>
    </LinearGradient>
  );
}

// The little badge shown after an Aura member's name: a ✦ gem (in their colour) or their emoji.
export function AuraGem({ size = 16, badge = null }) {
  const s = Math.round(size * 0.95);
  const b = badgeOf(badge);
  if (b.emoji) {
    return (
      <Txt size={Math.round(s * 0.92)} style={{ lineHeight: Math.round(s * 1.15) }} accessibilityLabel={`Pulse Aura member, ${b.label} badge`}>
        {b.emoji}
      </Txt>
    );
  }
  return (
    <LinearGradient
      colors={b.colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: s, height: s, borderRadius: s / 2, alignItems: 'center', justifyContent: 'center' }}
      accessibilityLabel="Pulse Aura member"
    >
      <Txt weight="extrabold" size={Math.round(s * 0.62)} color="#fff" style={{ lineHeight: Math.round(s * 0.8), textShadowColor: 'rgba(60,20,120,0.6)', textShadowRadius: 2 }}>
        ✦
      </Txt>
    </LinearGradient>
  );
}
