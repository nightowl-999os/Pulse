import React from 'react';
import MaskedView from '@react-native-masked-view/masked-view';
import { LinearGradient } from 'expo-linear-gradient';
import Txt from './Txt';
import { gradients } from '../theme';

// Text filled with a color gradient (used for the "pulse" wordmark).
export default function GradientText({ colors = gradients.primary, style, ...props }) {
  return (
    <MaskedView maskElement={<Txt {...props} style={style} />}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.4 }}>
        <Txt {...props} style={[style, { opacity: 0 }]} />
      </LinearGradient>
    </MaskedView>
  );
}
