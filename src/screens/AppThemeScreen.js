import React from 'react';
import { View, ScrollView, Pressable, useWindowDimensions, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useAppTheme } from '../context/ThemeContext';
import { useAura } from '../context/AuraContext';
import AuraTag from '../components/AuraTag';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import { APP_THEMES, colors } from '../theme';

// A little mock of Pulse in each theme: its sky, glow, a header and chat bubbles.
function ThemePreview({ th, width }) {
  const height = Math.round(width * 1.45);
  return (
    <View style={{ width, height, borderRadius: 20, overflow: 'hidden', backgroundColor: th.base }}>
      <LinearGradient colors={[th.top, th.mid, th.base]} style={StyleSheet.absoluteFill} />
      <View style={[styles.glow, { backgroundColor: th.blobs[0], top: -width * 0.25, left: -width * 0.25, width: width * 0.9, height: width * 0.9 }]} />
      <View style={[styles.glow, { backgroundColor: th.blobs[1], top: height * 0.3, right: -width * 0.3, width: width * 0.8, height: width * 0.8 }]} />
      <View style={[styles.glow, { backgroundColor: th.blobs[2], bottom: -width * 0.3, left: -width * 0.1, width: width * 0.8, height: width * 0.8, opacity: 0.22 }]} />
      {th.stars ? [0.1, 0.3, 0.55, 0.75, 0.85, 0.2, 0.65].map((x, i) => (
        <View key={i} style={{ position: 'absolute', left: x * width, top: ((i * 37) % 90) / 100 * height, width: 2, height: 2, borderRadius: 1, backgroundColor: '#fff', opacity: 0.7 }} />
      )) : null}
      <View style={{ padding: 10, gap: 7, flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <LinearGradient colors={th.primary} style={{ width: 18, height: 18, borderRadius: 9 }} />
          <View style={{ height: 7, width: '50%', borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.5)' }} />
        </View>
        <View style={{ flex: 1 }} />
        <View style={{ height: 14, width: '60%', borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.2)' }} />
        <LinearGradient colors={th.mine} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 14, width: '65%', borderRadius: 7, alignSelf: 'flex-end' }} />
        <LinearGradient colors={th.mine} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 14, width: '40%', borderRadius: 7, alignSelf: 'flex-end' }} />
        <LinearGradient colors={th.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 20, borderRadius: 10, marginTop: 4 }} />
      </View>
    </View>
  );
}

export default function AppThemeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { themeKey, setTheme } = useAppTheme();
  const { isAura } = useAura();
  const cell = Math.floor((Math.min(width, 640) - 32 - 2 * 12) / 3);

  const pick = (key) => {
    if (key === themeKey) return;
    // Aura-only themes open the Pulse Aura page for people who aren't members.
    if (APP_THEMES.find((x) => x.key === key)?.aura && !isAura) return navigation.navigate('Aura', { from: 'theme' });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setTheme(key);
  };

  return (
    <Screen animate>
      <ScreenHeader title="App theme" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <Txt size={14} color={colors.textDim}>
          Changes the colours of the whole app on this phone: the background glow, buttons and your chat bubbles.
          Chats with their own chat theme keep it.
        </Txt>
        <View style={styles.grid}>
          {APP_THEMES.map((th) => {
            const on = th.key === themeKey;
            return (
              <Pressable key={th.key} onPress={() => pick(th.key)} style={({ pressed }) => [{ width: cell }, pressed && { transform: [{ scale: 0.95 }] }]} accessibilityLabel={`${th.name} theme`}>
                <View style={[styles.frame, on && styles.frameOn]}>
                  <ThemePreview th={th} width={cell - 8} />
                  {on ? (
                    <View style={styles.tick}><Icon name="sparkle" size={14} color="#fff" /></View>
                  ) : null}
                  {th.aura ? <AuraTag locked={!isAura} style={styles.auraTag} /> : null}
                </View>
                <Txt weight={on ? 'extrabold' : 'semibold'} size={13} style={{ textAlign: 'center', marginTop: 6 }} numberOfLines={1}>
                  {th.emoji} {th.name}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  frame: { padding: 3, borderRadius: 24, borderWidth: 2, borderColor: 'transparent' },
  frameOn: { borderColor: '#fff' },
  glow: { position: 'absolute', borderRadius: 999, opacity: 0.38 },
  auraTag: { position: 'absolute', left: 10, bottom: 10 },
  tick: {
    position: 'absolute', top: 10, right: 10, width: 26, height: 26, borderRadius: 13,
    backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#fff',
  },
});
