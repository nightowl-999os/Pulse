import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Pressable, Modal, ScrollView, ActivityIndicator, useWindowDimensions, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { SvgXml } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { EXPRESSIONS, stickerSvg, avatarStickerBody } from '../lib/avatar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import Sheet, { Grabber } from './Sheet';
import Txt from './Txt';
import Icon from './Icon';
import { Gradient } from './Glass';
import { STICKER_PACKS, myStickers, makeSticker, removeSticker, stickerUrl } from '../lib/stickers';
import { confirm, notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import { colors, gradients } from '../theme';

// Pick a sticker: the built-in packs, or your own ("Mine"), where you can also make new ones from photos.
export default function StickerSheet({ visible, myId, onClose, onPick }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState('pulse');
  const { profile } = useAuth();
  const navigation = useNavigation();
  const myAvatar = profile?.avatar_config ?? null;
  const [sendingMe, setSendingMe] = useState(null);
  // Your avatar pulling faces (only drawn when you open the "Me" tab).
  const meStickers = useMemo(() => {
    if (tab !== 'me' || !myAvatar) return [];
    return EXPRESSIONS.map((e) => {
      try {
        return { e, xml: stickerSvg(myAvatar, e) };
      } catch {
        return { e, xml: null };
      }
    });
  }, [tab, myAvatar]);

  const pickMe = async (e) => {
    setSendingMe(e.key);
    try {
      pick(await avatarStickerBody(myId, myAvatar, e));
    } catch (err) {
      notify('Sticker not sent', friendlyError(err));
    } finally {
      setSendingMe(null);
    }
  };
  const [mine, setMine] = useState(null);
  const [making, setMaking] = useState(false);
  const [editing, setEditing] = useState(false);
  const cell = Math.floor((Math.min(width, 560) - 32 - 3 * 10) / 4);

  const load = useCallback(() => {
    myStickers().then(setMine).catch(() => setMine([]));
  }, []);
  useEffect(() => {
    if (visible) {
      load();
      setEditing(false);
    }
  }, [visible]);

  const pick = (body) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onPick(body);
  };

  const make = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
    if (res.canceled || !res.assets?.length) return;
    setMaking(true);
    try {
      const a = res.assets[0];
      await makeSticker(myId, a.uri, a.mimeType ?? 'image/jpeg');
      load();
      setTab('mine');
    } catch (e) {
      notify('Sticker not made', friendlyError(e));
    } finally {
      setMaking(false);
    }
  };

  const remove = async (row) => {
    const ok = await confirm('Remove this sticker?', 'It’s removed from your stickers. Ones you already sent still show.', { confirmText: 'Remove', destructive: true });
    if (!ok) return;
    try {
      await removeSticker(row);
      load();
    } catch (e) {
      notify('Couldn’t remove it', friendlyError(e));
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingBottom: insets.bottom + 12, maxHeight: '70%' }}>
        <Grabber />
        <View style={styles.tabs}>
          {[['me', 'Me'], ...STICKER_PACKS.map((p) => [p.key, p.name]), ['mine', 'Mine']].map(([key, label]) => (
            <Pressable key={key} onPress={() => setTab(key)} style={{ flex: 1 }}>
              {tab === key ? (
                <Gradient colors={gradients.primary} horizontal style={styles.tab}>
                  <Txt weight="bold" size={14} color="#fff">{label}</Txt>
                </Gradient>
              ) : (
                <View style={[styles.tab, styles.tabOff]}>
                  <Txt weight="bold" size={14} color={colors.textDim}>{label}</Txt>
                </View>
              )}
            </Pressable>
          ))}
        </View>

        <ScrollView contentContainerStyle={styles.grid}>
          {tab === 'me' ? (
            myAvatar ? (
              meStickers.map(({ e, xml }) => (
                <Pressable
                  key={e.key}
                  onPress={() => pickMe(e)}
                  disabled={!!sendingMe}
                  accessibilityLabel={`Send your ${e.label} sticker`}
                  style={({ pressed }) => [{ width: cell, height: cell, alignItems: 'center', justifyContent: 'center' }, pressed && { transform: [{ scale: 0.9 }] }]}
                >
                  {sendingMe === e.key ? <ActivityIndicator color={colors.pink} /> : xml ? <SvgXml xml={xml} width={cell} height={cell} /> : null}
                </Pressable>
              ))
            ) : (
              <View style={styles.meEmpty}>
                <Txt size={40}>🧑‍🎨</Txt>
                <Txt weight="bold" size={16}>Make your avatar to get stickers of you</Txt>
                <Txt size={13} color={colors.textDim} style={{ textAlign: 'center' }}>
                  You’ll get stickers of your avatar laughing, in love, shocked and more.
                </Txt>
                <Pressable onPress={() => { onClose(); navigation.navigate('AvatarMaker'); }}>
                  <Gradient colors={gradients.primary} horizontal style={styles.meBtn}>
                    <Txt weight="bold" size={14} color="#fff">Create your avatar</Txt>
                  </Gradient>
                </Pressable>
              </View>
            )
          ) : tab !== 'mine' ? (
            (STICKER_PACKS.find((p) => p.key === tab)?.stickers ?? []).map((s) => (
              <Pressable key={s.id} onPress={() => pick(`pulse:${s.id}`)} style={({ pressed }) => [{ width: cell, height: cell }, pressed && { transform: [{ scale: 0.9 }] }]}>
                <Image source={s.src} style={{ width: '100%', height: '100%' }} contentFit="contain" />
              </Pressable>
            ))
          ) : (
            <>
              <Pressable onPress={make} disabled={making} style={[styles.makeTile, { width: cell, height: cell }]} accessibilityLabel="Make a sticker from a photo">
                {making ? <ActivityIndicator color={colors.pink} /> : (
                  <>
                    <Icon name="plus" size={26} color={colors.text} />
                    <Txt weight="bold" size={11} color={colors.textDim}>Make one</Txt>
                  </>
                )}
              </Pressable>
              {mine === null ? (
                <ActivityIndicator color={colors.pink} style={{ margin: 20 }} />
              ) : (
                mine.map((row) => (
                  <View key={row.id} style={{ width: cell, height: cell }}>
                    <Pressable
                      onPress={() => (editing ? remove(row) : pick(`mine:${row.path}`))}
                      style={({ pressed }) => [styles.mineTile, pressed && { transform: [{ scale: 0.9 }] }]}
                    >
                      <Image source={{ uri: stickerUrl(row.path) }} style={styles.mineImg} contentFit="cover" />
                    </Pressable>
                    {editing && (
                      <Pressable onPress={() => remove(row)} style={styles.removeDot} hitSlop={6} accessibilityLabel="Remove sticker">
                        <Icon name="close" size={13} color="#fff" />
                      </Pressable>
                    )}
                  </View>
                ))
              )}
            </>
          )}
        </ScrollView>

        {tab === 'mine' && (
          <View style={styles.footer}>
            <Txt size={12} color={colors.textDim} style={{ flex: 1 }}>
              {mine?.length ? `${mine.length} of 120 stickers` : 'Make stickers from your photos, or save ones friends send you.'}
            </Txt>
            {mine?.length ? (
              <Pressable onPress={() => setEditing(!editing)} hitSlop={8}>
                <Txt weight="bold" size={14} color={editing ? colors.online : colors.accent}>{editing ? 'Done' : 'Edit'}</Txt>
              </Pressable>
            ) : null}
          </View>
        )}
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginBottom: 10 },
  tab: { paddingVertical: 10, borderRadius: 999, alignItems: 'center' },
  tabOff: { backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  makeTile: {
    borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.glassBorder,
    alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  mineTile: { flex: 1, borderRadius: 18, borderWidth: 3, borderColor: '#fff', overflow: 'hidden', backgroundColor: '#fff' },
  mineImg: { width: '100%', height: '100%' },
  removeDot: {
    position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12,
    backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.gap,
  },
  meEmpty: { width: '100%', alignItems: 'center', gap: 8, paddingVertical: 24, paddingHorizontal: 20 },
  meBtn: { marginTop: 6, paddingHorizontal: 20, paddingVertical: 11, borderRadius: 999 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 6 },
});
