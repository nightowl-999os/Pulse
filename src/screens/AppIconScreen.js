import React, { useEffect, useState } from 'react';
import { View, ScrollView, Pressable, Platform, useWindowDimensions, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { notify } from '../lib/dialog';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import { colors } from '../theme';

// Changing the home-screen icon needs native code that only exists in builds made after this update.
let AltIcons = null;
try {
  AltIcons = require('expo-alternate-app-icons');
} catch {
  AltIcons = null;
}

// `name` must match the names in app.json's expo-alternate-app-icons plugin (null = the normal icon).
export const APP_ICONS = [
  { name: null, label: 'Pulse', src: require('../../assets/app-icons/default/preview.png') },
  { name: 'Midnight', label: 'Midnight', src: require('../../assets/app-icons/midnight/preview.png') },
  { name: 'Sunset', label: 'Sunset', src: require('../../assets/app-icons/sunset/preview.png') },
  { name: 'Ocean', label: 'Ocean', src: require('../../assets/app-icons/ocean/preview.png') },
  { name: 'Aurora', label: 'Aurora', src: require('../../assets/app-icons/aurora/preview.png') },
  { name: 'Gold', label: 'Gold', src: require('../../assets/app-icons/gold/preview.png') },
  { name: 'Blossom', label: 'Blossom', src: require('../../assets/app-icons/blossom/preview.png') },
  { name: 'Neon', label: 'Neon', src: require('../../assets/app-icons/neon/preview.png') },
  { name: 'Onyx', label: 'Onyx', src: require('../../assets/app-icons/onyx/preview.png') },
];

export default function AppIconScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const cell = Math.floor((Math.min(width, 560) - 32 - 2 * 16) / 3);
  const supported = Platform.OS !== 'web' && !!AltIcons?.supportsAlternateIcons;
  const [current, setCurrent] = useState(null);

  useEffect(() => {
    try {
      if (supported) setCurrent(AltIcons.getAppIconName() ?? null);
    } catch {}
  }, []);

  const pick = async (icon) => {
    if (!supported) {
      return notify('Update Pulse first', 'Changing the app icon needs the newest version of Pulse from the Play Store.');
    }
    if (icon.name === current) return;
    try {
      await AltIcons.setAlternateAppIcon(icon.name);
      setCurrent(icon.name);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (Platform.OS === 'android') {
        notify('Icon changed', 'Your home screen may take a few seconds to update. On some phones Pulse closes once while it switches. Just open it again.');
      }
    } catch (e) {
      notify('Couldn’t change the icon', e?.message ?? 'Try again.');
    }
  };

  return (
    <Screen>
      <ScreenHeader title="App icon" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 16 }}>
        <Txt size={14} color={colors.textDim}>Pick the Pulse icon you want on your home screen.</Txt>
        <View style={styles.grid}>
          {APP_ICONS.map((icon) => {
            const on = icon.name === current;
            return (
              <Pressable key={icon.label} onPress={() => pick(icon)} style={({ pressed }) => [{ width: cell, alignItems: 'center' }, pressed && { transform: [{ scale: 0.93 }] }]} accessibilityLabel={`${icon.label} icon`}>
                <View style={[styles.frame, on && styles.frameOn]}>
                  <Image source={icon.src} style={{ width: cell - 24, height: cell - 24 }} contentFit="contain" />
                  {on ? <View style={styles.tick}><Icon name="sparkle" size={13} color="#fff" /></View> : null}
                </View>
                <Txt weight={on ? 'extrabold' : 'semibold'} size={13} style={{ marginTop: 6 }}>{icon.label}</Txt>
              </Pressable>
            );
          })}
        </View>
        {!supported ? (
          <Txt size={12} color={colors.textFaint} style={{ textAlign: 'center' }}>
            {Platform.OS === 'web' ? 'App icons can only be changed in the phone app.' : 'Changing the icon needs the newest Pulse update.'}
          </Txt>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  frame: { padding: 6, borderRadius: 30, borderWidth: 2, borderColor: 'transparent' },
  frameOn: { borderColor: '#fff' },
  tick: {
    position: 'absolute', top: 2, right: 2, width: 24, height: 24, borderRadius: 12,
    backgroundColor: colors.pink, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff',
  },
});
