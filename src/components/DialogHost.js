import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { registerDialogHost } from '../lib/dialog';
import { Gradient } from './Glass';
import { useWebBlur } from './Frosted';
import Txt from './Txt';
import Icon from './Icon';
import { colors, gradients } from '../theme';

const native = Platform.OS !== 'web';

// Draws every notify() / confirm() pop-up as a floating glass card.
export default function DialogHost() {
  const [queue, setQueue] = useState([]);
  const current = queue[0];
  const a = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);
  const { width } = useWindowDimensions();
  const frost = useWebBlur(26);

  useEffect(() => registerDialogHost((d) => setQueue((q) => [...q, d])), []);

  useEffect(() => {
    if (!current) return;
    closing.current = false;
    a.setValue(0);
    Animated.spring(a, { toValue: 1, tension: 90, friction: 9, useNativeDriver: native }).start();
  }, [current]);

  const close = useCallback(
    (result) => {
      if (!current || closing.current) return;
      closing.current = true;
      Animated.timing(a, { toValue: 0, duration: 170, easing: Easing.in(Easing.quad), useNativeDriver: native }).start(() => {
        current.resolve(result);
        setQueue((q) => q.slice(1));
      });
    },
    [current]
  );

  if (!current) return null;

  const danger = current.kind === 'confirm' && current.destructive;
  const orb = danger ? gradients.danger : gradients.primary;
  const icon = current.icon ?? (danger ? 'warn' : current.kind === 'confirm' ? 'sparkle' : 'info');
  const cardWidth = Math.min(width - 48, 360);

  const scale = a.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] });
  const translateY = a.interpolate({ inputRange: [0, 1], outputRange: [26, 0] });
  const fade = a.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={() => close(false)}>
      <View style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
          <Pressable style={[StyleSheet.absoluteFill, styles.dim]} onPress={() => close(false)} accessibilityLabel="Close" />
        </Animated.View>

        <Animated.View
          ref={frost}
          style={[styles.card, { width: cardWidth, opacity: fade, transform: [{ translateY }, { scale }] }]}
          accessibilityViewIsModal
          accessibilityRole="alert"
        >
          <LinearGradient colors={gradients.sheet} style={[StyleSheet.absoluteFill, { opacity: Platform.OS === 'web' ? 0.72 : 0.96 }]} />
          <LinearGradient
            colors={[`${orb[0]}55`, `${orb[0]}00`]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.glow}
            pointerEvents="none"
          />
          <LinearGradient
            colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.7, y: 0.7 }}
            style={styles.sheen}
            pointerEvents="none"
          />

          <View style={styles.body}>
            <Gradient colors={orb} style={styles.orb}>
              <Icon name={icon} size={26} color="#fff" />
            </Gradient>
            <Txt weight="extrabold" size={20} style={{ textAlign: 'center' }}>{current.title}</Txt>
            {current.message ? (
              <Txt size={15} color={colors.textDim} style={{ textAlign: 'center', lineHeight: 22 }}>{current.message}</Txt>
            ) : null}
          </View>

          <View style={styles.buttons}>
            {current.kind === 'confirm' ? (
              <>
                <Pressable
                  onPress={() => close(false)}
                  style={({ pressed }) => [styles.btn, styles.ghost, pressed && { backgroundColor: colors.glassPressed }]}
                  accessibilityRole="button"
                >
                  <Txt weight="bold" size={15}>{current.cancelText}</Txt>
                </Pressable>
                <Pressable onPress={() => close(true)} style={({ pressed }) => [{ flex: 1 }, pressed && { transform: [{ scale: 0.97 }] }]} accessibilityRole="button">
                  <Gradient colors={danger ? gradients.danger : gradients.primary} horizontal style={styles.btn}>
                    <Txt weight="extrabold" size={15} color="#fff">{current.confirmText}</Txt>
                  </Gradient>
                </Pressable>
              </>
            ) : (
              <Pressable onPress={() => close(undefined)} style={({ pressed }) => [{ flex: 1 }, pressed && { transform: [{ scale: 0.97 }] }]} accessibilityRole="button">
                <Gradient colors={gradients.primary} horizontal style={styles.btn}>
                  <Txt weight="extrabold" size={15} color="#fff">{current.okText}</Txt>
                </Gradient>
              </Pressable>
            )}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dim: { backgroundColor: 'rgba(4,2,14,0.62)' },
  card: {
    borderRadius: 30,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
    elevation: 24,
  },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 150 },
  sheen: { position: 'absolute', top: 0, left: 0, right: 0, height: 120 },
  body: { alignItems: 'center', gap: 10, paddingHorizontal: 22, paddingTop: 26, paddingBottom: 20 },
  orb: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  buttons: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 16 },
  btn: { flex: 1, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  ghost: { backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder },
});
