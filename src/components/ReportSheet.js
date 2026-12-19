import React, { useEffect, useState } from 'react';
import { Modal, Pressable, View, TextInput, KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Txt from './Txt';
import { PrimaryButton, TextButton, ErrorText } from './ui';
import Sheet, { Grabber } from './Sheet';
import { fileReport } from '../lib/api';
import { friendlyError } from '../lib/errors';
import { colors, font, gradients } from '../theme';

const REASONS = [
  ['spam', 'Spam'],
  ['harassment', 'Harassment or bullying'],
  ['sexual', 'Nudity or sexual content'],
  ['hate', 'Hate speech or symbols'],
  ['violence', 'Violence or threats'],
  ['scam', 'Scam or fraud'],
  ['other', 'Something else'],
];

// target: { reporterId, userId, messageId, name, alreadyBlocked }
export default function ReportSheet({ target, onClose, onBlock }) {
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    setReason(null);
    setDetails('');
    setError('');
    setDone(false);
    setSending(false);
  }, [target]);

  const submit = async () => {
    if (!reason) return setError('Choose a reason.');
    setError('');
    setSending(true);
    try {
      await fileReport({
        reporterId: target.reporterId,
        userId: target.messageId ? null : target.userId,
        messageId: target.messageId,
        reason,
        details,
      });
      setDone(true);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={!!target} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <KeyboardAvoidingView behavior="padding">
        <Sheet style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <Grabber />
          {done ? (
            <View style={{ gap: 10, paddingVertical: 8 }}>
              <Txt weight="extrabold" size={22}>Report sent</Txt>
              <Txt size={15} color={colors.textDim}>
                Thanks for telling us. We review every report and act on anything that breaks the community rules.
              </Txt>
              {!target?.alreadyBlocked && (
                <PrimaryButton
                  title={`Block ${target?.name}`}
                  onPress={() => {
                    onBlock?.();
                    onClose();
                  }}
                  gradient={gradients.danger}
                  style={{ marginTop: 8 }}
                />
              )}
              <TextButton title="Done" onPress={onClose} color={colors.textDim} />
            </View>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
              <Txt weight="extrabold" size={22}>
                {target?.messageId ? 'Report message' : `Report ${target?.name}`}
              </Txt>
              <Txt size={14} color={colors.textDim} style={{ marginBottom: 8 }}>
                {target?.name} won’t know you reported them.
              </Txt>
              {REASONS.map(([key, label]) => {
                const on = reason === key;
                return (
                  <Pressable key={key} onPress={() => setReason(key)} style={[styles.reason, on && styles.reasonOn]}>
                    <View style={[styles.radio, on && styles.radioOn]}>{on && <View style={styles.radioDot} />}</View>
                    <Txt weight={on ? 'bold' : 'medium'} size={16}>{label}</Txt>
                  </Pressable>
                );
              })}
              <TextInput
                value={details}
                onChangeText={setDetails}
                placeholder="Add details (optional)"
                placeholderTextColor={colors.textDim}
                style={styles.details}
                multiline
                maxLength={1000}
              />
              <ErrorText>{error}</ErrorText>
              <PrimaryButton title="Send report" onPress={submit} loading={sending} disabled={!reason} style={{ marginTop: 6 }} />
            </ScrollView>
          )}
        </Sheet>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.scrim },
  sheet: { paddingTop: 10, paddingHorizontal: 20, maxHeight: '88%' },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 14 },
  reasonOn: { backgroundColor: 'rgba(255,255,255,0.12)' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.textDim, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.pink },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pink },
  details: {
    marginTop: 8, minHeight: 80, maxHeight: 140, textAlignVertical: 'top',
    backgroundColor: colors.input, color: colors.text, fontFamily: font.medium, fontSize: 15,
    borderWidth: 1, borderColor: colors.glassBorder,
    borderRadius: 14, padding: 14,
  },
});
