import React, { useEffect, useRef, useState } from 'react';
import { View, TextInput, Pressable, ActivityIndicator, Animated, StyleSheet } from 'react-native';
import Txt from './Txt';
import { Gradient } from './Glass';
import { colors, font, gradients } from '../theme';

export function Field({ label, hint, hintColor, right, style, inputStyle, onFocus, onBlur, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ gap: 7 }, style]}>
      {label ? <Txt weight="semibold" size={14} color={colors.textDim}>{label}</Txt> : null}
      <View style={[styles.fieldBox, focused && styles.fieldFocused]}>
        <TextInput
          placeholderTextColor={colors.textFaint}
          autoCapitalize="none"
          autoCorrect={false}
          selectionColor={colors.pink}
          {...props}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          style={[styles.input, inputStyle]}
        />
        {right}
      </View>
      {hint ? <Txt size={13} color={hintColor ?? colors.textDim}>{hint}</Txt> : null}
    </View>
  );
}

export function PrimaryButton({ title, onPress, loading, disabled, style, gradient = gradients.primary, compact = false }) {
  const off = loading || disabled;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.btnWrap,
        { opacity: off ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }], shadowColor: gradient[gradient.length - 1] },
        style,
      ]}
    >
      <Gradient colors={gradient} horizontal style={[styles.btn, compact && { paddingVertical: 12, paddingHorizontal: 22 }]}>
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Txt weight="bold" size={16} color="#fff">{title}</Txt>
        )}
      </Gradient>
    </Pressable>
  );
}

export function TextButton({ title, onPress, color = colors.accent, style }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={({ pressed }) => [{ paddingVertical: 12, alignItems: 'center' }, pressed && { opacity: 0.6 }, style]}>
      <Txt weight="semibold" size={15} color={color}>{title}</Txt>
    </Pressable>
  );
}

export function ErrorText({ children }) {
  if (!children) return null;
  return <Txt size={14} color={colors.danger}>{children}</Txt>;
}

// Soft pulsing glass placeholder shown while content loads.
export function Skeleton({ width, height, radius = 8, style }) {
  const v = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.5, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View
      style={[{ width, height, borderRadius: radius, backgroundColor: 'rgba(255,255,255,0.12)', opacity: v }, style]}
    />
  );
}

const styles = StyleSheet.create({
  fieldBox: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.input, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: 18,
  },
  fieldFocused: { borderColor: 'rgba(214,120,255,0.75)', backgroundColor: 'rgba(5,3,20,0.42)' },
  input: {
    flex: 1, color: colors.text, fontFamily: font.medium, fontSize: 16,
    paddingHorizontal: 16, paddingVertical: 15,
  },
  btnWrap: {
    borderRadius: 18,
    shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6,
  },
  btn: { borderRadius: 18, paddingVertical: 16, alignItems: 'center', justifyContent: 'center' },
});
