import React, { useEffect, useState } from 'react';
import { View, ScrollView, Pressable, ActivityIndicator, Linking, StyleSheet } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useAura } from '../context/AuraContext';
import {
  updateProfile, uploadAvatar, changeUsername, normalizeUsername, usernameProblem, usernameAvailable, USERNAME_COOLDOWN_DAYS,
} from '../lib/api';
import { dateTimeLabel } from '../lib/format';
import { friendlyError } from '../lib/errors';
import { notify, confirm } from '../lib/dialog';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass, { Gradient } from '../components/Glass';
import GradientText from '../components/GradientText';
import Avatar from '../components/Avatar';
import NameBadge from '../components/NameBadge';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import OptionsSheet from '../components/OptionsSheet';
import { saveAvatar } from '../lib/avatar';
import { Field, PrimaryButton, TextButton } from '../components/ui';
import { LINKS } from '../config';
import { colors, gradients } from '../theme';

function Row({ icon, label, tint, onPress, last }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && { backgroundColor: colors.glassPressed }]}
    >
      <Gradient colors={tint} style={styles.rowIcon}>
        <Icon name={icon} size={17} color="#fff" />
      </Gradient>
      <Txt weight="semibold" size={16} style={{ flex: 1 }}>{label}</Txt>
      <Icon name="chevron" size={18} color={colors.textDim} />
    </Pressable>
  );
}

export default function ProfileScreen({ navigation }) {
  const { session, profile, refreshProfile, signOut } = useAuth();
  const { isAura } = useAura();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const changed = name.trim() && name.trim() !== profile?.display_name;

  // ---------- username ----------
  const [username, setUsername] = useState(profile?.username ?? '');
  const [check, setCheck] = useState({ state: 'idle', text: '' });
  const [savingUsername, setSavingUsername] = useState(false);
  const wanted = normalizeUsername(username);
  const nextChange = profile?.username_changed_at
    ? new Date(new Date(profile.username_changed_at).getTime() + USERNAME_COOLDOWN_DAYS * 86400000)
    : null;
  const locked = nextChange && nextChange.getTime() > Date.now();

  useEffect(() => {
    if (!wanted || wanted === profile?.username) return setCheck({ state: 'idle', text: '' });
    const problem = usernameProblem(wanted);
    if (problem) return setCheck({ state: 'bad', text: problem });
    setCheck({ state: 'checking', text: 'Checking…' });
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const ok = await usernameAvailable(wanted);
        if (alive) setCheck(ok ? { state: 'ok', text: `@${wanted} is available` } : { state: 'bad', text: `@${wanted} is taken or reserved` });
      } catch {
        if (alive) setCheck({ state: 'idle', text: '' });
      }
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [wanted, profile?.username]);

  const saveUsername = async () => {
    const ok = await confirm(
      `Change to @${wanted}?`,
      `People will find you as @${wanted}. Your old username @${profile?.username} becomes free for others, and you can’t change it again for ${USERNAME_COOLDOWN_DAYS} days.`,
      { confirmText: 'Change username' }
    );
    if (!ok) return;
    setSavingUsername(true);
    try {
      await changeUsername(wanted);
      await refreshProfile();
      notify('Username changed', `You’re now @${wanted}.`);
    } catch (e) {
      notify('Username not changed', friendlyError(e));
    } finally {
      setSavingUsername(false);
    }
  };

  const [photoMenu, setPhotoMenu] = useState(false);

  // Switch your picture back to your avatar (after using a photo).
  const useAvatar = async () => {
    setPhotoMenu(false);
    setUploading(true);
    try {
      await saveAvatar(session.user.id, profile.avatar_config);
      await refreshProfile();
    } catch (e) {
      notify('Couldn’t switch to your avatar', friendlyError(e));
    } finally {
      setUploading(false);
    }
  };

  const changePhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (res.canceled || !res.assets?.length) return;
    setUploading(true);
    try {
      const url = await uploadAvatar(session.user.id, res.assets[0].uri, res.assets[0].mimeType ?? 'image/jpeg');
      await updateProfile(session.user.id, { avatar_url: url });
      await refreshProfile();
    } catch (e) {
      notify('Photo not updated', friendlyError(e));
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await updateProfile(session.user.id, { display_name: name.trim() });
      await refreshProfile();
    } catch (e) {
      notify('Name not saved', friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  const confirmLogout = async () => {
    const ok = await confirm('Log out?', 'You can log back in any time.', { confirmText: 'Log out', destructive: true });
    if (ok) signOut();
  };

  return (
    <Screen>
      <ScreenHeader title="Profile" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 30, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <Pressable onPress={() => setPhotoMenu(true)} disabled={uploading} accessibilityLabel="Change profile picture">
            <Avatar name={profile?.display_name ?? ''} uri={profile?.avatar_url} size={116} ring aura={isAura} />
            <Gradient colors={gradients.primary} style={styles.editBadge}>
              {uploading ? <ActivityIndicator color="#fff" size="small" /> : <Txt weight="extrabold" size={12} color="#fff">Edit</Txt>}
            </Gradient>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}>
            <GradientText weight="extrabold" size={28} style={{ lineHeight: 36 }}>{profile?.display_name}</GradientText>
            <NameBadge badge={profile?.badge} aura={isAura} auraBadge={isAura ? profile?.aura_badge ?? null : null} size={22} />
          </View>
          <Txt size={15} color={colors.textDim}>@{profile?.username}</Txt>
          <Pressable onPress={() => navigation.navigate('AvatarMaker')} style={({ pressed }) => [{ marginTop: 12 }, pressed && { transform: [{ scale: 0.97 }] }]}>
            <Gradient colors={gradients.primary} horizontal style={styles.avatarBtn}>
              <Txt weight="bold" size={14} color="#fff">{profile?.avatar_config ? 'Edit your avatar' : 'Create your avatar'}</Txt>
            </Gradient>
          </Pressable>
        </View>

        <Pressable onPress={() => navigation.navigate('Settings')} style={({ pressed }) => [styles.settingsLink, pressed && { opacity: 0.8 }]}>
          <Icon name="gear" size={18} color={colors.text} />
          <Txt weight="bold" size={14}>Settings, themes & app icon</Txt>
          <Icon name="chevron" size={16} color={colors.textDim} />
        </Pressable>

        <Glass radius={24} style={{ padding: 16, gap: 12 }}>
          <Field label="Display name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={40} />
          <PrimaryButton title="Save name" onPress={save} loading={saving} disabled={!changed} />
        </Glass>

        <Glass radius={24} style={{ padding: 16, gap: 12 }}>
          <Field
            label="Username"
            value={username}
            onChangeText={setUsername}
            maxLength={21}
            editable={!locked}
            hint={
              locked
                ? `You can change it again on ${dateTimeLabel(nextChange)}.`
                : check.text || `This is how people find you. You can change it once every ${USERNAME_COOLDOWN_DAYS} days.`
            }
            hintColor={check.state === 'ok' ? colors.online : check.state === 'bad' ? colors.danger : colors.textDim}
          />
          <PrimaryButton
            title="Change username"
            onPress={saveUsername}
            loading={savingUsername}
            disabled={locked || check.state !== 'ok'}
          />
        </Glass>

        <Glass radius={24} highlight={false}>
          <Row icon="chat" label="Notifications" tint={gradients.mint} onPress={() => Linking.openSettings()} />
          <Row icon="block" label="Blocked people" tint={gradients.danger} onPress={() => navigation.navigate('Blocked')} />
          <Row icon="flag" label="Community rules" tint={gradients.snap} onPress={() => Linking.openURL(LINKS.terms)} />
          <Row icon="copy" label="Privacy policy" tint={gradients.cool} onPress={() => Linking.openURL(LINKS.privacy)} last />
        </Glass>

        <Glass radius={24} style={{ padding: 16, gap: 4 }}>
          <Txt weight="semibold" size={13} color={colors.textDim}>Signed in as</Txt>
          <Txt size={16}>{session.user.email}</Txt>
        </Glass>

        <TextButton title="Log out" color={colors.text} onPress={confirmLogout} />
        <TextButton title="Delete account" color={colors.danger} onPress={() => navigation.navigate('DeleteAccount')} style={{ paddingTop: 0 }} />
      </ScrollView>
      <OptionsSheet
        visible={photoMenu}
        title="Profile picture"
        onClose={() => setPhotoMenu(false)}
        options={[
          { icon: 'sticker', label: profile?.avatar_config ? 'Edit your avatar' : 'Create an avatar', onPress: () => { setPhotoMenu(false); navigation.navigate('AvatarMaker'); } },
          ...(profile?.avatar_config && !String(profile?.avatar_url ?? '').endsWith('.svg')
            ? [{ icon: 'sticker', label: 'Use my avatar as my picture', onPress: useAvatar }]
            : []),
          { icon: 'camera', label: 'Choose a photo', onPress: () => { setPhotoMenu(false); changePhoto(); } },
        ]}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', marginVertical: 6 },
  settingsLink: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 999,
    backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder,
  },
  avatarBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 11, borderRadius: 999 },
  editBadge: {
    position: 'absolute', right: 0, bottom: 6, minWidth: 46, height: 30, borderRadius: 15, paddingHorizontal: 10,
    alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.gap,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  rowIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
