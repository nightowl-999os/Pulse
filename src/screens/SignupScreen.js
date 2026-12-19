import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Linking, View } from 'react-native';
import KeyboardAvoid from '../components/KeyboardAvoid';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass from '../components/Glass';
import GradientText from '../components/GradientText';
import InviteWelcome from '../components/InviteWelcome';
import Txt from '../components/Txt';
import { Field, PrimaryButton, ErrorText } from '../components/ui';
import { friendlyError } from '../lib/errors';
import { normalizeUsername, usernameProblem, usernameAvailable } from '../lib/api';
import { colors } from '../theme';
import { LINKS } from '../config';

export default function SignupScreen({ navigation }) {
  const { signUp, finishSignup } = useAuth();
  const insets = useSafeAreaInsets();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [check, setCheck] = useState({ state: 'idle', text: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    const u = normalizeUsername(username);
    if (!u) return setCheck({ state: 'idle', text: 'This is how people find you.' });
    const problem = usernameProblem(u);
    if (problem) return setCheck({ state: 'bad', text: problem });
    setCheck({ state: 'checking', text: 'Checking…' });
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const ok = await usernameAvailable(u);
        if (alive) setCheck(ok ? { state: 'ok', text: `@${u} is yours if you want it.` } : { state: 'bad', text: `@${u} is taken.` });
      } catch {
        if (alive) setCheck({ state: 'idle', text: '' });
      }
    }, 400);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [username]);

  const submit = async () => {
    setError('');
    const u = normalizeUsername(username);
    if (!displayName.trim()) return setError('Add your name.');
    if (usernameProblem(u) || check.state === 'bad') return setError('Choose an available username.');
    if (!email.trim()) return setError('Add your email.');
    if (password.length < 6) return setError('Use a password with at least 6 characters.');
    setLoading(true);
    try {
      const { needsConfirmation } = await signUp({ email, password, username: u, displayName });
      if (needsConfirmation) {
        setLoading(false);
        navigation.goBack(); // the login screen shows the code box
      }
    } catch (e) {
      setError(friendlyError(e));
      setLoading(false);
    }
  };

  // Someone who signed up earlier but never entered their code: send a fresh one to that email.
  const finishOld = async () => {
    setError('');
    if (!email.trim()) return setError('Type the email you signed up with, then tap “Get a new code”.');
    setFinishing(true);
    try {
      await finishSignup(email);
      navigation.goBack(); // the login screen shows the code box
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setFinishing(false);
    }
  };

  const hintColor = { ok: colors.online, bad: colors.danger }[check.state] ?? colors.textDim;

  return (
    <Screen>
      <ScreenHeader onBack={() => navigation.goBack()} />
      <KeyboardAvoid>
        <ScrollView contentContainerStyle={{ padding: 22, paddingBottom: insets.bottom + 30, gap: 18 }} keyboardShouldPersistTaps="handled">
          <View>
            <GradientText weight="extrabold" size={34} style={{ letterSpacing: -1, lineHeight: 42 }}>Make your account</GradientText>
            <Txt size={15} color={colors.textDim}>Takes less than a minute.</Txt>
          </View>
          <InviteWelcome />

          <Glass radius={28} style={{ padding: 18, gap: 16 }}>
            <Field label="Your name" placeholder="What friends will see" autoCapitalize="words" value={displayName} onChangeText={setDisplayName} maxLength={40} />
            <Field label="Username" placeholder="e.g. rvxgiii" value={username} onChangeText={setUsername} maxLength={21} hint={check.text} hintColor={hintColor} />
            <Field label="Email" placeholder="you@example.com" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} />
            <Field
              label="Password"
              placeholder="At least 6 characters"
              secureTextEntry={!show}
              value={password}
              onChangeText={setPassword}
              right={
                <Pressable onPress={() => setShow((s) => !s)} hitSlop={8} style={{ paddingHorizontal: 16 }}>
                  <Txt weight="bold" size={14} color={colors.accent}>{show ? 'Hide' : 'Show'}</Txt>
                </Pressable>
              }
            />
            <ErrorText>{error}</ErrorText>
            <PrimaryButton title="Create account" onPress={submit} loading={loading} />
            <Pressable onPress={finishOld} disabled={finishing} hitSlop={6} style={{ alignItems: 'center', paddingVertical: 4 }} accessibilityRole="button">
              <Txt size={14} color={colors.textDim} style={{ textAlign: 'center' }}>
                Signed up before but never got in?{' '}
                <Txt weight="bold" size={14} color={colors.accent}>{finishing ? 'Sending a code…' : 'Get a new code'}</Txt>
              </Txt>
            </Pressable>
          </Glass>

          <Txt size={13} color={colors.textDim} style={{ textAlign: 'center', lineHeight: 20 }}>
            By creating an account you agree to the{' '}
            <Txt size={13} weight="bold" color={colors.accent} onPress={() => Linking.openURL(LINKS.terms)}>Terms and Community Rules</Txt>
            {' '}and the{' '}
            <Txt size={13} weight="bold" color={colors.accent} onPress={() => Linking.openURL(LINKS.privacy)}>Privacy Policy</Txt>.
          </Txt>
        </ScrollView>
      </KeyboardAvoid>
    </Screen>
  );
}
