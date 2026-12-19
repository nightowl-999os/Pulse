import React, { useEffect, useRef } from 'react';
import { View, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients } from '../theme';

const web = Platform.OS === 'web';

// Shared surface for bottom sheets and pop-up cards: frosted glass.
// (Real background blur on the web; a rich translucent frost on phones.)
export default function Sheet({ children, style, card = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!web || !ref.current) return;
    try {
      ref.current.style.backdropFilter = 'blur(22px) saturate(170%)';
      ref.current.style.webkitBackdropFilter = 'blur(22px) saturate(170%)';
    } catch {}
  }, []);
  return (
    <View
      ref={ref}
      style={[
        {
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.16)',
          ...(card ? { borderRadius: 28 } : { borderTopLeftRadius: 30, borderTopRightRadius: 30, borderBottomWidth: 0 }),
        },
        style,
      ]}
    >
      <LinearGradient colors={gradients.sheet} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: web ? 0.72 : 0.94 }} />
      <LinearGradient
        colors={['rgba(255,255,255,0.12)', 'rgba(198,75,255,0.14)', 'rgba(198,75,255,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.6, y: 0.6 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 200 }}
      />
      {children}
    </View>
  );
}

export function Grabber() {
  return <View style={{ alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', marginBottom: 10 }} />;
}
