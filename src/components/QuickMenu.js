import React, { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Gradient } from './Glass';
import PulseHalo from './PulseHalo';
import { useWebBlur } from './Frosted';
import Txt from './Txt';
import Icon from './Icon';
import { colors, gradients, MOMENT_RING } from '../theme';

const native = Platform.OS !== 'web';
const BTN = 58;
const ROW = 58;
const W = 258;
const PAD = 10;

const tap = () => {
  if (native) Haptics.selectionAsync().catch(() => {});
};

// One round button (bottom left) that melts open into a glass panel of shortcuts.
// items: [{ key, label, sub, icon, colors, count, countColor, onPress }]
export default function QuickMenu({ items, bottom, count = 0, halo = false }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const sx = useRef(new Animated.Value(0)).current; // width grows first…
  const sy = useRef(new Animated.Value(0)).current; // …height follows, a little wobbly
  const H = PAD + items.length * ROW + 6 + BTN;
  const frost = useWebBlur(24);

  useEffect(() => {
    if (open) {
      setShown(true);
      Animated.parallel([
        Animated.spring(sx, { toValue: 1, tension: 140, friction: 11, useNativeDriver: native }),
        Animated.spring(sy, { toValue: 1, tension: 70, friction: 7, useNativeDriver: native }),
      ]).start();
    } else if (shown) {
      Animated.parallel([
        Animated.timing(sy, { toValue: 0, duration: 200, easing: Easing.in(Easing.cubic), useNativeDriver: native }),
        Animated.timing(sx, { toValue: 0, duration: 230, delay: 40, easing: Easing.in(Easing.cubic), useNativeDriver: native }),
      ]).start(({ finished }) => finished && setShown(false));
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [open]);

  const toggle = () => {
    tap();
    setOpen((o) => !o);
  };

  const pick = (item) => {
    tap();
    setOpen(false);
    item.onPress();
  };

  // Grow out of the button's bottom-left corner, starting at the button's own size.
  const x0 = BTN / W;
  const y0 = BTN / H;
  const scaleX = sx.interpolate({ inputRange: [0, 1], outputRange: [x0, 1] });
  const scaleY = sy.interpolate({ inputRange: [0, 1], outputRange: [y0, 1] });
  const shiftX = sx.interpolate({ inputRange: [0, 1], outputRange: [-((1 - x0) * W) / 2, 0] });
  const shiftY = sy.interpolate({ inputRange: [0, 1], outputRange: [((1 - y0) * H) / 2, 0] });
  const panelFade = sy.interpolate({ inputRange: [0, 0.12], outputRange: [0, 1], extrapolate: 'clamp' });
  const dimFade = sy.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const spin = sx.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '135deg'] });
  const appsFade = sx.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' });
  const closeFade = sx.interpolate({ inputRange: [0.5, 1], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {shown ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: dimFade }]}>
          <Pressable style={[StyleSheet.absoluteFill, styles.dim]} onPress={() => setOpen(false)} accessibilityLabel="Close menu" />
        </Animated.View>
      ) : null}

      {shown ? (
        <Animated.View
          ref={frost}
          style={[
            styles.panel,
            {
              width: W,
              height: H,
              bottom,
              opacity: panelFade,
              transform: [{ translateX: shiftX }, { translateY: shiftY }, { scaleX }, { scaleY }],
            },
          ]}
        >
          <LinearGradient colors={gradients.sheet} style={[StyleSheet.absoluteFill, { opacity: Platform.OS === 'web' ? 0.7 : 0.9 }]} />
          <LinearGradient
            colors={[`${gradients.primary[1]}40`, `${gradients.primary[1]}00`]}
            start={{ x: 0, y: 1 }}
            end={{ x: 0.8, y: 0.2 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <LinearGradient
            colors={['rgba(255,255,255,0.2)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.9, y: 0.9 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={styles.rim} pointerEvents="none" />

          <View style={{ padding: PAD, paddingBottom: 6 }}>
            {items.map((item, i) => {
              const from = 0.35 + (items.length - 1 - i) * 0.1;
              const t = sy.interpolate({ inputRange: [from, Math.min(from + 0.45, 1)], outputRange: [0, 1], extrapolate: 'clamp' });
              return (
                <Animated.View
                  key={item.key}
                  style={{ opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}
                >
                  <Pressable
                    onPress={() => pick(item)}
                    accessibilityRole="button"
                    accessibilityLabel={item.count ? `${item.label}, ${item.count} new` : item.label}
                    style={({ pressed }) => [styles.row, pressed && { backgroundColor: 'rgba(255,255,255,0.12)' }]}
                  >
                    <Gradient colors={item.colors} style={styles.orb}>
                      <Icon name={item.icon} size={19} color="#fff" />
                    </Gradient>
                    <View style={{ flex: 1 }}>
                      <Txt weight="bold" size={15}>{item.label}</Txt>
                      {item.sub ? <Txt size={12} color={colors.textDim} numberOfLines={1}>{item.sub}</Txt> : null}
                    </View>
                    {item.count > 0 ? (
                      <View style={[styles.pill, { backgroundColor: item.countColor ?? colors.pink }]}>
                        <Txt weight="extrabold" size={11} color={item.countColor === colors.online ? colors.base : '#fff'} style={{ lineHeight: 14 }}>
                          {item.count > 99 ? '99+' : item.count}
                        </Txt>
                      </View>
                    ) : null}
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
          <View style={styles.footer}>
            <Txt weight="semibold" size={13} color={colors.textFaint}>Pulse menu</Txt>
          </View>
        </Animated.View>
      ) : null}

      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={open ? 'Close menu' : count ? `Menu, ${count} new` : 'Menu: moments, syncs and settings'}
        style={({ pressed }) => [styles.btnWrap, { bottom }, pressed && { transform: [{ scale: 0.92 }] }]}
      >
        <PulseHalo size={BTN} active={halo && !open} />
        <Gradient colors={halo && !open ? MOMENT_RING : ['rgba(255,255,255,0.35)', 'rgba(255,255,255,0.08)']} style={styles.ring}>
          <View style={[styles.inner, { backgroundColor: colors.sheet }]}>
            <LinearGradient colors={gradients.highlight} style={StyleSheet.absoluteFill} pointerEvents="none" />
            <Animated.View style={{ position: 'absolute', opacity: appsFade, transform: [{ rotate: spin }] }}>
              <Icon name="apps" size={22} color={colors.text} />
            </Animated.View>
            <Animated.View style={{ position: 'absolute', opacity: closeFade, transform: [{ rotate: spin }] }}>
              <Icon name="plus" size={26} color={colors.text} />
            </Animated.View>
          </View>
        </Gradient>
        {count > 0 && !open ? (
          <View style={styles.count}>
            <Txt weight="extrabold" size={11} color="#fff" style={{ lineHeight: 14 }}>{count > 99 ? '99+' : count}</Txt>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(4,2,14,0.5)' },
  panel: {
    position: 'absolute',
    left: 18,
    borderRadius: 29,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 12 },
    elevation: 20,
  },
  rim: { ...StyleSheet.absoluteFillObject, borderRadius: 29, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, borderRadius: 20 },
  orb: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  pill: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  footer: { height: BTN, justifyContent: 'center', paddingLeft: BTN + 14 },
  btnWrap: { position: 'absolute', left: 18, width: BTN, height: BTN, alignItems: 'center', justifyContent: 'center' },
  ring: { width: BTN, height: BTN, borderRadius: BTN / 2, alignItems: 'center', justifyContent: 'center' },
  inner: {
    width: BTN - 5, height: BTN - 5, borderRadius: (BTN - 5) / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
  },
  count: {
    position: 'absolute', top: -3, right: -3, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5,
    backgroundColor: colors.pink, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.gap,
  },
});
