import React from 'react';
import { View, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useWebBlur } from './Frosted';
import Txt from './Txt';
import Icon from './Icon';
import { colors } from '../theme';

// Glass top bar with a back button. Pass children to replace the title.
export default function ScreenHeader({ title, onBack, right, children }) {
  const insets = useSafeAreaInsets();
  const frost = useWebBlur(18);
  return (
    <View
      ref={frost}
      style={{
        paddingTop: insets.top + 6,
        paddingBottom: 10,
        paddingHorizontal: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(11,8,32,0.45)',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.08)',
      }}
    >
      {onBack && (
        <Pressable
          onPress={onBack}
          hitSlop={8}
          accessibilityLabel="Go back"
          style={({ pressed }) => ({
            width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
            backgroundColor: pressed ? colors.glassPressed : 'transparent',
          })}
        >
          <Icon name="back" size={24} color={colors.text} />
        </Pressable>
      )}
      <View style={{ flex: 1, paddingLeft: onBack ? 0 : 8 }}>
        {children ?? <Txt weight="bold" size={19} numberOfLines={1}>{title}</Txt>}
      </View>
      {right}
    </View>
  );
}
