import React, { useEffect, useMemo, useRef } from 'react';
import { Modal, View, Pressable, Animated, Easing, useWindowDimensions, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Txt from './Txt';
import { colors, gradients } from '../theme';

const PIECES = 30;
const rand = (a, b) => a + Math.random() * (b - a);

// Full-screen party when your garden grows a stage or you unlock a milestone flower.
export default function GardenCelebration({ celebration, onClose }) {
  const { width, height } = useWindowDimensions();
  const visible = !!celebration;
  const pop = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const rings = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const text = useRef(new Animated.Value(0)).current;

  const confetti = useMemo(
    () =>
      Array.from({ length: PIECES }).map((_, i) => ({
        angle: (i / PIECES) * Math.PI * 2 + rand(-0.2, 0.2),
        dist: rand(120, Math.max(width, height) * 0.55),
        spin: rand(-540, 540),
        size: rand(18, 30),
        emoji: celebration?.confetti?.[i % (celebration?.confetti?.length || 1)] ?? '✨',
      })),
    [celebration, width, height]
  );

  useEffect(() => {
    if (!visible) return;
    [pop, burst, text, ...rings].forEach((v) => v.setValue(0));
    Animated.parallel([
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 60, useNativeDriver: true }),
      Animated.timing(burst, { toValue: 1, duration: 1800, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.stagger(260, rings.map((r) => Animated.timing(r, { toValue: 1, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: true }))),
      Animated.timing(text, { toValue: 1, duration: 600, delay: 450, useNativeDriver: true }),
    ]).start();
    const rays = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 14000, easing: Easing.linear, useNativeDriver: true }));
    rays.start();

    // Big, rhythmic haptics: a heartbeat, then a success buzz.
    const timers = [
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}), 0),
      setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}), 180),
      setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}), 520),
    ];
    return () => {
      rays.stop();
      timers.forEach(clearTimeout);
    };
  }, [visible]);

  if (!celebration) return null;
  const tint = celebration.colors ?? gradients.primary;
  const glow = celebration.glow ?? '#FFD873';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.fill} onPress={onClose}>
        <LinearGradient colors={[`${tint[0]}EE`, `${tint[1]}F2`, '#0B0820F7']} style={StyleSheet.absoluteFill} />

        {/* spinning light rays */}
        <Animated.View
          pointerEvents="none"
          style={[styles.center, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}
        >
          {Array.from({ length: 12 }).map((_, i) => (
            <View
              key={i}
              style={[styles.ray, { height: Math.max(width, height) * 1.2, transform: [{ rotate: `${i * 30}deg` }] }]}
            />
          ))}
        </Animated.View>

        {/* shockwave rings */}
        {rings.map((r, i) => (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={[styles.ring, {
              borderColor: glow,
              opacity: r.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.8, 0] }),
              transform: [{ scale: r.interpolate({ inputRange: [0, 1], outputRange: [0.3, 3.2] }) }],
            }]}
          />
        ))}

        {/* confetti flying out, then falling */}
        {confetti.map((c, i) => (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={[styles.piece, {
              opacity: burst.interpolate({ inputRange: [0, 0.1, 0.75, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(c.angle) * c.dist] }) },
                { translateY: burst.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, Math.sin(c.angle) * c.dist * 0.8, Math.sin(c.angle) * c.dist + 220] }) },
                { rotate: burst.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${c.spin}deg`] }) },
              ],
            }]}
          >
            <Txt size={c.size}>{c.emoji}</Txt>
          </Animated.View>
        ))}

        {/* the star of the show */}
        <View style={styles.center} pointerEvents="none">
          <View style={[styles.halo, { backgroundColor: glow }]} />
          <Animated.View
            style={{
              transform: [
                { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }) },
                { rotate: pop.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '0deg'] }) },
              ],
            }}
          >
            <Txt size={150} style={{ lineHeight: 180 }}>{celebration.emoji}</Txt>
          </Animated.View>
        </View>

        <Animated.View
          style={[styles.textWrap, { opacity: text, transform: [{ translateY: text.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }] }]}
        >
          <Txt weight="extrabold" size={30} color="#fff" style={styles.title}>{celebration.title}</Txt>
          <Txt size={16} color="rgba(255,255,255,0.88)" style={{ textAlign: 'center', lineHeight: 23 }}>{celebration.subtitle}</Txt>
          <View style={styles.button}>
            <Txt weight="extrabold" size={16} color={colors.base}>{celebration.button ?? 'Keep growing it 🌱'}</Txt>
          </View>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: 46, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 23 },
  ring: { position: 'absolute', alignSelf: 'center', top: '50%', marginTop: -120, width: 240, height: 240, borderRadius: 120, borderWidth: 6 },
  piece: { position: 'absolute', top: '50%', left: '50%', marginLeft: -14, marginTop: -14 },
  halo: { position: 'absolute', width: 220, height: 220, borderRadius: 110, opacity: 0.35 },
  textWrap: { position: 'absolute', left: 28, right: 28, bottom: '12%', alignItems: 'center', gap: 10 },
  title: { textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 12 },
  button: { marginTop: 14, backgroundColor: '#fff', paddingHorizontal: 26, paddingVertical: 14, borderRadius: 999 },
});
