import React, { useEffect, useState } from 'react';
import { Modal, View, Pressable, TextInput, KeyboardAvoidingView, StyleSheet, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import Txt from './Txt';
import Icon from './Icon';
import { Gradient } from './Glass';
import { colors, font, gradients } from '../theme';
import { notify } from '../lib/dialog';
import { saveToGallery } from '../lib/photo';
import PhotoEditor, { PhotoTools } from './PhotoEditor';


// Fill the whole screen. (On the web a video only stretches with a real width and height;
// otherwise it shows at its own size in the top-left corner.)
const FILL = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' };
function VideoPreview({ uri }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  return <VideoView player={player} style={FILL} contentFit="contain" nativeControls={false} />;
}

// Full-screen check before a photo, video or snap goes out.
export default function SendPreview({ preview, recipient, onCancel, onSend }) {
  const insets = useSafeAreaInsets();
  const [caption, setCaption] = useState('');
  const [together, setTogether] = useState(false);
  const [uri, setUri] = useState(preview?.uri);
  const [hd, setHd] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    setCaption('');
    setTogether(false);
    setUri(preview?.uri);
    setHd(false);
    setEditing(false);
  }, [preview?.uri]);
  const isSnap = preview?.kind === 'snap';
  const isPhoto = preview?.media === 'image';

  const save = async () => {
    try {
      await saveToGallery(uri);
      notify('Saved', 'The photo is in your gallery.');
    } catch (e) {
      notify('Couldn’t save', e?.message ?? 'Allow photo access and try again.');
    }
  };

  return (
    <Modal visible={!!preview} animationType="slide" onRequestClose={onCancel} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.wrap} behavior="padding">
        {preview?.media === 'video' ? (
          <VideoPreview key={preview.uri} uri={preview.uri} />
        ) : preview ? (
          <Image source={{ uri }} style={FILL} contentFit="contain" />
        ) : null}

        <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
          <Pressable onPress={onCancel} style={styles.round} hitSlop={8}>
            <Icon name="close" size={22} color="#fff" />
          </Pressable>
          {isSnap && (
            <Gradient colors={gradients.snap} horizontal style={styles.snapChip}>
              <Txt weight="bold" size={13} color="#fff">View once</Txt>
            </Gradient>
          )}
        </View>

        {isSnap && (
          <View style={styles.togetherRow}>
            <View style={{ flex: 1 }}>
              <Txt weight="bold" size={15} color="#fff">✨ Together only</Txt>
              <Txt size={12} color="rgba(255,255,255,0.75)">
                {recipient} can only open it while you’re both in this chat
              </Txt>
            </View>
            <Switch value={together} onValueChange={setTogether} trackColor={{ true: colors.pink, false: 'rgba(255,255,255,0.25)' }} thumbColor="#fff" />
          </View>
        )}
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 14 }]}>
          {isPhoto ? <PhotoTools hd={hd} onEdit={() => setEditing(true)} onSave={save} onToggleHd={() => setHd((v) => !v)} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          {isSnap ? (
            <Txt size={14} color="#fff" style={{ flex: 1, opacity: 0.85 }}>
              {recipient} can open this once. It disappears after.
            </Txt>
          ) : (
            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="Add a caption"
              placeholderTextColor="rgba(255,255,255,0.6)"
              style={styles.caption}
              maxLength={1000}
              multiline
            />
          )}
          <Pressable onPress={() => onSend(caption.trim(), { together: isSnap && together, uri, hd: isPhoto && hd })} style={({ pressed }) => pressed && { transform: [{ scale: 0.94 }] }}>
            <Gradient colors={isSnap ? gradients.snap : gradients.primary} style={styles.send}>
              <Icon name="send" size={22} color="#fff" />
            </Gradient>
          </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
      {editing && isPhoto ? <PhotoEditor uri={uri} onClose={() => setEditing(false)} onDone={(next) => { setUri(next); setEditing(false); }} /> : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#000', justifyContent: 'space-between' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  togetherRow: {
    position: 'absolute', left: 14, right: 14, bottom: 180, flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 14, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  snapChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  bottom: { paddingHorizontal: 14, paddingTop: 14, backgroundColor: 'rgba(0,0,0,0.5)', gap: 8 },
  caption: {
    flex: 1, color: '#fff', fontFamily: font.medium, fontSize: 16, maxHeight: 120,
    backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12,
  },
  send: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
