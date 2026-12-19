import React, { useEffect, useRef, useState } from 'react';
import { View, TextInput, Pressable, StyleSheet } from 'react-native';
import Txt from './Txt';
import Glass from './Glass';
import Icon from './Icon';
import { PrimaryButton, TextButton, ErrorText } from './ui';
import { friendlyError } from '../lib/errors';
import { colors, font } from '../theme';

const RESEND_SECONDS = 60;
const TIP_AFTER_SECONDS = 15;

// "We sent a code to you@…": one box for the code, verify, resend (after a minute), and a way back.
export default function CodeEntry({ email, title = 'Check your email', note: topNote, onVerify, onResend, onBack }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [note, setNote] = useState('');
  const [showTip, setShowTip] = useState(false);

  // If the code hasn't come in after a few seconds, point them to their spam folder.
  useEffect(() => {
    const t = setTimeout(() => setShowTip(true), TIP_AFTER_SECONDS * 1000);
    return () => clearTimeout(t);
  }, []);
  const input = useRef(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const verify = async (value = code) => {
    if (value.length < 6) return setError('Enter the code from the email.');
    setError('');
    setBusy(true);
    try {
      await onVerify(value);
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };

  const resend = async () => {
    setError('');
    setNote('');
    try {
      await onResend();
      setWait(RESEND_SECONDS);
      setShowTip(true);
      setNote('New code sent. Use the newest email, since older codes stop working.');
    } catch (e) {
      setError(friendlyError(e));
    }
  };

  return (
    <Glass radius={28} style={styles.card}>
      <Txt weight="extrabold" size={24}>{title}</Txt>
      <Txt size={15} color={colors.textDim} style={{ lineHeight: 22 }}>
        We sent a code to <Txt weight="bold" size={15}>{email}</Txt>. Enter it below to continue. It can take a minute to arrive.
      </Txt>
      {topNote ? <Txt weight="semibold" size={14} color="#FFD873" style={{ lineHeight: 20 }}>{topNote}</Txt> : null}
      <Txt size={13} color={colors.textDim} style={{ lineHeight: 19 }}>
        You can leave Pulse to check your email. This screen will be here when you come back.
      </Txt>
      <Pressable onPress={() => input.current?.focus()}>
        <TextInput
          ref={input}
          value={code}
          onChangeText={(v) => {
            const digits = v.replace(/\D/g, '').slice(0, 8);
            setCode(digits);
            if (digits.length === 6 || digits.length === 8) verify(digits);
          }}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          autoFocus
          maxLength={8}
          placeholder="••••••"
          placeholderTextColor={colors.textFaint}
          selectionColor={colors.pink}
          style={styles.code}
        />
      </Pressable>
      {showTip && (
        <View style={styles.tip}>
          <Icon name="search" size={18} color="#FFC24B" />
          <View style={{ flex: 1, gap: 4 }}>
            <Txt weight="bold" size={14} color="#FFD873">Can’t find the email?</Txt>
            <Txt size={13} color={colors.textDim} style={{ lineHeight: 19 }}>
              Check your <Txt weight="bold" size={13}>Spam</Txt> or <Txt weight="bold" size={13}>Promotions</Txt> folder for an email from{' '}
              <Txt weight="bold" size={13}>Pulse</Txt> called “Your Pulse code”. If it’s there, tap{' '}
              <Txt weight="bold" size={13}>Not spam</Txt> so your next codes go straight to your inbox.
            </Txt>
          </View>
        </View>
      )}
      <ErrorText>{error}</ErrorText>
      {note ? <Txt size={13} color={colors.online}>{note}</Txt> : null}
      <PrimaryButton title="Verify" onPress={() => verify()} loading={busy} disabled={code.length < 6} />
      <View style={styles.row}>
        <TextButton title="Use a different email" color={colors.textDim} onPress={onBack} style={{ flex: 1 }} />
        <TextButton
          title={wait > 0 ? `Resend in ${wait}s` : 'Resend code'}
          color={wait > 0 ? colors.textFaint : colors.accent}
          onPress={wait > 0 ? undefined : resend}
          style={{ flex: 1 }}
        />
      </View>
    </Glass>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 14 },
  code: {
    textAlign: 'center', letterSpacing: 10, fontFamily: font.extrabold, fontSize: 30, color: colors.text,
    backgroundColor: colors.input, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: 18, paddingVertical: 14,
  },
  row: { flexDirection: 'row' },
  tip: {
    flexDirection: 'row', gap: 10, padding: 12, borderRadius: 16,
    backgroundColor: 'rgba(255,194,75,0.1)', borderWidth: 1, borderColor: 'rgba(255,194,75,0.35)',
  },
});
