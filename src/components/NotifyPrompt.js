import React, { useEffect, useState } from 'react';
import { View, Pressable, ActivityIndicator, AppState, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import Txt from './Txt';
import Icon from './Icon';
import { notificationStatus, turnOnNotifications, openPhoneSettings, blockedHelp } from '../lib/notifyPermission';
import { confirm, notify } from '../lib/dialog';
import { colors } from '../theme';

const SNOOZE_KEY = 'pulse:v1:notifyPromptHiddenUntil';
const ASKED_KEY = 'pulse:v1:notifyPopupShown';
const SNOOZE_DAYS = 3;

// Turn notifications on from inside Pulse: no digging through phone settings.
// Returns the new status.
export async function askForNotifications() {
  const s = await turnOnNotifications();
  if (s === 'on') {
    notify('Notifications on 🔔', 'You’ll get a ping for new messages, calls and syncs.');
  } else if (s === 'blocked') {
    const go = await confirm('Notifications are turned off', blockedHelp, { confirmText: 'Open settings' });
    if (go) openPhoneSettings();
  }
  return s;
}

// The card at the top of the chat list (phones and web), plus a one-time friendly pop-up.
export default function NotifyPrompt({ style }) {
  const [status, setStatus] = useState(null);
  const [hidden, setHidden] = useState(true);
  const [busy, setBusy] = useState(false);

  const refresh = () => notificationStatus().then(setStatus).catch(() => {});

  useEffect(() => {
    refresh();
    AsyncStorage.getItem(SNOOZE_KEY).then((v) => setHidden(!!v && Number(v) > Date.now())).catch(() => setHidden(false));
    // Coming back from the phone's settings: check again.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, []);

  // The very first time: a friendly pop-up explaining why, then the system's own box.
  useEffect(() => {
    if (status !== 'off') return;
    let alive = true;
    AsyncStorage.getItem(ASKED_KEY).then(async (shown) => {
      if (shown || !alive) return;
      await AsyncStorage.setItem(ASKED_KEY, '1').catch(() => {});
      await new Promise((r) => setTimeout(r, 1200));
      if (!alive) return;
      const yes = await confirm(
        'Turn on notifications? 🔔',
        'Know when friends message you, call you, or sync with you, even when Pulse is closed.',
        { confirmText: 'Turn on', cancelText: 'Not now', icon: 'bell' }
      );
      if (yes && alive) setStatus(await askForNotifications());
    }).catch(() => {});
    return () => {
      alive = false;
    };
  }, [status]);

  if (hidden || (status !== 'off' && status !== 'blocked')) return null;

  const turnOn = async () => {
    setBusy(true);
    try {
      setStatus(await askForNotifications());
    } catch (e) {
      notify('Couldn’t turn on notifications', e?.message ?? 'Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  const later = () => {
    setHidden(true);
    AsyncStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 86400000)).catch(() => {});
  };

  const blocked = status === 'blocked';
  return (
    <View style={[styles.card, style]}>
      <LinearGradient colors={['rgba(75,240,176,0.22)', 'rgba(123,92,255,0.22)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['#4BF0B0', '#36A9FF']} style={styles.bell}>
        <Icon name={blocked ? 'belloff' : 'bell'} size={20} color="#fff" />
      </LinearGradient>
      <View style={{ flex: 1 }}>
        <Txt weight="extrabold" size={14}>{blocked ? 'Notifications are off' : 'Turn on notifications'}</Txt>
        <Txt size={12} color={colors.textDim}>
          {blocked ? 'You’ll miss messages and calls. Tap Fix to turn them back on.' : 'Get a ping for messages and calls, even when Pulse is closed.'}
        </Txt>
      </View>
      <Pressable onPress={turnOn} disabled={busy} style={({ pressed }) => [styles.btn, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityLabel="Turn on notifications">
        {busy ? <ActivityIndicator color="#0B0820" size="small" /> : <Txt weight="extrabold" size={13} color="#0B0820">{blocked ? 'Fix' : 'Turn on'}</Txt>}
      </Pressable>
      <Pressable onPress={later} hitSlop={10} style={styles.close} accessibilityLabel="Not now">
        <Icon name="close" size={14} color="rgba(255,255,255,0.7)" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, paddingRight: 34, borderRadius: 20, overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
  bell: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  btn: { paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: '#4BF0B0', alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
