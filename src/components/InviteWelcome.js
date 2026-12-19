import React, { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Avatar from './Avatar';
import Txt from './Txt';
import { inviteCaptured, pendingInvite, invitePreview } from '../lib/invite';
import { colors, gradients } from '../theme';

// "Amara invited you to Pulse": shown on the login and sign-up screens when someone opened an invite link.
export default function InviteWelcome({ onCreate, style }) {
  const [inviter, setInviter] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      await inviteCaptured;
      const code = await pendingInvite();
      if (!code) return;
      const who = await invitePreview(code).catch(() => null);
      if (alive && who) setInviter(who);
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!inviter) return null;
  return (
    <View style={[styles.card, style]}>
      <LinearGradient colors={['rgba(123,92,255,0.35)', 'rgba(255,79,154,0.2)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Avatar name={inviter.display_name} uri={inviter.avatar_url} size={48} ring />
      <View style={{ flex: 1 }}>
        <Txt weight="extrabold" size={16}>{inviter.display_name} invited you 💌</Txt>
        <Txt size={13} color={colors.textDim} style={{ lineHeight: 18 }}>
          {onCreate ? 'Make an account and you’ll land straight in your chat with them.' : 'Once you’re in, you’ll be synced and chatting right away.'}
        </Txt>
        {onCreate ? (
          <Pressable onPress={onCreate} style={({ pressed }) => [{ alignSelf: 'flex-start', marginTop: 8 }, pressed && { transform: [{ scale: 0.97 }] }]}>
            <LinearGradient colors={gradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.btn}>
              <Txt weight="extrabold" size={14} color="#fff">Create my account</Txt>
            </LinearGradient>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 24, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  btn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
});
