import { Platform, Linking, Share } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

// Where Pulse lives. Invite links open the web version, so friends can start chatting in their
// browser without installing anything; the web version then nudges them to get the app.
function cfg(name, fallback) {
  try {
    return require('../config')[name] || fallback;
  } catch {
    return fallback;
  }
}
export const WEB_URL = cfg('WEB_URL', 'https://pulse-n-web.netlify.app');
export const PLAY_URL = cfg('PLAY_URL', 'https://play.google.com/store/apps/details?id=com.rvxgiii.pulse');

const PENDING_KEY = 'pulse:v1:invite';

const must = ({ data, error }) => {
  if (error) throw error;
  return data;
};

// Your invite code, remembered per account (so switching accounts never shares the wrong link).
const myCodes = {};
export async function getInviteCode() {
  const { data } = await supabase.auth.getSession();
  const uid = data?.session?.user?.id;
  if (!uid) throw new Error('Log in first');
  if (!myCodes[uid]) myCodes[uid] = must(await supabase.rpc('my_invite_code'));
  return myCodes[uid];
}

export const inviteLink = (code) => `${WEB_URL}/?invite=${encodeURIComponent(code)}`;

export const inviteMessage = (code, name) =>
  `Hey! I'm on Pulse 💜 Chat, snaps, moments and calls, only with people you sync with. ` +
  `Tap to chat with me (no download needed): ${inviteLink(code)}` +
  (name ? `\n\n— ${name}` : '');

// Opens WhatsApp with the invite ready to send. Falls back to the phone's share sheet.
export async function inviteOnWhatsApp(name) {
  const text = encodeURIComponent(inviteMessage(await getInviteCode(), name));
  if (Platform.OS === 'web') {
    window.open(`https://wa.me/?text=${text}`, '_blank');
    return;
  }
  const app = `whatsapp://send?text=${text}`;
  try {
    await Linking.openURL(app);
  } catch {
    await shareInvite(name);
  }
}

// Any app: SMS, Instagram, Telegram, email…
export async function shareInvite(name) {
  const code = await getInviteCode();
  const message = inviteMessage(code, name);
  if (Platform.OS === 'web') {
    if (navigator.share) {
      try {
        await navigator.share({ text: message });
        return 'shared';
      } catch {
        return 'cancelled';
      }
    }
    try {
      await navigator.clipboard.writeText(message);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
  await Share.share({ message });
  return 'shared';
}

// ---------- the person who received the link ----------

// Web: remember ?invite=… from the address bar (before they sign up or log in), then tidy the URL.
export async function captureInviteFromUrl() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    const code = (url.searchParams.get('invite') || '').trim().toLowerCase();
    if (!/^[a-z0-9]{8,16}$/.test(code)) return null;
    await AsyncStorage.setItem(PENDING_KEY, code);
    url.searchParams.delete('invite');
    window.history.replaceState(null, '', url.pathname + (url.search || '') + url.hash);
    return code;
  } catch {
    return null;
  }
}

export async function pendingInvite() {
  try {
    return await AsyncStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
}

export async function clearPendingInvite() {
  try {
    await AsyncStorage.removeItem(PENDING_KEY);
  } catch {}
}

// Who sent it (works before signing up).
export async function invitePreview(code) {
  const rows = must(await supabase.rpc('invite_preview', { p_code: code }));
  return rows?.[0] ?? null;
}

// Syncs you with the inviter and returns { chat_id, user_id, username, display_name, avatar_url, badge } (or null).
export async function redeemInvite(code) {
  const rows = must(await supabase.rpc('redeem_invite', { p_code: code }));
  return rows?.[0] ?? null;
}

// Web only: is this an iPhone/iPad? (No Play Store there.)
export function isAppleWeb() {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// Web only: opened from the home screen as its own app (not in a browser tab).
export function isStandaloneWeb() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  } catch {
    return false;
  }
}

// On the web, read the invite from the address bar as soon as Pulse loads.
export const inviteCaptured = Platform.OS === 'web' ? captureInviteFromUrl() : Promise.resolve(null);
