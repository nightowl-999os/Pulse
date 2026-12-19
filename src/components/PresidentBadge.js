import React from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Txt from './Txt';
import Icon from './Icon';

// Gold "President" tag shown next to the group's President.
export default function PresidentBadge({ compact = false }) {
  if (compact) {
    return (
      <View accessibilityLabel="President" style={{ marginLeft: 2 }}>
        <Icon name="crown" size={14} color="#FFC24B" />
      </View>
    );
  }
  return (
    <LinearGradient
      colors={['#FFD873', '#FFB547', '#FF8A3D']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, marginLeft: 2 }}
    >
      <Icon name="crown" size={11} color="#fff" />
      <Txt weight="extrabold" size={9} color="#fff" style={{ lineHeight: 13, letterSpacing: 0.6 }}>PRESIDENT</Txt>
    </LinearGradient>
  );
}
