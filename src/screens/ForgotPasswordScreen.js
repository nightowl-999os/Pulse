import React, { useState } from 'react';
import { View, Pressable, ScrollView, StyleSheet } from 'react-native';
import KeyboardAvoid from '../components/KeyboardAvoid';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass from '../components/Glass';
import CodeEntry from '../components/CodeEntry';
import Txt from '../components/Txt';
import { Field, PrimaryButton, ErrorText } from '../components/ui';
import { friendlyError } from '../lib/errors';
import { colors } from '../theme';

// Forgot password: email → 6-digit code → new password → you're in.
export default function ForgotPasswordScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { sendResetCode, verifyResetCode, saveNewPassword, cancelReset, setPendingCode } = useAuth();
  // resume: Pulse was closed while you were reading the code email; carry on from the code box.
  const [stage, setStage] = useState(route.params?.resume ? 'code' : 'email'); // 'email' | 'code' | 'password'
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async () => {
    setError('');
    const e = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(e)) return setError('Enter the email you use for Pulse.');
    setBusy(true);
    try {
      await sendResetCode(e);
      setPendingCode({ kind: 'reset', email: e, at: Date.now() });
      setStage('code');
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setError('');
    if (password.length < 6) return setError('Use a password with at least 6 characters.');
    if (password !== again) return setError('Those passwords don’t match.');
    setBusy(true);
    try {
      await saveNewPassword(password); // you're logged in now; the app moves on by itself
    } catch (err) {
      setError(friendlyError(err));
      setBusy(false);
    }
  };

  const back = async () => {
    setPendingCode(null);
    if (stage !== 'email') await cancelReset();
    navigation.goBack();
  };

  return (
    <Screen animate>
      <ScreenHeader title="Reset password" onBack={back} />
      <KeyboardAvoid>
        <ScrollView contentContainerStyle={[styles.inner, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
          {stage === 'email' ? (
            <>
              <Txt size={16} color={colors.textDim} style={styles.lead}>
                Enter your email and we’ll send you a code to set a new password.
              </Txt>
              <Glass radius={28} style={styles.card}>
                <Field
                  label="Email"
                  placeholder="you@example.com"
                  keyboardType="email-address"
                  autoComplete="email"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                  onSubmitEditing={send}
                  returnKeyType="send"
                />
                <ErrorText>{error}</ErrorText>
                <PrimaryButton title="Send code" onPress={send} loading={busy} style={{ marginTop: 4 }} />
              </Glass>
            </>
          ) : stage === 'code' ? (
            <>
              <Txt size={14} color={colors.textDim} style={styles.lead}>
                If there’s a Pulse account for that email, a code is on its way.
              </Txt>
              <CodeEntry
                email={email.trim()}
                title="Enter your reset code"
                onVerify={async (code) => {
                  await verifyResetCode(email, code);
                  setError('');
                  setStage('password');
                }}
                onResend={() => sendResetCode(email)}
                onBack={() => setStage('email')}
              />
            </>
          ) : (
            <>
              <Txt size={16} color={colors.textDim} style={styles.lead}>Choose a new password for Pulse.</Txt>
              <Glass radius={28} style={styles.card}>
                <Field
                  label="New password"
                  placeholder="At least 6 characters"
                  secureTextEntry={!show}
                  autoComplete="new-password"
                  value={password}
                  onChangeText={setPassword}
                  returnKeyType="next"
                  right={
                    <Pressable onPress={() => setShow((s) => !s)} hitSlop={8} style={{ paddingHorizontal: 16 }}>
                      <Txt weight="bold" size={14} color={colors.accent}>{show ? 'Hide' : 'Show'}</Txt>
                    </Pressable>
                  }
                />
                <Field
                  label="Type it again"
                  placeholder="Same password"
                  secureTextEntry={!show}
                  autoComplete="new-password"
                  value={again}
                  onChangeText={setAgain}
                  onSubmitEditing={save}
                  returnKeyType="done"
                />
                <ErrorText>{error}</ErrorText>
                <PrimaryButton title="Save and log in" onPress={save} loading={busy} style={{ marginTop: 4 }} />
              </Glass>
            </>
          )}
        </ScrollView>
      </KeyboardAvoid>
    </Screen>
  );
}

const styles = StyleSheet.create({
  inner: { padding: 20, gap: 14 },
  lead: { lineHeight: 22, paddingHorizontal: 4 },
  card: { padding: 18, gap: 14 },
});
