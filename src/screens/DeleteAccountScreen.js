import React, { useState } from 'react';
import { View, ScrollView, KeyboardAvoidingView } from 'react-native';
import KeyboardAvoid from '../components/KeyboardAvoid';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useAura } from '../context/AuraContext';
import { deleteAccount } from '../lib/api';
import * as outbox from '../lib/outbox';
import { friendlyError } from '../lib/errors';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass from '../components/Glass';
import Txt from '../components/Txt';
import { Field, PrimaryButton, ErrorText } from '../components/ui';
import { colors, gradients } from '../theme';

const WHAT_GOES = [
  'Your profile, username and profile photo',
  'Every message, photo, video and snap you’ve sent',
  'Your chats, reactions and block list',
];

export default function DeleteAccountScreen({ navigation }) {
  const { isAura } = useAura();
  const { profile, signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = confirm.trim().toUpperCase() === 'DELETE';

  const run = async () => {
    setError('');
    setBusy(true);
    try {
      await deleteAccount();
      await outbox.clearAll();
      await signOut();
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ScreenHeader onBack={() => navigation.goBack()} />
      <KeyboardAvoid>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30, gap: 16 }} keyboardShouldPersistTaps="handled">
          <Txt weight="extrabold" size={30} style={{ letterSpacing: -0.8, lineHeight: 38 }}>Delete your account</Txt>
          <Txt size={16} color={colors.textDim}>
            This permanently deletes @{profile?.username}. It can’t be undone, and your username becomes available to others.
          </Txt>

          <Glass radius={24} style={{ padding: 18, gap: 10 }}>
            <Txt weight="bold" size={15}>What gets deleted</Txt>
            {WHAT_GOES.map((t) => (
              <View key={t} style={{ flexDirection: 'row', gap: 10 }}>
                <Txt weight="bold" size={15} color={colors.danger}>✕</Txt>
                <Txt size={15} color={colors.textDim} style={{ flex: 1 }}>{t}</Txt>
              </View>
            ))}
            <Txt size={13} color={colors.textFaint} style={{ marginTop: 4 }}>
              Reports you filed or that were filed about you are kept for safety reviews, without your account attached.
            </Txt>
          </Glass>

          {isAura ? (
            <Glass radius={20} style={{ padding: 14 }}>
              <Txt size={14} color="#E9E2FF">
                ✦ You have Pulse Aura. Deleting your account doesn’t stop the Google Play subscription, so cancel it first in Google Play → Payments & subscriptions → Subscriptions.
              </Txt>
            </Glass>
          ) : null}

          <Field label="Type DELETE to confirm" placeholder="DELETE" autoCapitalize="characters" value={confirm} onChangeText={setConfirm} />
          <ErrorText>{error}</ErrorText>
          <PrimaryButton title="Delete my account" onPress={run} loading={busy} disabled={!ready} gradient={gradients.danger} />
        </ScrollView>
      </KeyboardAvoid>
    </Screen>
  );
}
