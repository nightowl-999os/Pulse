import React, { useState } from 'react';
import { View, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import Txt from './Txt';
import Icon from './Icon';
import { inviteOnWhatsApp, shareInvite } from '../lib/invite';
import { notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import { colors } from '../theme';
import { useReferrals } from '../lib/referrals';

const WA = '#25D366';

function WhatsAppLogo({ size = 22 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill="#fff"
        d="M12 2.2A9.8 9.8 0 0 0 3.6 17l-1.4 4.8 5-1.3A9.8 9.8 0 1 0 12 2.2Zm0 17.8a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 20Zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8.9c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.2.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.6.3 2.7 2.7 0 0 0-.9 2c0 1.2.9 2.3 1 2.5.1.2 1.7 2.6 4.2 3.7 1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.5-.3Z"
      />
    </Svg>
  );
}

// The big "Invite friends" card: WhatsApp first (that's where everyone is), then any other app.
// compact: a smaller version for the top of lists.
export default function InviteCard({ name, compact = false, style }) {
  const [busy, setBusy] = useState(null);
  const ref = useReferrals();

  const run = (kind) => async () => {
    setBusy(kind);
    try {
      if (kind === 'wa') await inviteOnWhatsApp(name);
      else {
        const r = await shareInvite(name);
        if (r === 'copied') notify('Invite copied', 'Paste it anywhere to invite your friends.');
      }
    } catch (e) {
      notify('Couldn’t make your invite', friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[styles.card, compact && { padding: 14 }, style]}>
      <LinearGradient colors={['rgba(123,92,255,0.35)', 'rgba(255,79,154,0.22)', 'rgba(37,211,102,0.12)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {!compact ? <Txt size={44} style={{ lineHeight: 54, textAlign: 'center' }}>💌</Txt> : null}
      <Txt weight="extrabold" size={compact ? 17 : 22} style={{ textAlign: compact ? 'left' : 'center' }}>
        {compact ? 'Bring your people to Pulse' : 'Invite your friends'}
      </Txt>
      <Txt size={compact ? 13 : 15} color={colors.textDim} style={{ textAlign: compact ? 'left' : 'center', lineHeight: compact ? 18 : 21 }}>
        Send them your link. They can chat with you straight from their browser, no download needed, and you’re synced the moment they join.
      </Txt>
      {ref ? <RewardProgress r={ref} /> : null}
      <Pressable onPress={run('wa')} disabled={!!busy} style={({ pressed }) => [styles.wa, pressed && { transform: [{ scale: 0.97 }] }]} accessibilityLabel="Invite friends on WhatsApp">
        {busy === 'wa' ? <ActivityIndicator color="#fff" /> : <WhatsAppLogo />}
        <Txt weight="extrabold" size={16} color="#fff">Invite on WhatsApp</Txt>
      </Pressable>
      <Pressable onPress={run('any')} disabled={!!busy} style={({ pressed }) => [styles.more, pressed && { backgroundColor: colors.glassPressed }]} accessibilityLabel="More ways to share your invite">
        {busy === 'any' ? <ActivityIndicator color={colors.text} /> : <Icon name="send" size={16} color={colors.text} />}
        <Txt weight="bold" size={14}>More ways to share</Txt>
      </Pressable>
    </View>
  );
}

// "2 of 3 friends joined → free week of Pulse Aura ✦"
function RewardProgress({ r }) {
  const per = r.per_reward || 3;
  const done = r.earned >= r.max_rewards;
  const inThisRound = done ? per : r.joined % per;
  return (
    <View style={styles.reward}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Txt size={16}>✦</Txt>
        <Txt weight="bold" size={13} style={{ flex: 1 }}>
          {done
            ? `You’ve earned all ${r.max_rewards} free weeks of Aura. Legend! 🎉`
            : `Every ${per} friends who join = 1 free week of Pulse Aura`}
        </Txt>
      </View>
      {!done ? (
        <>
          <View style={styles.dots}>
            {Array.from({ length: per }).map((_, i) => (
              <View key={i} style={[styles.dot, i < inThisRound && styles.dotOn]} />
            ))}
          </View>
          <Txt size={12} color={colors.textDim}>
            {inThisRound} of {per} joined
            {r.granted ? ` · ${r.granted} free week${r.granted === 1 ? '' : 's'} earned so far` : ''}
          </Txt>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  reward: {
    gap: 8, padding: 12, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.22)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)',
  },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.15)' },
  dotOn: { backgroundColor: '#FFD36E' },
  card: {
    gap: 10, padding: 22, borderRadius: 28, overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
  wa: {
    marginTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    height: 54, borderRadius: 27, backgroundColor: WA,
    shadowColor: WA, shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  more: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 23,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
});
