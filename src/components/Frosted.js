import React, { useEffect, useRef } from 'react';
import { View, Platform, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

// Frosted glass. On the web (and anywhere the browser supports it) the background behind is
// really blurred. Android has no cheap live blur, so there it's a milky translucent frost with a
// light edge, which reads the same way.
// tint: 'dark' (default) or 'light'. intensity: how strong the blur is (web), 0–100.
export default function Frosted({ children, style, tint = 'dark', intensity = 40, radius, border = true, pointerEvents }) {
  const ref = useRef(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || !ref.current) return;
    const el = ref.current;
    const blur = `blur(${Math.round(intensity / 2.2)}px) saturate(170%)`;
    try {
      el.style.backdropFilter = blur;
      el.style.webkitBackdropFilter = blur;
    } catch {}
  }, [intensity]);

  const web = Platform.OS === 'web';
  const base =
    tint === 'light'
      ? web ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.2)'
      : web ? 'rgba(16,10,40,0.42)' : 'rgba(22,14,52,0.78)';

  return (
    <View
      ref={ref}
      pointerEvents={pointerEvents}
      style={[
        { backgroundColor: base, overflow: 'hidden' },
        radius != null && { borderRadius: radius },
        border && { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: 'rgba(255,255,255,0.18)' },
        style,
      ]}
    >
      {/* the light catching the top edge of the glass */}
      <LinearGradient
        colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.4, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

// Adds real background blur to any View on the web (does nothing on phones).
export function useWebBlur(px = 18) {
  const ref = useRef(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !ref.current) return;
    try {
      ref.current.style.backdropFilter = `blur(${px}px) saturate(170%)`;
      ref.current.style.webkitBackdropFilter = `blur(${px}px) saturate(170%)`;
    } catch {}
  }, [px]);
  return ref;
}
