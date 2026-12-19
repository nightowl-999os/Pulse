import React, { useEffect, useState } from 'react';
import { Modal, View, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import Txt from './Txt';
import Icon from './Icon';
import CountdownRing from './CountdownRing';
import { useSignedUrl } from '../hooks/useSignedUrl';
import { colors } from '../theme';


// Fill the whole screen. (On the web a video only stretches with a real width and height;
// otherwise it shows at its own size in the top-left corner.)
const FILL = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' };
const SNAP_SECONDS = 10;

function VideoPlayer({ uri, isSnap, onReady, onEnd }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = !isSnap;
    p.play();
  });

  useEffect(() => {
    const status = player.addListener('statusChange', ({ status: s }) => {
      if (s === 'readyToPlay') onReady();
    });
    const end = player.addListener('playToEnd', () => onEnd?.());
    return () => {
      status.remove();
      end.remove();
    };
  }, [player]);

  return <VideoView player={player} style={FILL} contentFit="contain" nativeControls={!isSnap} />;
}

// Shows a photo or video; plays a snap once with a countdown, then closes.
export default function MediaViewer({ message, isSnap, onClose }) {
  const insets = useSafeAreaInsets();
  const url = useSignedUrl(message?.image_path);
  const uri = url ?? message?.local_uri ?? null;
  const isVideo = message?.media_kind === 'video' || message?.type === 'video';
  const [loaded, setLoaded] = useState(false);

  const close = () => {
    setLoaded(false);
    onClose();
  };

  const snapMs = isVideo ? Math.max(3000, message?.duration_ms || SNAP_SECONDS * 1000) : SNAP_SECONDS * 1000;

  return (
    <Modal visible={!!message} animationType="fade" onRequestClose={close} statusBarTranslucent>
      <Pressable style={styles.wrap} onPress={isSnap ? close : undefined}>
        {uri && isVideo ? (
          <VideoPlayer key={uri} uri={uri} isSnap={isSnap} onReady={() => setLoaded(true)} onEnd={isSnap ? close : undefined} />
        ) : uri ? (
          <Image
            source={url ? { uri, cacheKey: message?.image_path } : { uri }}
            style={FILL}
            contentFit="contain"
            transition={120}
            cachePolicy={isSnap ? 'none' : 'memory-disk'}
            onLoad={() => setLoaded(true)}
          />
        ) : null}
        {!loaded && <ActivityIndicator color={colors.snap} size="large" />}

        <View style={[styles.top, { paddingTop: insets.top + 10 }]} pointerEvents="box-none">
          {isSnap ? <CountdownRing running={loaded} duration={snapMs} onDone={close} /> : <View />}
          <Pressable onPress={close} style={styles.round} hitSlop={8} accessibilityLabel="Close">
            <Icon name="close" size={22} color="#fff" />
          </Pressable>
        </View>

        {isSnap && loaded && (
          <Txt size={14} color="#fff" style={[styles.note, { bottom: insets.bottom + 24 }]}>
            Tap anywhere to close. This snap won’t be viewable again.
          </Txt>
        )}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  note: { position: 'absolute', alignSelf: 'center', opacity: 0.8, textAlign: 'center', paddingHorizontal: 24 },
});
