import React, { useEffect, useState } from 'react';
import { View, ScrollView, Pressable, Switch, Linking, Platform, AppState, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { useAuth } from '../context/AuthContext';
import { useAppTheme } from '../context/ThemeContext';
import { useAura } from '../context/AuraContext';
import { LinearGradient } from 'expo-linear-gradient';
import { AURA_COLORS } from '../lib/aura';
import { dateTimeLabel } from '../lib/format';
import { notificationStatus, turnOffWebNotifications, openPhoneSettings } from '../lib/notifyPermission';
import { askForNotifications } from '../components/NotifyPrompt';
import { confirm, notify } from '../lib/dialog';
import { myNotifySettings, setNotifySettings } from '../lib/api';
import { friendlyError } from '../lib/errors';
import { LINKS, SITE_URL } from '../config';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Avatar from '../components/Avatar';
import NameBadge from '../components/NameBadge';
import AccountSheet from '../components/AccountSheet';
import { CloseFriendsSheet } from '../components/AudiencePicker';
import { useSyncs } from '../hooks/useSyncs';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import { Gradient } from '../components/Glass';
import { colors, gradients, findAppTheme } from '../theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavStyle } from '../context/NavStyleContext';

const VIEW_ONCE_KEY = 'pulse.viewonce.v1';

const SUPPORT_EMAIL = 'fasholajr@gmail.com';

function Section({ title, children }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt weight="bold" size={13} color={colors.textDim} style={{ paddingHorizontal: 6 }}>{title.toUpperCase()}</Txt>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Row({ icon, tint = gradients.primary, label, value, onPress, danger, last }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, !last && styles.divider, pressed && { backgroundColor: colors.glassPressed }]} accessibilityLabel={label}>
      <Gradient colors={danger ? gradients.danger : tint} style={styles.rowIcon}>
        <Icon name={icon} size={17} color="#fff" />
      </Gradient>
      <Txt weight="semibold" size={15} color={danger ? colors.danger : colors.text} style={{ flex: 1 }}>{label}</Txt>
      {value ? <Txt size={13} color={colors.textDim} numberOfLines={1} style={{ maxWidth: 140 }}>{value}</Txt> : null}
      {!danger ? <Icon name="chevron" size={16} color={colors.textDim} /> : null}
    </Pressable>
  );
}

// A setting you switch on or off right in the list.
function ToggleRow({ icon, tint = gradients.primary, label, sub, value, onChange, last, disabled }) {
  return (
    <View style={[styles.row, !last && styles.divider, disabled && { opacity: 0.5 }]}>
      <Gradient colors={tint} style={styles.rowIcon}>
        <Icon name={icon} size={17} color="#fff" />
      </Gradient>
      <View style={{ flex: 1 }}>
        <Txt weight="semibold" size={15}>{label}</Txt>
        {sub ? <Txt size={12} color={colors.textDim}>{sub}</Txt> : null}
      </View>
      <Switch
        value={!!value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ false: 'rgba(255,255,255,0.18)', true: '#9C8CFF' }}
        thumbColor={value ? '#FFFFFF' : '#CFCBE6'}
        accessibilityLabel={label}
      />
    </View>
  );
}

// A setting with a few buttons you tap, always visible (no hidden menus).
function ChoiceRow({ icon, tint = gradients.primary, label, sub, options, value, onChange, last }) {
  return (
    <View style={[styles.row, !last && styles.divider, { flexWrap: 'wrap' }]}>
      <Gradient colors={tint} style={styles.rowIcon}>
        <Icon name={icon} size={17} color="#fff" />
      </Gradient>
      <View style={{ flex: 1, minWidth: 120 }}>
        <Txt weight="semibold" size={15}>{label}</Txt>
        {sub ? <Txt size={12} color={colors.textDim}>{sub}</Txt> : null}
      </View>
      <View style={styles.seg}>
        {options.map((o) => (
          <Pressable
            key={o.id}
            onPress={() => onChange(o.id)}
            style={[styles.segBtn, value === o.id && styles.segOn]}
            accessibilityLabel={label + ': ' + o.label}
          >
            <Txt weight="semibold" size={12} color={value === o.id ? '#fff' : colors.textDim}>{o.label}</Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function SettingsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { profile, signOut, accounts } = useAuth();
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const syncs = useSyncs(closeOpen ? profile?.id : null);
  const { themeKey } = useAppTheme();
  const { isAura, auraUntil, ghost } = useAura();
  const { navStyle, setNavStyle } = useNavStyle();
  // Notifications (phone and web): turned on from right here, no digging through settings.
  const [notif, setNotif] = useState(null);
  // How message notifications look: with or without the message, and with a Reply button or not.
  const [notifyPrefs, setNotifyPrefs] = useState({ show_preview: true, quick_reply: true });
  const [viewOnce, setViewOnce] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(VIEW_ONCE_KEY).then((v) => setViewOnce(v === '1')).catch(() => {});
  }, []);
  const changeViewOnce = (on) => {
    setViewOnce(on);
    AsyncStorage.setItem(VIEW_ONCE_KEY, on ? '1' : '0').catch(() => {});
  };
  useEffect(() => {
    myNotifySettings().then(setNotifyPrefs).catch(() => {});
  }, []);
  const changeNotify = async (key, value) => {
    const before = notifyPrefs;
    setNotifyPrefs((p) => ({ ...p, [key]: value }));
    try {
      await setNotifySettings({ [key]: value });
    } catch (e) {
      setNotifyPrefs(before);
      notify('Couldn’t save that', friendlyError(e));
    }
  };
  useEffect(() => {
    const check = () => notificationStatus().then(setNotif).catch(() => {});
    check();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && check());
    return () => sub.remove();
  }, []);
  const NOTIF_LABEL = { on: 'On', off: 'Off', blocked: 'Off', iphone: 'Add to Home Screen', unsupported: 'Not available', 'not-ready': 'Coming soon' };
  const tapNotifications = async () => {
    if (notif === 'off' || notif === 'blocked') return setNotif(await askForNotifications());
    if (notif === 'on') {
      if (Platform.OS === 'web') {
        const ok = await confirm('Turn off notifications?', 'This browser will stop getting Pulse notifications.', { confirmText: 'Turn off' });
        if (ok) setNotif(await turnOffWebNotifications());
        return;
      }
      return openPhoneSettings(); // choose sounds, or turn off, in the phone's settings
    }
    if (notif === 'iphone') return notify('Add Pulse to your Home Screen', 'On iPhone, tap Share → Add to Home Screen, open Pulse from there, then turn notifications on.');
    if (notif === 'unsupported') return notify('Not available here', Platform.OS === 'web' ? 'This browser can’t show notifications. Try Chrome, Edge or Firefox, or get the Pulse app.' : 'Notifications need the Pulse app from Google Play.');
    if (notif === 'not-ready') return notify('Almost here', 'Notifications are being set up. Check back soon.');
  };
  const ghostCount = [ghost.ghost_receipts, ghost.ghost_typing, ghost.ghost_online].filter(Boolean).length;
  const theme = findAppTheme(themeKey);
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const open = (url) => Linking.openURL(url).catch(() => {});

  const logout = async () => {
    const other = accounts.find((a) => a.id !== profile?.id && a.refresh_token);
    const ok = await confirm(
      `Log out of @${profile?.username ?? 'this account'}?`,
      other
        ? `You’ll switch to @${other.username}. Logging back in to this account needs its password and an email code.`
        : 'You’ll need your password and an email code to log back in.',
      { confirmText: 'Log out' }
    );
    if (ok) signOut();
  };

  return (
    <Screen>
      <ScreenHeader title="Settings" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 18 }}>
        {/* You */}
        <Pressable onPress={() => navigation.navigate('Profile')} style={({ pressed }) => [styles.card, styles.me, pressed && { backgroundColor: colors.glassPressed }]}>
          <Avatar name={profile?.display_name ?? ''} uri={profile?.avatar_url} size={58} ring aura={isAura} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Txt weight="extrabold" size={18} numberOfLines={1} style={{ flexShrink: 1 }}>{profile?.display_name}</Txt>
              <NameBadge badge={profile?.badge} aura={isAura} auraBadge={isAura ? profile?.aura_badge ?? null : null} size={15} />
            </View>
            <Txt size={13} color={colors.textDim}>@{profile?.username} · Edit profile</Txt>
          </View>
          <Icon name="chevron" size={18} color={colors.textDim} />
        </Pressable>

        {/* Pulse Aura */}
        <Pressable onPress={() => navigation.navigate('Aura')} style={({ pressed }) => [pressed && { transform: [{ scale: 0.985 }] }]} accessibilityLabel="Pulse Aura">
          <LinearGradient colors={['#2A1F5C', '#140E33']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.aura}>
            <LinearGradient colors={['rgba(124,245,255,0.28)', 'rgba(255,122,217,0.22)', 'rgba(255,211,110,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <LinearGradient colors={AURA_COLORS.slice(0, 4)} style={styles.auraOrb}>
              <Txt weight="extrabold" size={20} color="#fff">✦</Txt>
            </LinearGradient>
            <View style={{ flex: 1 }}>
              <Txt weight="extrabold" size={17}>Pulse Aura</Txt>
              <Txt size={13} color={colors.textDim}>
                {isAura ? `You’re glowing ✦ ${new Date(auraUntil).getFullYear() > 2900 ? 'for life' : `until ${dateTimeLabel(auraUntil)}`}` : 'Effects, ghost mode, scheduled messages & more'}
              </Txt>
            </View>
            <Icon name="chevron" size={18} color="#E9E2FF" />
          </LinearGradient>
        </Pressable>

        <Section title="Account">
          <Row icon="user" label="Profile, name & username" onPress={() => navigation.navigate('Profile')} />
          <Row icon="sticker" label={profile?.avatar_config ? 'Edit your avatar' : 'Create your avatar'} tint={gradients.snap} onPress={() => navigation.navigate('AvatarMaker')} />
          <Row icon="sync" label="Syncs" tint={gradients.mint} onPress={() => navigation.navigate('Syncs')} />
          <Row icon="people" label="Switch account" tint={gradients.cool} value={accounts.length > 1 ? `${accounts.length} accounts` : 'Add one'} onPress={() => setAccountsOpen(true)} last />
        </Section>

        <Section title="Appearance">
          <Row icon="palette" label="App theme" value={`${theme.emoji} ${theme.name}`} onPress={() => navigation.navigate('AppTheme')} />
          {Platform.OS !== 'web' ? (
            <Row icon="pulse" label="App icon" tint={gradients.cool} onPress={() => navigation.navigate('AppIcon')} />
          ) : null}
          <ChoiceRow
            icon="apps"
            tint={gradients.mint}
            label="Navigation style"
            sub="Auto uses a bottom bar on phones and a side rail on tablets"
            options={[{ id: 'auto', label: 'Auto' }, { id: 'bar', label: 'Bar' }, { id: 'rail', label: 'Rail' }]}
            value={navStyle}
            onChange={setNavStyle}
          />
          <Row
            icon="sparkle"
            label="Chat themes"
            tint={gradients.snap}
            value="In each chat"
            onPress={() => notify('Chat themes', 'Open any chat and tap ⋯ → Chat theme. Everyone in that chat sees the theme you pick.')}
            last
          />
        </Section>

        <Section title="Privacy & safety">
          <Row
            icon="ghost"
            label="Ghost mode"
            tint={AURA_COLORS.slice(0, 3)}
            value={isAura ? (ghostCount ? `${ghostCount} on` : 'Off') : '✦ Aura'}
            onPress={() => navigation.navigate('Aura')}
          />
          <Row icon="star" label="Close friends" tint={['#FFD873', '#1FBF7F']} value="For moments" onPress={() => setCloseOpen(true)} />
          <ToggleRow
            icon="eye"
            tint={gradients.cool}
            label="View-once profile"
            sub="After you open someone’s card once, the extra details stay hidden on this phone"
            value={viewOnce}
            onChange={changeViewOnce}
          />
          <Row icon="block" label="Blocked people" tint={gradients.danger} onPress={() => navigation.navigate('Blocked')} />
          <Row icon="shield" label="Child safety standards" tint={gradients.cool} onPress={() => open(`${SITE_URL}/child-safety.html`)} />
          <Row icon="flag" label="Community rules" tint={gradients.snap} onPress={() => open(LINKS.terms)} last />
        </Section>

        <Section title="Notifications">
          <Row icon={notif === 'on' ? 'bell' : 'belloff'} label="Notifications" tint={gradients.mint} value={NOTIF_LABEL[notif] ?? '…'} onPress={tapNotifications} />
          <ToggleRow
            icon="eye"
            tint={gradients.cool}
            label="Show message preview"
            sub={notifyPrefs.show_preview ? 'Notifications show who sent it and what they said' : 'Notifications just say “New message”'}
            value={notifyPrefs.show_preview}
            onChange={(v) => changeNotify('show_preview', v)}
          />
          <ToggleRow
            icon="reply"
            tint={gradients.primary}
            label="Reply from notification"
            sub={Platform.OS === 'web' ? 'Works in the Pulse app for Android' : 'Reply and Mark as read buttons on message notifications'}
            value={notifyPrefs.quick_reply}
            onChange={(v) => changeNotify('quick_reply', v)}
            last
          />
        </Section>
        <Txt size={12} color={colors.textFaint} style={{ marginTop: -10, paddingHorizontal: 6 }}>
          To mute one chat, open it and tap ⋯ → Mute notifications. These settings apply on all your devices.
        </Txt>

        <Section title="Help & about">
          <Row icon="mail" label="Contact support" tint={gradients.cool} onPress={() => open(`mailto:${SUPPORT_EMAIL}?subject=Pulse%20support`)} />
          <Row icon="doc" label="Privacy policy" tint={gradients.primary} onPress={() => open(LINKS.privacy)} />
          <Row icon="doc" label="Terms of service" tint={gradients.primary} onPress={() => open(LINKS.terms)} />
          <Row icon="info" label="Version" tint={gradients.mint} value={`Pulse ${version}`} onPress={() => {}} last />
        </Section>

        <Section title="Account actions">
          <Row icon="logout" label="Log out" onPress={logout} danger />
          <Row icon="trash" label="Delete account" onPress={() => navigation.navigate('DeleteAccount')} danger last />
        </Section>

        <Txt size={11} color={colors.textFaint} style={{ textAlign: 'center', lineHeight: 17 }}>
          Made by Rivux Labs.{'\n'}Avatars: “Avataaars” by Pablo Stanley and “Adventurer” by Lisa Wischofsky (CC BY 4.0), via DiceBear.
        </Txt>
      </ScrollView>
      <AccountSheet visible={accountsOpen} onClose={() => setAccountsOpen(false)} />
      <CloseFriendsSheet visible={closeOpen} people={syncs.loading ? null : syncs.synced} onClose={() => setCloseOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder, overflow: 'hidden' },
  me: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  aura: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 22, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(233,226,255,0.35)',
  },
  auraOrb: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13 },
  divider: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.07)' },
  rowIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 12, padding: 3, gap: 2 },
  segBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9 },
  segOn: { backgroundColor: '#7B5CFF' },
});
