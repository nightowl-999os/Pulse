import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Pressable, Animated, Easing, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Txt from './Txt';
import Sheet, { Grabber } from './Sheet';
import GardenParticles from './GardenParticles';
import { gardenState, MILESTONES } from '../lib/garden';
import { colors } from '../theme';

const SCENE_H = 300;

function AnimatedBar({ value, max, colors: tint, visible }) {
  const w = useRef(new Animated.Value(0)).current;
  const pct = Math.max(0.03, Math.min(1, max ? value / max : 0));
  useEffect(() => {
    if (!visible) return;
    w.setValue(0);
    Animated.timing(w, { toValue: pct, duration: 1100, delay: 350, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [visible, pct]);
  return (
    <View style={styles.track}>
      <Animated.View style={{ height: '100%', width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }}>
        <LinearGradient colors={tint} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1, borderRadius: 999 }} />
      </Animated.View>
    </View>
  );
}

// A little burst of sparkles when you tap the plant.
function Burst() {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 850, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute', left: '50%', top: '50%',
              opacity: t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
              transform: [
                { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-8, Math.cos(a) * 95 - 8] }) },
                { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-8, Math.sin(a) * 95 - 8] }) },
                { scale: t.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.4, 1.2, 0.6] }) },
              ],
            }}
          >
            <Txt size={16}>{i % 3 === 0 ? '💚' : '✨'}</Txt>
          </Animated.View>
        );
      })}
    </View>
  );
}

// Your shared plant for this chat: a living scene that matches how the friendship is doing.
export default function GardenSheet({ visible, garden, name, onClose }) {
  const insets = useSafeAreaInsets();
  const g = gardenState(garden);
  const healthy = g.rank >= 1;
  const [sceneW, setSceneW] = useState(0);
  const [burst, setBurst] = useState(0);

  const grow = useRef(new Animated.Value(0)).current;
  const sway = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  const aura = useRef(new Animated.Value(0)).current;
  const flame = useRef(new Animated.Value(0)).current;
  const wiggle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    grow.setValue(0);
    Animated.spring(grow, { toValue: 1, friction: 4, tension: 50, delay: 150, useNativeDriver: true }).start();
    Haptics.impactAsync(healthy ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const loop = (v, a, b, ms, ease = Easing.inOut(Easing.sin)) =>
      Animated.loop(Animated.sequence([
        Animated.timing(v, { toValue: b, duration: ms, easing: ease, useNativeDriver: true }),
        Animated.timing(v, { toValue: a, duration: ms, easing: ease, useNativeDriver: true }),
      ]));
    const loops = [
      loop(sway, 0, 1, 1800),
      loop(breathe, 0, 1, 2400),
      loop(aura, 0, 1, 1700, Easing.inOut(Easing.quad)),
      Animated.loop(Animated.sequence([
        Animated.timing(flame, { toValue: 1, duration: 260, useNativeDriver: true }),
        Animated.timing(flame, { toValue: 0.4, duration: 200, useNativeDriver: true }),
        Animated.timing(flame, { toValue: 0.8, duration: 240, useNativeDriver: true }),
        Animated.timing(flame, { toValue: 0, duration: 300, useNativeDriver: true }),
      ])),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [visible]);

  const tapPlant = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    setBurst((b) => b + 1);
    wiggle.setValue(0);
    Animated.sequence([
      Animated.timing(wiggle, { toValue: 1, duration: 90, useNativeDriver: true }),
      Animated.timing(wiggle, { toValue: -1, duration: 120, useNativeDriver: true }),
      Animated.timing(wiggle, { toValue: 0.6, duration: 110, useNativeDriver: true }),
      Animated.spring(wiggle, { toValue: 0, friction: 3, useNativeDriver: true }),
    ]).start();
  };

  const toNext = g.next ? g.next.min - g.days : 0;
  const msgsToNext = g.nextMilestone ? g.nextMilestone.at - g.total : 0;
  const ground = healthy ? ['#2E8B57', '#14532D'] : ['#6B4F3A', '#2B1D14'];
  const swayDeg = sway.interpolate({ inputRange: [0, 1], outputRange: healthy ? [-5, 5] : [-2, 2] });
  const wiggleDeg = wiggle.interpolate({ inputRange: [-1, 1], outputRange: [-18, 18] });
  const rotate = Animated.add(swayDeg, wiggleDeg).interpolate({ inputRange: [-30, 30], outputRange: ['-30deg', '30deg'] });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingHorizontal: 16, paddingBottom: insets.bottom + 18 }}>
        <Grabber />

        {/* The scene */}
        <View style={styles.scene} onLayout={(e) => setSceneW(e.nativeEvent.layout.width)}>
          <LinearGradient colors={g.sky} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
          {visible && (
            <GardenParticles type={g.particles} count={g.particles === 'fireflies' ? 16 : 12} width={sceneW} height={SCENE_H} glow={g.glow} />
          )}

          <Animated.View
            pointerEvents="none"
            style={[styles.aura, {
              backgroundColor: g.glow,
              opacity: aura.interpolate({ inputRange: [0, 1], outputRange: healthy ? [0.18, 0.42] : [0.08, 0.16] }),
              transform: [{ scale: aura.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.12] }) }],
            }]}
          />
          <View pointerEvents="none" style={[styles.auraCore, { backgroundColor: g.glow, opacity: healthy ? 0.35 : 0.12 }]} />

          <LinearGradient colors={ground} style={styles.ground} />

          <Pressable onPress={tapPlant} style={styles.plantHit} accessibilityLabel="Tap your plant">
            <Animated.View
              style={{
                transform: [
                  { translateY: grow.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) },
                  { scale: Animated.multiply(grow, breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] })) },
                  { rotate },
                ],
              }}
            >
              <Txt size={118} style={{ lineHeight: 140 }}>{g.emoji}</Txt>
            </Animated.View>
            {burst > 0 && <Burst key={burst} />}
          </Pressable>

          {g.streak > 0 && (
            <View style={styles.streak}>
              <Animated.View style={{ transform: [{ scale: flame.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.18] }) }] }}>
                <Txt size={22}>🔥</Txt>
              </Animated.View>
              <View>
                <Txt weight="extrabold" size={20} color="#fff" style={{ lineHeight: 22 }}>{g.streak}</Txt>
                <Txt weight="bold" size={10} color="rgba(255,255,255,0.85)">DAY STREAK</Txt>
              </View>
            </View>
          )}
          <View style={styles.stageTag}>
            <Txt weight="extrabold" size={12} color="#fff">{g.name.toUpperCase()}</Txt>
          </View>
        </View>

        <Txt weight="extrabold" size={21} style={{ marginTop: 14 }}>Your garden with {name}</Txt>
        <Txt size={14} color={colors.textDim} style={{ marginTop: 2 }}>{g.line}</Txt>

        <View style={styles.block}>
          <View style={styles.rowBetween}>
            <Txt weight="bold" size={14}>{g.next ? `Next: ${g.next.emoji} ${g.next.name}` : '🌳 Fully grown'}</Txt>
            <Txt size={12} color={colors.textDim}>
              {g.next ? `${toNext} more day${toNext === 1 ? '' : 's'} of talking` : `${g.days} active days this month`}
            </Txt>
          </View>
          <AnimatedBar
            value={g.next ? g.days - g.prevMin : 1}
            max={g.next ? g.next.min - g.prevMin : 1}
            colors={['#4BF0B0', '#36D1FF']}
            visible={visible}
          />
          <Txt size={11} color={colors.textFaint}>A day counts when you both send a message.</Txt>
        </View>

        <View style={styles.block}>
          <View style={styles.rowBetween}>
            <Txt weight="bold" size={14}>Milestone flowers</Txt>
            <Txt size={12} color={colors.textDim}>{g.total.toLocaleString()} messages</Txt>
          </View>
          <View style={styles.shelf}>
            {MILESTONES.slice().reverse().map((m) => {
              const earned = g.total >= m.at;
              return (
                <View key={m.at} style={[styles.flower, earned && styles.flowerEarned]}>
                  <Txt size={34} style={{ lineHeight: 42, opacity: earned ? 1 : 0.25 }}>{m.emoji}</Txt>
                  <Txt weight="bold" size={11} color={earned ? '#FFD873' : colors.textFaint}>{m.at.toLocaleString()}</Txt>
                </View>
              );
            })}
          </View>
          {g.nextMilestone ? (
            <>
              <AnimatedBar value={g.total} max={g.nextMilestone.at} colors={['#FFD873', '#FF5C9A']} visible={visible} />
              <Txt size={12} color={colors.textDim}>
                {msgsToNext.toLocaleString()} more message{msgsToNext === 1 ? '' : 's'} to unlock {g.nextMilestone.emoji}
              </Txt>
            </>
          ) : (
            <Txt size={12} color="#FFD873">Every flower unlocked. Legends. 🏵️</Txt>
          )}
        </View>
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scene: { height: SCENE_H, borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  aura: { position: 'absolute', bottom: 40, width: 250, height: 250, borderRadius: 125 },
  auraCore: { position: 'absolute', bottom: 80, width: 150, height: 150, borderRadius: 75 },
  ground: { position: 'absolute', bottom: -70, width: '140%', height: 130, borderTopLeftRadius: 400, borderTopRightRadius: 400 },
  plantHit: { marginBottom: 22, alignItems: 'center', justifyContent: 'center', width: 180, height: 170 },
  streak: {
    position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.28)',
  },
  stageTag: {
    position: 'absolute', top: 16, right: 14, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.28)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)',
  },
  block: { marginTop: 16, gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  track: { height: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  shelf: { flexDirection: 'row', gap: 10 },
  flower: {
    flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  flowerEarned: { backgroundColor: 'rgba(255,216,115,0.12)', borderColor: 'rgba(255,216,115,0.45)' },
});
