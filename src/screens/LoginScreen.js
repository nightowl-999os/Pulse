import React, { useEffect, useRef, useState } from 'react';
import { View, Pressable, ScrollView, Animated, Easing, AccessibilityInfo, ActivityIndicator, StyleSheet } from 'react-native';
import KeyboardAvoid from '../components/KeyboardAvoid';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import Screen from '../components/Screen';
import Glass from '../components/Glass';
import CodeEntry from '../components/CodeEntry';
import GradientText from '../components/GradientText';
import InviteWelcome from '../components/InviteWelcome';
import PlayBanner from '../components/PlayBanner';
import Txt from '../components/Txt';
import Avatar from '../components/Avatar';
import { Field, PrimaryButton, ErrorText } from '../components/ui';
import { friendlyError } from '../lib/errors';
import { colors } from '../theme';

const RING_COLORS = [colors.violet, colors.pink, colors.cyan];

// Colored rings ripple out from the wordmark like a heartbeat.
function PulseMark() {
  const rings = [useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current];

  useEffect(() => {
    let loops = [];
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return;
      loops = rings.map((v, i) =>
        Animated.loop(
          Animated.sequence([
            Animated.delay(i * 700),
            Animated.timing(v, { toValue: 1, duration: 2100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
            Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
          ])
        )
      );
      loops.forEach((l) => l.start());
    });
    return () => loops.forEach((l) => l.stop());
  }, []);

  return (
    <View style={styles.markWrap}>
      {rings.map((v, i) => (
        <Animated.View
          key={i}
          style={[
            styles.ring,
            {
              borderColor: RING_COLORS[i],
              opacity: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.7, 0] }),
              transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1.7] }) }],
            },
          ]}
        />
      ))}
      <GradientText weight="extrabold" size={64} style={styles.wordmark}>pulse</GradientText>
    </View>
  );
}

export default function LoginScreen({ navigation }) {
  const {
    signIn, verifyLoginCode, sendLoginCode, cancelLogin, accounts, switchAccount, addingAccount, cancelAddAccount,
    pendingCode, verifySignupCode, resendSignupCode,
  } = useAuth();
  const [switching, setSwitching] = useState(null);
  // Accounts saved on this device that are still logged in: one tap to continue.
  const saved = addingAccount ? [] : accounts.filter((a) => a.refresh_token);
  const continueAs = async (a) => {
    setSwitching(a.id);
    try {
      await switchAccount(a.id, { saveCurrent: false });
    } catch (e) {
      setEmail(a.email);
      setError(e?.message ?? 'Log in again.');
    } finally {
      setSwitching(null);
    }
  };
  // Waiting for an emailed code (saved on the phone, so it survives Pulse being closed).
  const codeFor = pendingCode && pendingCode.kind !== 'reset' ? pendingCode.email : null;
  // Pulse was closed during "Forgot password": go straight back to the reset code box.
  const resumedReset = useRef(false);
  useEffect(() => {
    if (pendingCode?.kind !== 'reset' || resumedReset.current || !navigation.isFocused()) return;
    resumedReset.current = true;
    navigation.navigate('ForgotPassword', { email: pendingCode.email, resume: true });
  }, [pendingCode?.kind]);
  const signupCode = pendingCode?.kind === 'signup';
  const [codeNote, setCodeNote] = useState('');
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (!email.trim() || !password) return setError('Enter your email and password.');
    setLoading(true);
    try {
      const { confirmSignup } = await signIn(email, password);
      setCodeNote(confirmSignup ? 'You signed up but never confirmed your email. We just sent you a new code to finish.' : '');
      setLoading(false);
    } catch (e) {
      setError(friendlyError(e));
      setLoading(false);
    }
  };

  return (
    <Screen animate>
      <KeyboardAvoid>
        <ScrollView
          contentContainerStyle={[styles.inner, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
        >
          {addingAccount && !codeFor ? (
            <Pressable onPress={cancelAddAccount} hitSlop={10} style={styles.cancelAdd} accessibilityLabel="Cancel adding an account">
              <Txt weight="bold" size={15} color={colors.accent}>‹ Back to your account</Txt>
            </Pressable>
          ) : null}
          <PulseMark />
          <Txt size={18} color={colors.textDim} style={styles.tag}>
            Talk in real time. Send snaps that vanish after one look.
          </Txt>
          {!codeFor ? <InviteWelcome onCreate={() => navigation.navigate('Signup')} style={{ marginBottom: 14 }} /> : null}
          {addingAccount && !codeFor ? (
            <Txt weight="bold" size={16} style={{ textAlign: 'center', marginBottom: 12 }}>Add another account</Txt>
          ) : null}

          {!codeFor && saved.length ? (
            <Glass radius={24} style={{ padding: 8, marginBottom: 14 }}>
              <Txt weight="bold" size={13} color={colors.textDim} style={{ paddingHorizontal: 8, paddingTop: 4, paddingBottom: 6 }}>CONTINUE AS</Txt>
              {saved.map((a) => (
                <Pressable
                  key={a.id}
                  onPress={() => continueAs(a)}
                  style={({ pressed }) => [styles.savedRow, pressed && { backgroundColor: colors.glassPressed }]}
                  accessibilityLabel={`Continue as @${a.username}`}
                >
                  <Avatar name={a.display_name || a.username} uri={a.avatar_url} size={42} />
                  <View style={{ flex: 1 }}>
                    <Txt weight="bold" size={15} numberOfLines={1}>{a.display_name || a.username}</Txt>
                    <Txt size={13} color={colors.textDim} numberOfLines={1}>@{a.username}</Txt>
                  </View>
                  {switching === a.id ? <ActivityIndicator color={colors.pink} /> : <Txt weight="bold" size={20} color={colors.textDim}>›</Txt>}
                </Pressable>
              ))}
            </Glass>
          ) : null}

          {codeFor ? (
            <CodeEntry
              key={`${pendingCode.kind}-${codeFor}`}
              email={codeFor}
              title={signupCode ? 'Confirm your email' : 'Enter your login code'}
              note={codeNote}
              onVerify={(code) => (signupCode ? verifySignupCode(codeFor, code) : verifyLoginCode(codeFor, code))}
              onResend={() => (signupCode ? resendSignupCode(codeFor) : sendLoginCode(codeFor))}
              onBack={() => {
                cancelLogin();
                setCodeNote('');
                setPassword('');
              }}
            />
          ) : (
          <Glass radius={28} style={styles.card}>
            <Field label="Email" placeholder="you@example.com" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} returnKeyType="next" />
            <Field
              label="Password"
              placeholder="Your password"
              secureTextEntry={!show}
              autoComplete="password"
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={submit}
              returnKeyType="go"
              right={
                <Pressable onPress={() => setShow((s) => !s)} hitSlop={8} style={{ paddingHorizontal: 16 }}>
                  <Txt weight="bold" size={14} color={colors.accent}>{show ? 'Hide' : 'Show'}</Txt>
                </Pressable>
              }
            />
            <Pressable
              onPress={() => navigation.navigate('ForgotPassword', { email: email.trim() })}
              hitSlop={8}
              style={{ alignSelf: 'flex-end', marginTop: -4 }}
              accessibilityRole="button"
            >
              <Txt weight="semibold" size={14} color={colors.accent}>Forgot password?</Txt>
            </Pressable>
            <ErrorText>{error}</ErrorText>
            <PrimaryButton title="Log in" onPress={submit} loading={loading} style={{ marginTop: 4 }} />
          </Glass>
          )}

          {!codeFor && (
            <Pressable onPress={() => navigation.navigate('Signup')} style={{ paddingVertical: 20, alignItems: 'center' }}>
              <Txt size={15} color={colors.textDim}>
                New to Pulse? <Txt weight="bold" size={15} color={colors.accent}>Create an account</Txt>
              </Txt>
            </Pressable>
          )}
          {!codeFor ? <PlayBanner variant="card" /> : null}
        </ScrollView>
      </KeyboardAvoid>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cancelAdd: { alignSelf: 'flex-start', paddingVertical: 6, marginBottom: 6 },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 16 },
  inner: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 22 },
  markWrap: { height: 170, alignItems: 'flex-start', justifyContent: 'center', paddingLeft: 4 },
  ring: { position: 'absolute', left: -30, width: 150, height: 150, borderRadius: 75, borderWidth: 2 },
  wordmark: { letterSpacing: -3, lineHeight: 76 },
  tag: { marginBottom: 24, maxWidth: 320, lineHeight: 26 },
  card: { padding: 18, gap: 14 },
});
