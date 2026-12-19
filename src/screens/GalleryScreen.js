import React, { useEffect, useState } from 'react';
import { View, FlatList, Pressable, useWindowDimensions, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import Glass, { Gradient } from '../components/Glass';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import MediaViewer from '../components/MediaViewer';
import { Skeleton } from '../components/ui';
import { useSignedUrl } from '../hooks/useSignedUrl';
import { fetchMoments } from '../lib/api';
import { duration, dayLabel } from '../lib/format';
import { colors, gradients } from '../theme';

const GAP = 3;

function Tile({ item, size, onOpen }) {
  const path = item.type === 'video' ? item.thumb_path : item.image_path;
  const url = useSignedUrl(path);
  return (
    <Pressable onPress={() => onOpen(item)} style={({ pressed }) => [{ width: size, height: size }, pressed && { opacity: 0.8 }]}>
      {url ? (
        <Image source={{ uri: url, cacheKey: path }} style={{ width: size, height: size }} contentFit="cover" transition={150} recyclingKey={item.id} />
      ) : (
        <Gradient colors={['#2B1E5C', '#150E33']} style={{ width: size, height: size }} />
      )}
      {item.type === 'video' && (
        <View style={styles.videoTag}>
          <Icon name="play" size={11} color="#fff" />
          {item.duration_ms ? <Txt weight="bold" size={11} color="#fff" style={{ lineHeight: 14 }}>{duration(item.duration_ms)}</Txt> : null}
        </View>
      )}
    </Pressable>
  );
}

// Every photo and video you've shared in one chat, as an album.
export default function GalleryScreen({ route, navigation }) {
  const { chatId, other } = route.params;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [items, setItems] = useState(null);
  const [viewing, setViewing] = useState(null);
  const size = Math.floor((width - GAP * 2) / 3);

  useEffect(() => {
    fetchMoments(chatId).then(setItems).catch(() => setItems([]));
  }, [chatId]);

  const first = items?.length ? items[items.length - 1] : null;

  return (
    <Screen>
      <ScreenHeader onBack={() => navigation.goBack()}>
        <Txt weight="bold" size={18} numberOfLines={1}>Gallery with {other.display_name}</Txt>
        {items?.length ? (
          <Txt size={12} color={colors.textDim}>
            {items.length} item{items.length === 1 ? '' : 's'} · since {dayLabel(first.created_at)}
          </Txt>
        ) : null}
      </ScreenHeader>

      {items === null ? (
        <View style={styles.grid}>
          {Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} width={size} height={size} radius={0} />
          ))}
        </View>
      ) : (
        <FlatList
          data={items}
          numColumns={3}
          keyExtractor={(m) => m.id}
          columnWrapperStyle={{ gap: GAP }}
          contentContainerStyle={{ gap: GAP, paddingBottom: insets.bottom + 20, flexGrow: 1 }}
          renderItem={({ item }) => <Tile item={item} size={size} onOpen={setViewing} />}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Glass radius={28} style={styles.empty}>
                <Gradient colors={gradients.cool} style={styles.emptyIcon}>
                  <Icon name="grid" size={30} color="#fff" />
                </Gradient>
                <Txt weight="extrabold" size={20}>Nothing shared yet</Txt>
                <Txt size={14} color={colors.textDim} style={{ textAlign: 'center' }}>
                  Photos and videos you and {other.display_name} send each other will collect here. Snaps and time capsules stay private.
                </Txt>
              </Glass>
            </View>
          }
        />
      )}

      <MediaViewer message={viewing} isSnap={false} onClose={() => setViewing(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  videoTag: {
    position: 'absolute', left: 6, bottom: 6, flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)',
  },
  emptyWrap: { flex: 1, justifyContent: 'center', padding: 22 },
  empty: { alignItems: 'center', gap: 10, padding: 26 },
  emptyIcon: { width: 70, height: 70, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
});
