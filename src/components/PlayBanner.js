import React, { useEffect, useRef, useState } from 'react';
import { View, Pressable, Animated, Platform, Linking, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Txt from './Txt';
import Icon from './Icon';
import { PLAY_URL, isAppleWeb, isStandaloneWeb } from '../lib/invite';

// Remembers "not now" on this browser for a few days (versioned key, so old data never confuses it).
const KEY = 'pulse:v1:playBannerHiddenUntil';
const SNOOZE_DAYS = 5;

function PlayLogo({ size = 18 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M3.6 2.2 13.4 12l-9.8 9.8c-.4-.2-.6-.6-.6-1.1V3.3c0-.5.2-.9.6-1.1Z" fill="#00D7FE" />
      <Path d="m16.6 8.8-3.2 3.2-9.8-9.8.3-.1c.4-.1.8 0 1.2.2l11.5 6.5Z" fill="#00F076" />
      <Path d="m16.6 15.2-11.5 6.5c-.4.2-.8.3-1.2.2l-.3-.1 9.8-9.8 3.2 3.2Z" fill="#FF3A44" />
      <Path d="m20.5 10.6-3.9-1.8-3.2 3.2 3.2 3.2 3.9-1.8c.9-.5.9-2.3 0-2.8Z" fill="#FFD400" />
    </Svg>
  );
}

// Web version only: "Get Pulse on Google Play" (Android and computers), or on iPhone
// "Add Pulse to your Home Screen" (there's no Play Store there, and that's how iPhones get notifications).
// Hidden inside the app itself and when Pulse is already opened from the home screen.
// variant: 'banner' (dismissable strip) or 'card' (bigger, for the login screen).
export default function PlayBanner({ variant = 'banner', style }) {
  const [show, setShow] = useState(false);
  const appear = useRef(new Animated.Value(0)).current;
  const iphone = isAppleWeb();
  const eligible = Platform.OS === 'web' && !isStandaloneWeb();

  useEffect(() => {
    if (!eligible) return;
    if (variant === 'card') return setShow(true);
    AsyncStorage.getItem(KEY)
      .then((v) => setShow(!v || Number(v) < Date.now()))
      .catch(() => setShow(true));
  }, []);

  useEffect(() => {
    if (show) Animated.spring(appear, { toValue: 1, useNativeDriver: false, speed: 14, bounciness: 6 }).start();
  }, [show]);

  if (!eligible || !show) return null;

  const open = () => Linking.openURL(PLAY_URL).catch(() => {});
  const snooze = () => {
    setShow(false);
    AsyncStorage.setItem(KEY, String(Date.now() + SNOOZE_DAYS * 86400000)).catch(() => {});
  };

  if (iphone) {
    return (
      <Animated.View style={[variant === 'card' ? styles.card : styles.banner, { opacity: appear }, style]}>
        <LinearGradient colors={['#2A1F5C', '#1A1238']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Image source={require('../../assets/pulse-icon.png')} style={styles.icon} contentFit="cover" />
        <View style={{ flex: 1 }}>
          <Txt weight="extrabold" size={14}>Add Pulse to your Home Screen</Txt>
          <Txt size={12} color="rgba(255,255,255,0.75)" style={{ lineHeight: 17 }}>
            Tap <Txt weight="bold" size={12}>Share</Txt> ⬆︎ then <Txt weight="bold" size={12}>Add to Home Screen</Txt>. Open Pulse from there to get notifications.
          </Txt>
        </View>
        {variant !== 'card' ? (
          <Pressable onPress={snooze} hitSlop={10} style={styles.close} accessibilityLabel="Not now">
            <Icon name="close" size={14} color="rgba(255,255,255,0.7)" />
          </Pressable>
        ) : null}
      </Animated.View>
    );
  }

  const icon = <Image source={require('../../assets/pulse-icon.png')} style={styles.icon} contentFit="cover" />;
  const motion = { opacity: appear, transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }] };

  if (variant === 'card') {
    return (
      <Animated.View style={[styles.card, motion, style]}>
        <LinearGradient colors={['rgba(123,92,255,0.28)', 'rgba(255,79,154,0.16)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        {icon}
        <View style={{ flex: 1 }}>
          <Txt weight="extrabold" size={15}>Pulse is better in the app</Txt>
          <Txt size={12} color="rgba(255,255,255,0.7)">Notifications, calls, snaps and your own app icon.</Txt>
        </View>
        <Pressable onPress={open} style={({ pressed }) => [styles.btn, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityLabel="Install Pulse on Google Play">
          <PlayLogo size={16} />
          <Txt weight="extrabold" size={13} color="#fff">Install</Txt>
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.banner, motion, style]}>
      <LinearGradient colors={['#2A1F5C', '#1A1238']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {icon}
      <View style={{ flex: 1 }}>
        <Txt weight="extrabold" size={14}>Install Pulse on Google Play</Txt>
        <Txt size={12} color="rgba(255,255,255,0.7)" numberOfLines={2}>Notifications, calls & more.</Txt>
      </View>
      <Pressable onPress={open} style={({ pressed }) => [styles.btn, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityLabel="Install Pulse on Google Play">
        <PlayLogo size={16} />
        <Txt weight="extrabold" size={13} color="#fff">Install now</Txt>
      </Pressable>
      <Pressable onPress={snooze} hitSlop={10} style={styles.close} accessibilityLabel="Not now">
        <Icon name="close" size={14} color="rgba(255,255,255,0.7)" />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, paddingRight: 34, borderRadius: 20, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 22, overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
  icon: { width: 42, height: 42, borderRadius: 11 },
  btn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 36, borderRadius: 18,
    backgroundColor: '#01875F',
  },
  close: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
