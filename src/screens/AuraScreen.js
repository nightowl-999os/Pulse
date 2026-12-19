import React, { useEffect, useRef, useState } from 'react';
import { View, ScrollView, Pressable, Switch, ActivityIndicator, Linking, Animated, Easing, Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useAuth } from '../context/AuthContext';
import { useAura } from '../context/AuraContext';
import { notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import { dateTimeLabel } from '../lib/format';
import { LINKS } from '../config';
import {
  AURA_COLORS, PERKS, BADGES, MANAGE_URL, storeProblem, loadPlans, buyPlan, restorePurchases,
} from '../lib/aura';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { supabase } from '../lib/supabase';
import { setMyWallpaper, useMyWallpaper } from '../lib/myWallpaper';
import { AuraGem } from '../components/AuraTag';
import NameBadge from '../components/NameBadge';
import InviteCard from '../components/InviteCard';
import ScreenHeader from '../components/ScreenHeader';
import Avatar from '../components/Avatar';
import GradientText from '../components/GradientText';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import EffectOverlay from '../components/EffectOverlay';
import { colors } from '../theme';

const native = Platform.OS !== 'web';
const INK = '#1A1030';

// Slow drifting glow behind the page.
function AuraSky() {
  const { width, height } = useWindowDimensions();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 7000, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
        Animated.timing(t, { toValue: 0, duration: 7000, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);
  const blob = (color, x, y, size, dx, dy) => (
    <Animated.View
      style={{
        position: 'absolute', left: x, top: y, width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: 0.32,
        transform: [
          { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) },
        ],
      }}
    />
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={['#1A1240', '#0B0820', '#06040F']} style={StyleSheet.absoluteFill} />
      {blob('#7CF5FF', -width * 0.3, -width * 0.2, width * 0.9, 30, 40)}
      {blob('#FF7AD9', width * 0.45, height * 0.18, width * 0.8, -40, 30)}
      {blob('#9C8CFF', -width * 0.2, height * 0.55, width * 0.9, 40, -30)}
      {blob('#FFD36E', width * 0.5, height * 0.8, width * 0.6, -20, -40)}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,4,15,0.35)' }]} />
    </View>
  );
}

function GlassCard({ children, style }) {
  return (
    <View style={[styles.card, style]}>
      <LinearGradient colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.02)']} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 0.8 }} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

function GhostRow({ icon, title, text, value, onChange, last }) {
  return (
    <View style={[styles.ghostRow, !last && styles.divider]}>
      <Icon name={icon} size={20} color="#E9E2FF" />
      <View style={{ flex: 1 }}>
        <Txt weight="bold" size={15}>{title}</Txt>
        <Txt size={12} color={colors.textDim}>{text}</Txt>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: 'rgba(255,255,255,0.18)', true: '#9C8CFF' }}
        thumbColor={value ? '#FFFFFF' : '#CFCBE6'}
      />
    </View>
  );
}

// Pick the badge that sits after your name.
function BadgePicker({ value, onPick, busy }) {
  return (
    <View style={styles.badgeGrid}>
      {BADGES.map((b) => {
        const on = (value ?? 'gem') === b.key;
        return (
          <Pressable
            key={b.key}
            onPress={() => onPick(b.key)}
            disabled={busy}
            style={({ pressed }) => [styles.badgeCell, on && styles.badgeOn, pressed && { transform: [{ scale: 0.92 }] }]}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${b.label} badge`}
          >
            <AuraGem size={26} badge={b.key} />
          </Pressable>
        );
      })}
    </View>
  );
}

export default function AuraScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { profile, refreshProfile } = useAuth();
  const { isAura, auraUntil, ghostSettings, setGhost, refresh } = useAura();
  const wallpaper = useMyWallpaper();
  const [badgeBusy, setBadgeBusy] = useState(false);

  const pickBadge = async (key) => {
    if (badgeBusy || key === (profile?.aura_badge ?? 'gem')) return;
    Haptics.selectionAsync().catch(() => {});
    setBadgeBusy(true);
    try {
      const { error } = await supabase.from('profiles').update({ aura_badge: key === 'gem' ? null : key }).eq('id', profile.id);
      if (error) throw error;
      await refreshProfile();
    } catch (e) {
      notify('Couldn’t change your badge', friendlyError(e));
    } finally {
      setBadgeBusy(false);
    }
  };

  const pickWallpaper = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: true, aspect: [9, 16], quality: 0.45, base64: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      const data = a.base64 ? `data:${a.mimeType || 'image/jpeg'};base64,${a.base64}` : a.uri;
      await setMyWallpaper(data);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      notify('Couldn’t set that wallpaper', friendlyError(e));
    }
  };
  const problem = storeProblem();

  const [plans, setPlans] = useState(null); // null = loading
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [party, setParty] = useState(null);

  useEffect(() => {
    if (problem || isAura) return setPlans([]);
    loadPlans()
      .then((list) => {
        setPlans(list);
        setSelected(list.find((p) => p.months === 12)?.id ?? list[0]?.id ?? null);
      })
      .catch(() => setPlans([]));
  }, [isAura]);

  const monthly = plans?.find((p) => p.months === 1);
  const saving = (p) =>
    monthly && p.months && p.months > 1 && monthly.perMonth
      ? Math.round((1 - p.perMonth / monthly.perMonth) * 100)
      : 0;

  const celebrate = () => {
    setParty({ key: `aura-${Date.now()}`, effect: 'fireworks' });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const subscribe = async () => {
    const plan = plans?.find((p) => p.id === selected);
    if (!plan) return;
    setBusy(true);
    try {
      const result = await buyPlan(plan);
      if (result === 'bought') {
        await refresh();
        celebrate();
        notify('Welcome to Pulse Aura ✦', 'Your glow is on. Hold the send button in any chat to try message effects.');
      }
    } catch (e) {
      notify('Purchase didn’t go through', friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setBusy(true);
    try {
      const found = await restorePurchases();
      await refresh();
      if (found) {
        celebrate();
        notify('Aura restored ✦', 'Your membership is back on this phone.');
      } else {
        notify('Nothing to restore', 'We couldn’t find a Pulse Aura membership on this Google account.');
      }
    } catch (e) {
      notify('Couldn’t restore', friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const toggle = (key) => async (v) => {
    Haptics.selectionAsync().catch(() => {});
    try {
      await setGhost({ [key]: v });
    } catch (e) {
      notify('Couldn’t change that', friendlyError(e));
    }
  };

  const lifetime = auraUntil && new Date(auraUntil).getFullYear() > 2900;

  return (
    <View style={{ flex: 1, backgroundColor: '#06040F' }}>
      <AuraSky />
      <ScreenHeader title="" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 18 }}>
        {/* Hero */}
        <View style={{ alignItems: 'center', gap: 8, marginTop: 4 }}>
          <Avatar name={profile?.display_name ?? ''} uri={profile?.avatar_url} size={104} ring aura />
          <GradientText colors={AURA_COLORS.slice(0, 4)} weight="extrabold" size={40} style={{ letterSpacing: -1.2, lineHeight: 50 }}>
            Pulse Aura
          </GradientText>
          <Txt size={16} color={colors.textDim} style={{ textAlign: 'center', lineHeight: 22 }}>
            {isAura ? 'You’re glowing. Here’s everything you’ve unlocked.' : 'Glow different. Effects, ghost mode, scheduled messages and more.'}
          </Txt>
          {isAura ? (
            <LinearGradient colors={AURA_COLORS.slice(0, 4)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.memberPill}>
              <Txt weight="extrabold" size={13} color={INK}>
                ✦ {lifetime ? 'Aura for life' : `Active · renews or ends ${dateTimeLabel(auraUntil)}`}
              </Txt>
            </LinearGradient>
          ) : null}
        </View>

        {/* Ghost mode (members) */}
        {isAura ? (
          <View style={{ gap: 8 }}>
            <Txt weight="bold" size={13} color={colors.textDim} style={{ paddingHorizontal: 6 }}>GHOST MODE</Txt>
            <GlassCard>
              <GhostRow icon="eye" title="Hide read receipts" text="People won’t see blue ✓✓ when you read." value={ghostSettings.ghost_receipts} onChange={toggle('ghost_receipts')} />
              <GhostRow icon="edit" title="Hide typing" text="No “typing…” while you write." value={ghostSettings.ghost_typing} onChange={toggle('ghost_typing')} />
              <GhostRow icon="ghost" title="Hide when I’m online" text="No “online” or “here now”, and your last seen stops updating." value={ghostSettings.ghost_online} onChange={toggle('ghost_online')} />
              <GhostRow icon="moments" title="Stealth moments" text="Watch moments without showing up in their viewers list." value={ghostSettings.ghost_moments} onChange={toggle('ghost_moments')} last />
            </GlassCard>
          </View>
        ) : null}

        {/* Badge (members) */}
        {isAura ? (
          <View style={{ gap: 8 }}>
            <Txt weight="bold" size={13} color={colors.textDim} style={{ paddingHorizontal: 6 }}>YOUR BADGE</Txt>
            <GlassCard style={{ padding: 14, gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center' }}>
                <Txt weight="extrabold" size={18}>{profile?.display_name}</Txt>
                <NameBadge badge={profile?.badge} aura auraBadge={profile?.aura_badge ?? null} size={18} />
              </View>
              <BadgePicker value={profile?.aura_badge} onPick={pickBadge} busy={badgeBusy} />
              <Txt size={12} color={colors.textFaint} style={{ textAlign: 'center' }}>Shows by your name everywhere in Pulse.</Txt>
            </GlassCard>
          </View>
        ) : null}

        {/* Chat wallpaper (members) */}
        {isAura ? (
          <View style={{ gap: 8 }}>
            <Txt weight="bold" size={13} color={colors.textDim} style={{ paddingHorizontal: 6 }}>CHAT WALLPAPER</Txt>
            <GlassCard style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={styles.wallThumb}>
                {wallpaper ? <Image source={{ uri: wallpaper }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="image" size={22} color="#E9E2FF" />}
              </View>
              <View style={{ flex: 1, gap: 8 }}>
                <Txt size={13} color={colors.textDim}>Your photo behind every chat, on this device. Only you see it.</Txt>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable onPress={pickWallpaper} style={styles.smallBtn}><Txt weight="bold" size={13}>{wallpaper ? 'Change' : 'Choose photo'}</Txt></Pressable>
                  {wallpaper ? (
                    <Pressable onPress={() => setMyWallpaper(null).catch(() => {})} style={styles.smallBtn}><Txt weight="bold" size={13}>Remove</Txt></Pressable>
                  ) : null}
                </View>
              </View>
            </GlassCard>
          </View>
        ) : null}

        {/* Free weeks for inviting friends */}
        <View style={{ gap: 8 }}>
          <Txt weight="bold" size={13} color={colors.textDim} style={{ paddingHorizontal: 6 }}>GET AURA FREE</Txt>
          <InviteCard compact name={profile?.display_name} />
        </View>

        {/* Perks */}
        <View style={{ gap: 8 }}>
          <Txt weight="bold" size={13} color={colors.textDim} style={{ paddingHorizontal: 6 }}>{isAura ? 'YOUR PERKS' : 'WHAT YOU GET'}</Txt>
          <GlassCard>
            {PERKS.map((p, i) => (
              <View key={p.key} style={[styles.perk, i < PERKS.length - 1 && styles.divider]}>
                <LinearGradient colors={i % 2 ? ['#FF7AD9', '#9C8CFF'] : ['#7CF5FF', '#9C8CFF']} style={styles.perkIcon}>
                  <Icon name={p.icon} size={18} color="#fff" />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Txt weight="bold" size={15}>{p.title}</Txt>
                  <Txt size={13} color={colors.textDim} style={{ lineHeight: 18 }}>{p.text}</Txt>
                </View>
              </View>
            ))}
          </GlassCard>
        </View>

        {/* Buy / manage */}
        {isAura ? (
          <View style={{ gap: 10 }}>
            {Platform.OS !== 'web' && !lifetime ? (
              <Pressable onPress={() => Linking.openURL(MANAGE_URL).catch(() => {})} style={styles.ghostBtn}>
                <Txt weight="bold" size={15}>Manage subscription in Google Play</Txt>
              </Pressable>
            ) : null}
            <Txt size={12} color={colors.textFaint} style={{ textAlign: 'center' }}>
              Tip: hold the send button in any chat for effects and scheduling.
            </Txt>
          </View>
        ) : problem === 'web' ? (
          <GlassCard style={{ padding: 16, gap: 6, alignItems: 'center' }}>
            <Txt weight="bold" size={16}>Get Aura in the Pulse app</Txt>
            <Txt size={13} color={colors.textDim} style={{ textAlign: 'center' }}>
              Memberships are bought through Google Play. Once you have Aura, it works here on the web too.
            </Txt>
          </GlassCard>
        ) : problem === 'update' ? (
          <GlassCard style={{ padding: 16, gap: 6, alignItems: 'center' }}>
            <Txt weight="bold" size={16}>Update Pulse to get Aura</Txt>
            <Txt size={13} color={colors.textDim} style={{ textAlign: 'center' }}>Get the latest version from Google Play, then come back here.</Txt>
          </GlassCard>
        ) : problem === 'soon' ? (
          <GlassCard style={{ padding: 16, gap: 6, alignItems: 'center' }}>
            <Txt weight="bold" size={16}>Pulse Aura is almost here ✦</Txt>
            <Txt size={13} color={colors.textDim} style={{ textAlign: 'center' }}>Memberships open soon. Stay tuned.</Txt>
          </GlassCard>
        ) : plans === null ? (
          <ActivityIndicator color="#E9E2FF" style={{ margin: 20 }} />
        ) : !plans.length ? (
          <GlassCard style={{ padding: 16, gap: 6, alignItems: 'center' }}>
            <Txt weight="bold" size={16}>Couldn’t load prices</Txt>
            <Txt size={13} color={colors.textDim} style={{ textAlign: 'center' }}>Check your connection and try again in a moment.</Txt>
          </GlassCard>
        ) : (
          <View style={{ gap: 10 }}>
            {plans.map((p) => {
              const on = p.id === selected;
              const off = saving(p);
              return (
                <Pressable key={p.id} onPress={() => setSelected(p.id)} accessibilityLabel={`${p.label}, ${p.price}`}>
                  <View style={[styles.plan, on && styles.planOn]}>
                    <View style={[styles.radio, on && { borderColor: '#E9E2FF' }]}>{on ? <View style={styles.radioDot} /> : null}</View>
                    <View style={{ flex: 1 }}>
                      <Txt weight="extrabold" size={16}>{p.label}</Txt>
                      {p.trial ? (
                        <Txt weight="bold" size={12} color="#7CF5FF">{`${p.trial} free, then ${p.price}`}</Txt>
                      ) : p.months && p.months > 1 && p.perMonth ? (
                        <Txt size={12} color={colors.textDim}>{`≈ ${p.currency} ${p.perMonth.toFixed(2)} a month`}</Txt>
                      ) : null}
                    </View>
                    {off > 0 ? (
                      <LinearGradient colors={AURA_COLORS.slice(0, 3)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.save}>
                        <Txt weight="extrabold" size={11} color={INK}>SAVE {off}%</Txt>
                      </LinearGradient>
                    ) : null}
                    <Txt weight="extrabold" size={16}>{p.price}</Txt>
                  </View>
                </Pressable>
              );
            })}
            <Pressable onPress={subscribe} disabled={busy || !selected} style={({ pressed }) => [pressed && { transform: [{ scale: 0.98 }] }, (busy || !selected) && { opacity: 0.6 }]}>
              <LinearGradient colors={AURA_COLORS.slice(0, 4)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.buy}>
                {busy ? (
                  <ActivityIndicator color={INK} />
                ) : (
                  <Txt weight="extrabold" size={17} color={INK}>
                    {plans.find((p) => p.id === selected)?.trial ? `Try ${plans.find((p) => p.id === selected).trial} free ✦` : 'Get Pulse Aura ✦'}
                  </Txt>
                )}
              </LinearGradient>
            </Pressable>
            <Pressable onPress={restore} disabled={busy} style={{ alignSelf: 'center', padding: 8 }}>
              <Txt weight="semibold" size={14} color={colors.textDim}>Restore purchases</Txt>
            </Pressable>
            <Txt size={11} color={colors.textFaint} style={{ textAlign: 'center', lineHeight: 16 }}>
              {plans.find((p) => p.id === selected)?.trial
                ? `Free for ${plans.find((p) => p.id === selected).trial}, then ${plans.find((p) => p.id === selected).price} each ${plans.find((p) => p.id === selected).months === 12 ? 'year' : 'month'} through Google Play. Cancel before the trial ends and you won’t be charged. `
                : 'Billed through Google Play. '}
              Renews automatically until you cancel. Cancel any time in Google Play → Subscriptions.
            </Txt>
          </View>
        )}

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
          <Pressable onPress={() => Linking.openURL(LINKS.terms).catch(() => {})}><Txt size={12} color={colors.textDim}>Terms</Txt></Pressable>
          <Pressable onPress={() => Linking.openURL(LINKS.privacy).catch(() => {})}><Txt size={12} color={colors.textDim}>Privacy</Txt></Pressable>
        </View>
      </ScrollView>
      <EffectOverlay play={party} onDone={() => setParty(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  memberPill: { marginTop: 4, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
  ghostRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  perkIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  plan: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.14)',
  },
  planOn: { borderColor: '#E9E2FF', backgroundColor: 'rgba(185,164,255,0.16)' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: 'rgba(255,255,255,0.4)', alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: '#E9E2FF' },
  save: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  buy: { height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  badgeCell: {
    width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1.5, borderColor: 'transparent',
  },
  badgeOn: { borderColor: '#E9E2FF', backgroundColor: 'rgba(185,164,255,0.2)' },
  wallThumb: {
    width: 64, height: 100, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
  smallBtn: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  ghostBtn: {
    alignItems: 'center', paddingVertical: 14, borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
});
