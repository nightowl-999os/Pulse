import { Platform } from 'react-native';
import { supabase } from './supabase';
// null on the web, or in an older build without react-native-purchases.
import Purchases from './purchases';

// ======================================================================
// PULSE AURA: the paid membership.
// Payments go through Google Play, managed by RevenueCat (react-native-purchases).
// The server decides who is a member (profiles.aura_until), never the app.
// ======================================================================

export const AURA_COLORS = ['#7CF5FF', '#9C8CFF', '#FF7AD9', '#FFD36E', '#7CF5FF'];
export const AURA_GLOW = '#B9A4FF';
export const ENTITLEMENT = 'aura';

export const EFFECTS = [
  { key: 'confetti', label: 'Confetti', emoji: '🎉' },
  { key: 'fireworks', label: 'Fireworks', emoji: '🎆' },
  { key: 'hearts', label: 'Hearts', emoji: '💖' },
  { key: 'shake', label: 'Screen shake', emoji: '📳' },
];
export const effectOf = (key) => EFFECTS.find((e) => e.key === key) ?? null;

// Badges members can show after their name (the server checks this list too).
export const BADGES = [
  { key: 'gem', colors: ['#7CF5FF', '#9C8CFF', '#FF7AD9', '#FFD36E'], label: 'Aura' },
  { key: 'gem-gold', colors: ['#FFE7A3', '#FFC24B', '#FF9A3C'], label: 'Gold' },
  { key: 'gem-rose', colors: ['#FFC2E2', '#FF7AD9', '#E8364F'], label: 'Rose' },
  { key: 'gem-ice', colors: ['#E4FBFF', '#7CF5FF', '#3A7BFF'], label: 'Ice' },
  { key: 'gem-mint', colors: ['#D5FFE9', '#5CF2A6', '#0E8F5C'], label: 'Mint' },
  { key: 'gem-fire', colors: ['#FFE07A', '#FF7A3C', '#E8364F'], label: 'Fire' },
  { key: 'crown', emoji: '👑', label: 'Crown' },
  { key: 'fire', emoji: '🔥', label: 'Fire' },
  { key: 'diamond', emoji: '💎', label: 'Diamond' },
  { key: 'bolt', emoji: '⚡', label: 'Bolt' },
  { key: 'moon', emoji: '🌙', label: 'Moon' },
  { key: 'butterfly', emoji: '🦋', label: 'Butterfly' },
  { key: 'star', emoji: '🌟', label: 'Star' },
  { key: 'heart', emoji: '💖', label: 'Heart' },
  { key: 'rocket', emoji: '🚀', label: 'Rocket' },
  { key: 'skull', emoji: '💀', label: 'Skull' },
];
export const badgeOf = (key) => BADGES.find((b) => b.key === key) ?? BADGES[0];

// Voice notes: 5 minutes, or 15 with Aura.
export const VOICE_MAX_MS = 5 * 60 * 1000;
export const VOICE_MAX_MS_AURA = 15 * 60 * 1000;

export const PERKS = [
  { key: 'ring', icon: 'sparkle', title: 'Aura ring & badge', text: 'A living, glowing ring around your picture and a ✦ by your name. Everyone sees it.' },
  { key: 'effects', icon: 'send', title: 'Message effects', text: 'Send with confetti, fireworks, hearts or a screen shake. Hold the send button.' },
  { key: 'ghost', icon: 'eye', title: 'Ghost mode', text: 'Read without blue ticks, type without “typing…”, and hide when you’re online.' },
  { key: 'schedule', icon: 'hourglass', title: 'Schedule messages', text: 'Write now, send later. Birthday wishes at midnight, good mornings while you sleep.' },
  { key: 'edit', icon: 'edit', title: 'Edit any time', text: 'Fix any message whenever you like, not just for 15 minutes.' },
  { key: 'moments', icon: 'moments', title: 'Moments Pro', text: '48-hour moments, pin up to 3 on your profile, and see who rewatched.' },
  { key: 'badge', icon: 'star', title: 'Your own badge', text: 'Pick a crown, a flame, a diamond or a coloured gem to sit by your name. Everyone sees it.' },
  { key: 'stealth', icon: 'ghost', title: 'Stealth moments', text: 'Watch moments without showing up in their viewers list.' },
  { key: 'wallpaper', icon: 'image', title: 'Your chat wallpaper', text: 'Any photo as the background of your chats. Only you see it.' },
  { key: 'voice', icon: 'mic', title: 'Longer voice notes', text: 'Record up to 15 minutes instead of 5.' },
  { key: 'themes', icon: 'palette', title: 'Exclusive looks', text: 'Aura-only app themes and chat themes.' },
];

// "P1W" → "1 week", "P7D" → "7 days", "P1M" → "1 month".
function periodText(iso) {
  const m = /^P(\d+)([DWMY])$/.exec(iso || '');
  if (!m) return null;
  const n = Number(m[1]);
  const unit = { D: 'day', W: 'week', M: 'month', Y: 'year' }[m[2]];
  if (unit === 'week' && n === 1) return '7 days';
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

// A free trial on this plan, e.g. "7 days" (or null).
function trialOf(product) {
  const free = product?.defaultOption?.freePhase ?? null;
  if (free?.billingPeriod?.iso8601) return periodText(free.billingPeriod.iso8601);
  const intro = product?.introPrice;
  if (intro && Number(intro.price) === 0) {
    const unit = { DAY: 'D', WEEK: 'W', MONTH: 'M', YEAR: 'Y' }[intro.periodUnit] ?? null;
    if (unit) return periodText(`P${(intro.periodNumberOfUnits || 1) * (intro.cycles || 1)}${unit}`);
    return periodText(intro.period);
  }
  return null;
}

export const isActive = (until) => !!until && new Date(until).getTime() > Date.now();

// ---------- Google Play purchases (RevenueCat) ----------

function revenueCatKey() {
  try {
    const cfg = require('../config');
    return (Platform.OS === 'ios' ? cfg.REVENUECAT_IOS_KEY : cfg.REVENUECAT_ANDROID_KEY) || '';
  } catch {
    return '';
  }
}

// Why buying isn't possible here (or null if it is).
export function storeProblem() {
  if (Platform.OS === 'web') return 'web';
  if (!Purchases) return 'update';
  if (!revenueCatKey()) return 'soon';
  return null;
}

let configuredFor = null;
export async function initPurchases(uid) {
  if (storeProblem() || !uid) return false;
  try {
    if (!configuredFor) {
      Purchases.configure({ apiKey: revenueCatKey(), appUserID: uid });
    } else if (configuredFor !== uid) {
      await Purchases.logIn(uid);
    }
    configuredFor = uid;
    return true;
  } catch {
    return false;
  }
}

export async function logOutPurchases() {
  if (!Purchases || !configuredFor) return;
  try {
    await Purchases.logOut();
  } catch {}
  configuredFor = null;
}

// The plans on sale, cheapest period first: [{ id, label, price, perMonth, months, pkg }]
export async function loadPlans() {
  if (storeProblem()) return [];
  const offerings = await Purchases.getOfferings();
  const pkgs = offerings?.current?.availablePackages ?? [];
  const months = { MONTHLY: 1, TWO_MONTH: 2, THREE_MONTH: 3, SIX_MONTH: 6, ANNUAL: 12, WEEKLY: 0.25, LIFETIME: null };
  const label = { MONTHLY: 'Monthly', TWO_MONTH: '2 months', THREE_MONTH: '3 months', SIX_MONTH: '6 months', ANNUAL: 'Yearly', WEEKLY: 'Weekly', LIFETIME: 'Lifetime' };
  return pkgs
    .map((p) => {
      const m = months[p.packageType] ?? null;
      const price = p.product?.price ?? 0;
      return {
        id: p.identifier,
        label: label[p.packageType] ?? p.product?.title ?? 'Pulse Aura',
        price: p.product?.priceString ?? '',
        perMonth: m ? price / m : null,
        currency: p.product?.currencyCode ?? '',
        months: m,
        trial: trialOf(p.product),
        pkg: p,
      };
    })
    .sort((a, b) => (a.months ?? 999) - (b.months ?? 999));
}

// Tell our server to check with RevenueCat and save the membership.
export async function syncAura() {
  const { data, error } = await supabase.functions.invoke('aura', { body: {} });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data?.aura_until ?? null;
}

// Returns 'bought' | 'cancelled'.
export async function buyPlan(plan) {
  try {
    await Purchases.purchasePackage(plan.pkg);
  } catch (e) {
    if (e?.userCancelled) return 'cancelled';
    throw e;
  }
  await syncAura().catch(() => {});
  return 'bought';
}

// Returns true if an Aura membership was found.
export async function restorePurchases() {
  const info = await Purchases.restorePurchases();
  const active = !!info?.entitlements?.active?.[ENTITLEMENT];
  await syncAura().catch(() => {});
  return active;
}

// If Google Play says you're a member but our server hasn't caught up (e.g. a renewal), fix it.
export async function checkStoreMembership(serverActive) {
  if (storeProblem() || !configuredFor) return false;
  try {
    const info = await Purchases.getCustomerInfo();
    const storeActive = !!info?.entitlements?.active?.[ENTITLEMENT];
    if (storeActive !== serverActive) {
      await syncAura();
      return true;
    }
  } catch {}
  return false;
}

export const MANAGE_URL = 'https://play.google.com/store/account/subscriptions?package=com.rvxgiii.pulse';
