import React, { useEffect, useState } from 'react';
import { Modal, View, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useAuth } from '../context/AuthContext';
import Sheet, { Grabber } from './Sheet';
import Avatar from './Avatar';
import Txt from './Txt';
import Icon from './Icon';
import { Gradient } from './Glass';
import { confirm, notify } from '../lib/dialog';
import { MAX_ACCOUNTS } from '../lib/accounts';
import { colors, gradients } from '../theme';

// Switch between accounts saved on this device, add one, or remove one.
export default function AccountSheet({ visible, onClose }) {
  const insets = useSafeAreaInsets();
  const { session, accounts, reloadAccounts, switchAccount, addAccount, removeAccount } = useAuth();
  const [busy, setBusy] = useState(null);
  const me = session?.user?.id;

  useEffect(() => {
    if (visible) reloadAccounts();
  }, [visible]);

  const pick = async (a) => {
    if (a.id === me) return onClose();
    setBusy(a.id);
    try {
      await switchAccount(a.id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onClose();
    } catch (e) {
      onClose();
      notify('Couldn’t switch', e?.message ?? 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  const add = async () => {
    try {
      await addAccount();
      onClose();
    } catch (e) {
      notify('Can’t add another account', e?.message ?? 'Try again.');
    }
  };

  const remove = async (a) => {
    const ok = await confirm(
      `Remove @${a.username || 'this account'} from this device?`,
      'You’ll need its password and an email code to add it again. The account itself isn’t deleted.',
      { confirmText: 'Remove', destructive: true }
    );
    if (ok) removeAccount(a.id);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingHorizontal: 16, paddingBottom: insets.bottom + 18 }}>
        <Grabber />
        <Txt weight="extrabold" size={21} style={{ marginBottom: 10, paddingHorizontal: 4 }}>Switch account</Txt>
        {accounts.map((a) => {
          const active = a.id === me;
          const loggedOut = !a.refresh_token && !active;
          return (
            <Pressable
              key={a.id}
              onPress={() => (loggedOut ? add() : pick(a))}
              onLongPress={() => !active && remove(a)}
              style={({ pressed }) => [styles.row, active && styles.active, pressed && { backgroundColor: colors.glassPressed }]}
              accessibilityLabel={active ? `@${a.username}, current account` : `Switch to @${a.username}`}
            >
              <Avatar name={a.display_name || a.username} uri={a.avatar_url} userId={a.id} size={48} />
              <View style={{ flex: 1 }}>
                <Txt weight="bold" size={16} numberOfLines={1}>{a.display_name || a.username}</Txt>
                <Txt size={13} color={colors.textDim} numberOfLines={1}>
                  @{a.username}{loggedOut ? ' · logged out, tap to log in' : ''}
                </Txt>
              </View>
              {busy === a.id ? (
                <ActivityIndicator color={colors.pink} />
              ) : active ? (
                <Gradient colors={gradients.primary} style={styles.check}>
                  <Icon name="check" size={14} color="#fff" />
                </Gradient>
              ) : (
                <Pressable onPress={() => remove(a)} hitSlop={10} style={styles.x} accessibilityLabel={`Remove @${a.username} from this device`}>
                  <Icon name="close" size={14} color={colors.textDim} />
                </Pressable>
              )}
            </Pressable>
          );
        })}
        {accounts.length < MAX_ACCOUNTS ? (
          <Pressable onPress={add} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.glassPressed }]}>
            <View style={styles.plus}><Icon name="plus" size={22} color={colors.text} /></View>
            <View style={{ flex: 1 }}>
              <Txt weight="bold" size={16}>Add account</Txt>
              <Txt size={13} color={colors.textDim}>Log in or create another account</Txt>
            </View>
          </Pressable>
        ) : null}
        <Txt size={12} color={colors.textFaint} style={{ textAlign: 'center', marginTop: 8 }}>
          Notifications come for the account you’re using.
        </Txt>
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 18 },
  active: { backgroundColor: 'rgba(255,255,255,0.07)' },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  x: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.glassStrong },
  plus: {
    width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.3)',
  },
});
