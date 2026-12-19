import React from 'react';
import { Modal, Pressable, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Txt from './Txt';
import Icon from './Icon';
import Sheet, { Grabber } from './Sheet';
import { Gradient } from './Glass';
import { colors, gradients } from '../theme';
import { SNAP_VIDEO_SECONDS } from '../lib/media';

function Option({ icon, colors: tint, title, text, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.glassPressed }]}>
      <Gradient colors={tint} style={styles.iconWrap}>
        <Icon name={icon} size={25} color="#fff" />
      </Gradient>
      <View style={{ flex: 1 }}>
        <Txt weight="bold" size={17}>{title}</Txt>
        <Txt size={14} color={colors.textDim}>{text}</Txt>
      </View>
    </Pressable>
  );
}

export default function AttachSheet({ visible, onClose, onPick, allowSnaps = true }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingHorizontal: 12, paddingBottom: insets.bottom + 16 }}>
        <Grabber />
        <Option icon="image" colors={gradients.cool} title="Photos & videos" text="Pick up to 10 from your gallery (videos up to 2 min)" onPress={() => onPick('library')} />
        <Option icon="file" colors={['#3A7BFF', '#7B5CFF']} title="Document or file" text="PDFs, Word, Excel, audio, zips… up to 50 MB" onPress={() => onPick('file')} />
        {allowSnaps ? (
          <>
            <Option icon="camera" colors={gradients.snap} title="Snap" text="Take a photo they can only view once" onPress={() => onPick('snap')} />
            <Option icon="video" colors={gradients.primary} title="Video snap" text={`Record up to ${SNAP_VIDEO_SECONDS} seconds, viewable once`} onPress={() => onPick('videosnap')} />
          </>
        ) : (
          <Option icon="camera" colors={gradients.snap} title="Camera" text="Take a photo and send it to the group" onPress={() => onPick('camera')} />
        )}
        <Option icon="pulse" colors={['#FF4F9A', '#FF8A5C']} title="Send a pulse" text="Tap a rhythm they’ll feel as vibration" onPress={() => onPick('pulse')} />
        <Option icon="hourglass" colors={gradients.snap} title="Time capsule" text="A sealed message that opens when you choose" onPress={() => onPick('capsule')} />
        <Option icon="check" colors={gradients.mint} title="Poll" text="Ask a question with two choices" onPress={() => onPick('poll')} />
        <Option icon="pin" colors={['#FF8A3D', '#FF4F9A']} title="Location" text="Send a place or where you are" onPress={() => onPick('location')} />
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.scrim },
  option: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 14, borderRadius: 20 },
  iconWrap: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
