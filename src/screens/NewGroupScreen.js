import React, { useState } from 'react';
import { View, ScrollView, Pressable, StyleSheet } from 'react-native';
import KeyboardAvoid from '../components/KeyboardAvoid';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../context/AuthContext';
import { createGroup, changeGroupPhoto } from '../lib/api';
import { notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass from '../components/Glass';
import Avatar from '../components/Avatar';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import PeoplePicker from '../components/PeoplePicker';
import { Field, PrimaryButton } from '../components/ui';
import { colors } from '../theme';

export default function NewGroupScreen({ navigation }) {
  const { session } = useAuth();
  const myId = session.user.id;
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState(null);
  const [people, setPeople] = useState([]);
  const [busy, setBusy] = useState(false);

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (!res.canceled && res.assets?.length) setPhoto({ uri: res.assets[0].uri, mimeType: res.assets[0].mimeType ?? 'image/jpeg' });
  };

  const create = async () => {
    setBusy(true);
    try {
      const chatId = await createGroup(name.trim(), people.map((p) => p.id));
      let photoUrl = null;
      if (photo) photoUrl = await changeGroupPhoto(myId, chatId, photo.uri, photo.mimeType).catch(() => null);
      navigation.replace('Chat', { chatId, group: { id: chatId, name: name.trim(), photo_url: photoUrl } });
    } catch (e) {
      notify('Group not created', friendlyError(e));
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ScreenHeader title="New group" onBack={() => navigation.goBack()} />
      <KeyboardAvoid>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 110, gap: 16 }} keyboardShouldPersistTaps="handled">
          <Glass radius={24} style={styles.top}>
            <Pressable onPress={pickPhoto} accessibilityLabel="Add a group photo">
              {photo ? (
                <Avatar name={name || 'Group'} uri={photo.uri} size={64} />
              ) : (
                <View style={styles.photoEmpty}>
                  <Icon name="camera" size={24} color={colors.textDim} />
                </View>
              )}
            </Pressable>
            <View style={{ flex: 1 }}>
              <Field placeholder="Group name" value={name} onChangeText={setName} autoCapitalize="sentences" maxLength={60} />
            </View>
          </Glass>

          <Glass radius={20} highlight={false} style={styles.note}>
            <Icon name="crown" size={18} color="#FFC24B" />
            <Txt size={13} color={colors.textDim} style={{ flex: 1, lineHeight: 19 }}>
              You’ll be the group’s President. If more than half of the members vote to nullify you, the most active member takes over.
            </Txt>
          </Glass>

          <PeoplePicker myId={myId} selected={people} onChange={setPeople} />
        </ScrollView>
      </KeyboardAvoid>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
        <PrimaryButton
          title={people.length ? `Create group with ${people.length} ${people.length === 1 ? 'person' : 'people'}` : 'Add people to create'}
          onPress={create}
          loading={busy}
          disabled={!name.trim() || !people.length}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  photoEmpty: {
    width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder,
  },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: 'rgba(11,8,32,0.85)' },
});
