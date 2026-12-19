import React, { useEffect, useState } from 'react';
import { Modal, View, Pressable, ScrollView, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Sheet, { Grabber } from './Sheet';
import Txt from './Txt';
import Icon from './Icon';
import AuraTag from './AuraTag';
import { PrimaryButton, ErrorText } from './ui';
import { pickDateTime } from './CapsuleComposer';
import { EFFECTS, AURA_COLORS } from '../lib/aura';
import { dateTimeLabel } from '../lib/format';
import { colors, gradients } from '../theme';

const at = (hours, minutes = 0, addDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + addDays);
  d.setHours(hours, minutes, 0, 0);
  return d;
};

function presets() {
  const h = new Date().getHours();
  return [
    { key: 'hour', label: 'In 1 hour', date: new Date(Date.now() + 3600 * 1000) },
    { key: 'tonight', label: h < 20 ? 'Tonight, 9 PM' : 'Tomorrow, 9 PM', date: h < 20 ? at(21) : at(21, 0, 1) },
    { key: 'midnight', label: 'At midnight', date: at(0, 0, 1) },
    { key: 'morning', label: 'Tomorrow, 8 AM', date: at(8, 0, 1) },
  ];
}

// Hold the send button: send with an effect, or schedule for later. Both are Pulse Aura perks.
export default function SendOptionsSheet({ visible, text, isAura, onClose, onEffect, onSchedule, onUpsell }) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState('menu'); // 'menu' | 'schedule'
  const [when, setWhen] = useState(null);
  const [choice, setChoice] = useState(null);
  const [effect, setEffect] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) {
      setMode('menu'); setWhen(null); setChoice(null); setEffect(null); setBusy(false); setError('');
    }
  }, [visible]);

  const preview = (text ?? '').trim();

  const custom = () => {
    pickDateTime(when ?? new Date(Date.now() + 3600 * 1000), (d) => {
      setWhen(d);
      setChoice('custom');
    });
  };

  const schedule = async () => {
    setError('');
    if (!when) return setError('Choose when it sends.');
    if (when.getTime() < Date.now() + 60 * 1000) return setError('Pick a time at least a minute from now.');
    setBusy(true);
    try {
      await onSchedule({ date: when, effect });
    } catch (e) {
      setError(e?.message ?? 'Couldn’t schedule it.');
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingHorizontal: 18, paddingBottom: insets.bottom + 16, maxHeight: '88%' }}>
        <Grabber />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Txt weight="extrabold" size={21} style={{ flex: 1 }}>{mode === 'menu' ? 'Send with…' : 'Schedule message'}</Txt>
            <AuraTag locked={!isAura} />
          </View>

          {preview ? (
            <View style={styles.preview}>
              <Txt size={14} color={colors.textDim} numberOfLines={2}>“{preview}”</Txt>
            </View>
          ) : null}

          {!isAura ? (
            <Pressable onPress={onUpsell} style={({ pressed }) => [pressed && { transform: [{ scale: 0.98 }] }]}>
              <LinearGradient colors={['rgba(124,245,255,0.18)', 'rgba(255,122,217,0.18)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.upsell}>
                <Txt weight="extrabold" size={16}>Unlock with Pulse Aura ✦</Txt>
                <Txt size={13} color={colors.textDim} style={{ textAlign: 'center' }}>
                  Fireworks, confetti, hearts and screen shakes, plus scheduled messages, ghost mode and more.
                </Txt>
                <View style={styles.upsellBtn}><Txt weight="bold" size={14} color="#1A1030">See Pulse Aura</Txt></View>
              </LinearGradient>
            </Pressable>
          ) : null}

          {mode === 'menu' ? (
            <>
              <View style={styles.grid}>
                {EFFECTS.map((e) => (
                  <Pressable
                    key={e.key}
                    disabled={!isAura || !preview}
                    onPress={() => onEffect(e.key)}
                    style={({ pressed }) => [styles.effect, (!isAura || !preview) && { opacity: 0.45 }, pressed && { backgroundColor: colors.glassPressed }]}
                    accessibilityLabel={`Send with ${e.label}`}
                  >
                    <Txt size={34} style={{ lineHeight: 42 }}>{e.emoji}</Txt>
                    <Txt weight="bold" size={13}>{e.label}</Txt>
                  </Pressable>
                ))}
              </View>
              <Pressable
                disabled={!isAura || !preview}
                onPress={() => setMode('schedule')}
                style={({ pressed }) => [styles.row, (!isAura || !preview) && { opacity: 0.45 }, pressed && { backgroundColor: colors.glassPressed }]}
              >
                <LinearGradient colors={AURA_COLORS.slice(0, 3)} style={styles.rowIcon}>
                  <Icon name="clock" size={19} color="#fff" />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Txt weight="bold" size={15}>Schedule for later</Txt>
                  <Txt size={12} color={colors.textDim}>Pick a time and Pulse sends it for you.</Txt>
                </View>
                <Icon name="chevron" size={16} color={colors.textDim} />
              </Pressable>
            </>
          ) : (
            <>
              <View style={{ gap: 8 }}>
                {presets().map((p) => (
                  <Pressable
                    key={p.key}
                    onPress={() => { setWhen(p.date); setChoice(p.key); }}
                    style={({ pressed }) => [styles.option, choice === p.key && styles.optionOn, pressed && { backgroundColor: colors.glassPressed }]}
                  >
                    <Txt weight="semibold" size={15} style={{ flex: 1 }}>{p.label}</Txt>
                    <Txt size={12} color={colors.textDim}>{dateTimeLabel(p.date)}</Txt>
                  </Pressable>
                ))}
                {Platform.OS === 'android' ? (
                  <Pressable onPress={custom} style={({ pressed }) => [styles.option, choice === 'custom' && styles.optionOn, pressed && { backgroundColor: colors.glassPressed }]}>
                    <Txt weight="semibold" size={15} style={{ flex: 1 }}>Pick a date & time…</Txt>
                    {choice === 'custom' && when ? <Txt size={12} color={colors.textDim}>{dateTimeLabel(when)}</Txt> : null}
                  </Pressable>
                ) : null}
              </View>

              <Txt weight="bold" size={14}>Add an effect (optional)</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {EFFECTS.map((e) => (
                  <Pressable
                    key={e.key}
                    onPress={() => setEffect(effect === e.key ? null : e.key)}
                    style={[styles.chip, effect === e.key && styles.optionOn]}
                  >
                    <Txt size={14}>{e.emoji} {e.label}</Txt>
                  </Pressable>
                ))}
              </View>

              {error ? <ErrorText>{error}</ErrorText> : null}
              <PrimaryButton
                title={when ? `Schedule for ${dateTimeLabel(when)}` : 'Schedule'}
                onPress={schedule}
                loading={busy}
                gradient={gradients.primary}
              />
              <Pressable onPress={() => setMode('menu')} style={{ alignSelf: 'center', padding: 6 }}>
                <Txt weight="semibold" size={14} color={colors.textDim}>Back</Txt>
              </Pressable>
            </>
          )}
        </ScrollView>
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  preview: { padding: 12, borderRadius: 16, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
  upsell: { alignItems: 'center', gap: 6, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  upsellBtn: { marginTop: 6, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 999, backgroundColor: '#E9E2FF' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  effect: {
    width: '48%', flexGrow: 1, alignItems: 'center', gap: 4, paddingVertical: 14, borderRadius: 20,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
  rowIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 13, borderRadius: 16,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
  optionOn: { borderColor: '#B9A4FF', backgroundColor: 'rgba(185,164,255,0.18)' },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder },
});
