import React, { useEffect, useState } from 'react';
import { Modal, View, Pressable, TextInput, KeyboardAvoidingView, ScrollView, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import Txt from './Txt';
import Icon from './Icon';
import Sheet, { Grabber } from './Sheet';
import { PrimaryButton, ErrorText } from './ui';
import { dateTimeLabel } from '../lib/format';
import { colors, font, gradients } from '../theme';

const at = (hours, minutes = 0, addDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + addDays);
  d.setHours(hours, minutes, 0, 0);
  return d;
};

function presets() {
  const now = new Date();
  const tonight = now.getHours() < 20 ? at(21) : at(21, 0, 1);
  return [
    { key: 'hour', label: 'In 1 hour', date: new Date(Date.now() + 3600 * 1000) },
    { key: 'tonight', label: now.getHours() < 20 ? 'Tonight, 9 PM' : 'Tomorrow, 9 PM', date: tonight },
    { key: 'morning', label: 'Tomorrow, 8 AM', date: at(8, 0, 1) },
    { key: 'week', label: 'In a week', date: new Date(Date.now() + 7 * 86400 * 1000) },
    { key: 'month', label: 'In a month', date: new Date(Date.now() + 30 * 86400 * 1000) },
  ];
}

// Pick a custom date then time with the phone's own picker (Android) or inline (iPhone).
export function pickDateTime(initial, onPicked) {
  if (Platform.OS !== 'android') return false;
  const { DateTimePickerAndroid } = require('@react-native-community/datetimepicker');
  DateTimePickerAndroid.open({
    value: initial,
    mode: 'date',
    minimumDate: new Date(),
    onChange: (e, date) => {
      if (e.type !== 'set' || !date) return;
      DateTimePickerAndroid.open({
        value: date,
        mode: 'time',
        onChange: (e2, time) => {
          if (e2.type !== 'set' || !time) return;
          const d = new Date(date);
          d.setHours(time.getHours(), time.getMinutes(), 0, 0);
          onPicked(d);
        },
      });
    },
  });
  return true;
}

export default function CapsuleComposer({ visible, recipient, onClose, onSend }) {
  const insets = useSafeAreaInsets();
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState(null);
  const [when, setWhen] = useState(null);
  const [choice, setChoice] = useState(null);
  const [showIosPicker, setShowIosPicker] = useState(false);
  const [error, setError] = useState('');
  const options = presets();

  useEffect(() => {
    if (!visible) {
      setBody(''); setPhoto(null); setWhen(null); setChoice(null); setError(''); setShowIosPicker(false);
    }
  }, [visible]);

  const addPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (!res.canceled && res.assets?.length) {
      const a = res.assets[0];
      setPhoto({ uri: a.uri, mimeType: a.mimeType ?? 'image/jpeg' });
    }
  };

  const custom = () => {
    const start = when ?? new Date(Date.now() + 86400 * 1000);
    if (Platform.OS === 'ios') {
      setWhen(start); setChoice('custom'); setShowIosPicker(true);
      return;
    }
    pickDateTime(start, (d) => { setWhen(d); setChoice('custom'); });
  };

  const send = () => {
    setError('');
    if (!body.trim() && !photo) return setError('Write something or add a photo.');
    if (!when) return setError('Choose when it opens.');
    if (when.getTime() < Date.now() + 60 * 1000) return setError('Pick a time at least a minute from now.');
    onSend({ body: body.trim(), photo, unlockAt: when });
  };

  const IosPicker = Platform.OS === 'ios' && showIosPicker ? require('@react-native-community/datetimepicker').default : null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <KeyboardAvoidingView behavior="padding">
        <Sheet style={{ paddingTop: 10, paddingHorizontal: 20, paddingBottom: insets.bottom + 16, maxHeight: '92%' }}>
          <Grabber />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
            <View>
              <Txt weight="extrabold" size={22}>Time capsule ⏳</Txt>
              <Txt size={14} color={colors.textDim}>
                {recipient} sees a sealed capsule with a countdown. It opens at the time you choose, not a second earlier.
              </Txt>
            </View>

            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder={`Write something for ${recipient} to open later…`}
              placeholderTextColor={colors.textFaint}
              style={styles.input}
              multiline
              maxLength={4000}
              selectionColor={colors.pink}
            />

            {photo ? (
              <View style={styles.photoRow}>
                <Image source={{ uri: photo.uri }} style={styles.thumb} contentFit="cover" />
                <Txt weight="semibold" size={14} style={{ flex: 1 }}>Photo added</Txt>
                <Pressable onPress={() => setPhoto(null)} hitSlop={10} accessibilityLabel="Remove photo">
                  <Icon name="close" size={18} color={colors.textDim} />
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={addPhoto} style={({ pressed }) => [styles.addPhoto, pressed && { backgroundColor: colors.glassPressed }]}>
                <Icon name="image" size={20} color={colors.text} />
                <Txt weight="semibold" size={14}>Add a photo (optional)</Txt>
              </Pressable>
            )}

            <Txt weight="bold" size={15} style={{ marginTop: 4 }}>When should it open?</Txt>
            <View style={styles.chips}>
              {options.map((o) => {
                const on = choice === o.key;
                return (
                  <Pressable
                    key={o.key}
                    onPress={() => { setWhen(o.date); setChoice(o.key); setShowIosPicker(false); }}
                    style={[styles.chip, on && styles.chipOn]}
                  >
                    <Txt weight={on ? 'bold' : 'semibold'} size={13}>{o.label}</Txt>
                  </Pressable>
                );
              })}
              {Platform.OS !== 'web' && (
                <Pressable onPress={custom} style={[styles.chip, choice === 'custom' && styles.chipOn]}>
                  <Txt weight={choice === 'custom' ? 'bold' : 'semibold'} size={13}>Pick a date…</Txt>
                </Pressable>
              )}
            </View>

            {IosPicker && (
              <IosPicker
                value={when ?? new Date()}
                mode="datetime"
                display="inline"
                minimumDate={new Date()}
                themeVariant="dark"
                onChange={(_, d) => d && setWhen(d)}
              />
            )}

            {when && (
              <Txt size={14} color={colors.accent} weight="semibold">Opens {dateTimeLabel(when)}</Txt>
            )}
            <ErrorText>{error}</ErrorText>
            <PrimaryButton title="Seal and send" onPress={send} gradient={gradients.snap} />
          </ScrollView>
        </Sheet>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 110, maxHeight: 200, textAlignVertical: 'top', color: colors.text, fontFamily: font.medium, fontSize: 16,
    backgroundColor: colors.input, borderWidth: 1, borderColor: colors.glassBorder, borderRadius: 18, padding: 14,
  },
  addPhoto: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
  photoRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
  thumb: { width: 52, height: 52, borderRadius: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
  chipOn: { backgroundColor: 'rgba(255,194,75,0.22)', borderColor: colors.snap },
});
