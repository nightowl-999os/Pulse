import React from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Pattern, Rect, Path, Circle, G } from 'react-native-svg';

// One tile of each pattern; it repeats across the whole chat.
function Tile({ type, color }) {
  switch (type) {
    case 'hearts':
      return (
        <G fill={color}>
          <Path d="M14 22 C4 15 6 6 14 11 C22 6 24 15 14 22 Z" />
          <Path d="M46 52 C40 48 41 42 46 45 C51 42 52 48 46 52 Z" opacity={0.7} />
        </G>
      );
    case 'waves':
      return (
        <G fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round">
          <Path d="M0 18 Q10 10 20 18 T40 18 T60 18" />
          <Path d="M0 46 Q10 38 20 46 T40 46 T60 46" opacity={0.6} />
        </G>
      );
    case 'stars':
      return (
        <G fill={color}>
          <Path d="M14 6 L16 12 L22 14 L16 16 L14 22 L12 16 L6 14 L12 12 Z" />
          <Circle cx={44} cy={40} r={1.6} />
          <Circle cx={36} cy={14} r={1} />
          <Circle cx={8} cy={48} r={1.2} />
          <Path d="M48 50 L49 53 L52 54 L49 55 L48 58 L47 55 L44 54 L47 53 Z" opacity={0.7} />
        </G>
      );
    case 'leaves':
      return (
        <G fill={color}>
          <Path d="M10 30 C10 16 22 10 30 10 C30 22 22 30 10 30 Z" />
          <Path d="M40 56 C40 46 48 42 54 42 C54 50 48 56 40 56 Z" opacity={0.7} />
        </G>
      );
    case 'sparkles':
      return (
        <G fill={color}>
          <Path d="M16 4 L18.5 13.5 L28 16 L18.5 18.5 L16 28 L13.5 18.5 L4 16 L13.5 13.5 Z" />
          <Path d="M46 38 L47.5 43.5 L53 45 L47.5 46.5 L46 52 L44.5 46.5 L39 45 L44.5 43.5 Z" opacity={0.7} />
        </G>
      );
    case 'grid':
      return <Path d="M0 0 L60 0 M0 0 L0 60" stroke={color} strokeWidth={1} opacity={0.8} />;
    case 'bubbles':
      return (
        <G fill="none" stroke={color} strokeWidth={2}>
          <Circle cx={16} cy={18} r={9} />
          <Circle cx={44} cy={44} r={5} opacity={0.7} />
          <Circle cx={48} cy={14} r={2.5} opacity={0.6} />
        </G>
      );
    default: // dots
      return (
        <G fill={color}>
          <Circle cx={12} cy={12} r={3} />
          <Circle cx={42} cy={42} r={3} opacity={0.7} />
        </G>
      );
  }
}

// The background of a chat with a chat theme: a gradient plus a soft repeating pattern.
export default function ChatWallpaper({ theme, preview = false }) {
  const { width, height } = useWindowDimensions();
  const id = `pat-${theme.key}${preview ? '-p' : ''}`;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={theme.bg} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <Pattern id={id} patternUnits="userSpaceOnUse" width={60} height={60}>
            <Tile type={theme.pattern} color={theme.patternColor} />
          </Pattern>
        </Defs>
        <Rect x={0} y={0} width={preview ? '100%' : width} height={preview ? '100%' : height} fill={`url(#${id})`} opacity={0.14} />
      </Svg>
    </View>
  );
}
