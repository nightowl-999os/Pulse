import React from 'react';
import { View, Pressable, Modal, ScrollView, useWindowDimensions, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Sheet, { Grabber } from './Sheet';
import Txt from './Txt';
import ChatWallpaper from './ChatWallpaper';
import AuraTag from './AuraTag';
import { useAura } from '../context/AuraContext';
import { CHAT_THEMES, backdrop, gradients } from '../theme';
import { colors } from '../theme';

function Preview({ theme, width }) {
  const height = Math.round(width * 1.25);
  const mine = theme.follows ? gradients.mine : theme.mine;
  return (
    <View style={{ width, height, borderRadius: 18, overflow: 'hidden' }}>
      {theme.follows ? (
        <LinearGradient colors={[backdrop.top, backdrop.mid, colors.base]} style={StyleSheet.absoluteFill} />
      ) : (
        <ChatWallpaper theme={theme} preview />
      )}
      <View style={{ flex: 1, justifyContent: 'flex-end', padding: 8, gap: 5 }}>
        <View style={[styles.bubble, styles.theirs]} />
        <LinearGradient colors={mine} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.bubble, styles.mine]} />
        <LinearGradient colors={mine} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.bubble, styles.mine, { width: '45%' }]} />
      </View>
    </View>
  );
}

// Pick a theme for this chat. Everyone in the chat sees it.
// Aura-only themes call onLocked for people who aren't members.
export default function ChatThemeSheet({ visible, current, onClose, onPick, onLocked }) {
  const insets = useSafeAreaInsets();
  const { isAura } = useAura();
  const { width } = useWindowDimensions();
  const cell = Math.floor((Math.min(width, 560) - 32 - 2 * 12) / 3);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
      <Sheet style={{ paddingTop: 10, paddingBottom: insets.bottom + 12, maxHeight: '80%' }}>
        <Grabber />
        <View style={{ paddingHorizontal: 18, marginBottom: 10 }}>
          <Txt weight="extrabold" size={20}>Chat theme</Txt>
          <Txt size={13} color={colors.textDim}>Everyone in this chat sees the theme you pick.</Txt>
        </View>
        <ScrollView contentContainerStyle={styles.grid}>
          {CHAT_THEMES.map((th) => {
            const on = (current ?? 'default') === th.key;
            return (
              <Pressable key={th.key} onPress={() => (th.aura && !isAura && !on ? onLocked?.() : onPick(th))} style={({ pressed }) => [{ width: cell }, pressed && { transform: [{ scale: 0.95 }] }]} accessibilityLabel={`${th.name} theme`}>
                <View style={[styles.frame, on && styles.frameOn]}>
                  <Preview theme={th} width={cell - 6} />
                  {th.aura ? <AuraTag locked={!isAura} style={{ position: 'absolute', left: 9, top: 9 }} /> : null}
                </View>
                <Txt weight={on ? 'extrabold' : 'semibold'} size={13} style={{ textAlign: 'center', marginTop: 6 }} numberOfLines={1}>
                  {th.emoji} {th.name}
                </Txt>
              </Pressable>
            );
          })}
        </ScrollView>
      </Sheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  frame: { padding: 3, borderRadius: 21, borderWidth: 2, borderColor: 'transparent' },
  frameOn: { borderColor: '#fff' },
  bubble: { height: 14, borderRadius: 7 },
  theirs: { width: '60%', backgroundColor: 'rgba(255,255,255,0.22)' },
  mine: { width: '62%', alignSelf: 'flex-end' },
});
