import React from 'react';
import { Text } from 'react-native';
import { colors, font } from '../theme';

// Every piece of text goes through here so the typeface stays consistent.
export default function Txt({ weight = 'regular', size = 16, color = colors.text, style, ...props }) {
  return (
    <Text
      {...props}
      style={[{ fontFamily: font[weight], fontSize: size, color, lineHeight: Math.round(size * 1.38) }, style]}
    />
  );
}
