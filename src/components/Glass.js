import React from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients } from '../theme';

// Frosted panel: translucent fill, hairline border, and a soft light catch on top.
export default function Glass({ children, style, radius = 22, strong = false, highlight = true, ...rest }) {
  return (
    <View
      {...rest}
      style={[
        {
          borderRadius: radius,
          backgroundColor: strong ? colors.glassStrong : colors.glass,
          borderWidth: 1,
          borderColor: colors.glassBorder,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {highlight && (
        <LinearGradient
          colors={gradients.highlight}
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '65%' }}
        />
      )}
      {children}
    </View>
  );
}

// Gradient-filled shape (buttons, bubbles, badges).
export function Gradient({ colors: c = gradients.primary, horizontal = false, style, children, ...rest }) {
  return (
    <LinearGradient
      {...rest}
      colors={c}
      start={{ x: 0, y: 0 }}
      end={horizontal ? { x: 1, y: 0 } : { x: 1, y: 1 }}
      style={style}
    >
      {children}
    </LinearGradient>
  );
}
