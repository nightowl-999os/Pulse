import React from 'react';
import { View } from 'react-native';
import Backdrop from './Backdrop';
import { colors } from '../theme';

// Every screen sits on its own glowing backdrop, so page transitions stay clean.
// Pass `wallpaper` (e.g. a chat theme) to draw that instead of the usual glowing backdrop.
export default function Screen({ children, animate, dim, style, wallpaper }) {
  return (
    <View style={[{ flex: 1, backgroundColor: colors.base }, style]}>
      {wallpaper ?? <Backdrop animate={animate} dim={dim} />}
      {children}
    </View>
  );
}
