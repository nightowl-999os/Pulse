import React, { useEffect, useState } from 'react';
import { View, Pressable, Keyboard, Platform, useWindowDimensions, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Txt from './Txt';
import Icon from './Icon';
import { Gradient } from './Glass';
import { colors, gradients } from '../theme';
import { useNavStyle } from '../context/NavStyleContext';

// The main tabs. A bottom bar on phones and a side rail on tablets (or whichever you pick in Settings).
// It wraps the screens, so the screens just shrink to make room. They don't need to change.
const TABS = [
  { route: 'Chats', label: 'Chats', icon: 'chat' },
  { route: 'Moments', label: 'Moments', icon: 'moments' },
  { route: 'Syncs', label: 'Syncs', icon: 'sync' },
];
// Shown only on these screens (Moments is full-screen, and chats need the room).
const SHOW_ON = ['Chats', 'Syncs'];

function TabBtn({ tab, active, onPress, rail }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tab.label}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [rail ? styles.railTab : styles.barTab, pressed && { opacity: 0.75 }]}
    >
      {active ? <Gradient colors={gradients.primary} style={StyleSheet.absoluteFill} /> : null}
      <Icon name={tab.icon} size={20} color={active ? '#fff' : colors.textDim} />
      <Txt weight="semibold" size={10.5} color={active ? '#fff' : colors.textDim}>{tab.label}</Txt>
    </Pressable>
  );
}

export default function NavChrome({ route, navigationRef, children }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { navStyle } = useNavStyle();
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const layout = navStyle === 'bar' ? 'bar' : navStyle === 'rail' ? 'rail' : width >= 700 ? 'rail' : 'bar';
  const show = SHOW_ON.includes(route) && !keyboard;
  const go = (name) => {
    if (name !== route && navigationRef.isReady()) navigationRef.navigate(name);
  };
  const rail = layout === 'rail';

  // The screens always sit in the same place in the tree, so switching the bar on and off never reloads them.
  return (
    <View style={{ flex: 1, flexDirection: rail ? 'row' : 'column', backgroundColor: colors.base }}>
      <View style={{ flex: 1 }}>{children}</View>
      {show ? (
        rail ? (
          <View style={[styles.railWrap, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 10), paddingRight: Math.max(insets.right, 8) }]}>
            <View style={styles.railPill}>
              {TABS.map((t) => (
                <TabBtn key={t.route} tab={t} rail active={route === t.route} onPress={() => go(t.route)} />
              ))}
            </View>
          </View>
        ) : (
          <View style={[styles.barWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            <View style={styles.barPill}>
              {TABS.map((t) => (
                <TabBtn key={t.route} tab={t} active={route === t.route} onPress={() => go(t.route)} />
              ))}
            </View>
          </View>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  barWrap: { alignItems: 'center', paddingTop: 8, backgroundColor: colors.base },
  barPill: {
    flexDirection: 'row', gap: 4, padding: 5, borderRadius: 32,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
  barTab: { minWidth: 86, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 2, overflow: 'hidden', paddingHorizontal: 10 },
  railWrap: { justifyContent: 'center', paddingLeft: 6, backgroundColor: colors.base },
  railPill: {
    gap: 6, padding: 6, borderRadius: 34,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
  railTab: { width: 62, height: 62, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 2, overflow: 'hidden' },
});
