import { Platform } from 'react-native';
import { supabase } from './supabase';
import { isAppleWeb, isStandaloneWeb } from './invite';

// ======================================================================
// Browser notifications for the Pulse web version (Web Push + a service worker).
// The phone app uses expo-notifications instead (see push.js).
// ======================================================================

const ENDPOINT_KEY = 'pulse:v1:webPushEndpoint';
const SW_URL = '/pulse-sw.js';

function vapidKey() {
  try {
    return require('../config').WEB_PUSH_PUBLIC_KEY || '';
  } catch {
    return '';
  }
}

const store = {
  get: (k) => {
    try { return window.localStorage.getItem(k); } catch { return null; }
  },
  set: (k, v) => {
    try { window.localStorage.setItem(k, v); } catch {}
  },
  del: (k) => {
    try { window.localStorage.removeItem(k); } catch {}
  },
};

const browserCan = () =>
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

// Installed to the home screen (needed for notifications on iPhone).
const standalone = isStandaloneWeb;

// 'unsupported' | 'iphone' | 'not-ready' | 'blocked' | 'on' | 'off'
export async function webPushStatus() {
  if (Platform.OS !== 'web') return 'unsupported';
  if (isAppleWeb() && !standalone()) return 'iphone';
  if (!browserCan()) return 'unsupported';
  if (!vapidKey()) return 'not-ready';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted') return 'off';
  const reg = await navigator.serviceWorker.getRegistration(SW_URL).catch(() => null);
  const sub = await reg?.pushManager.getSubscription().catch(() => null);
  return sub ? 'on' : 'off';
}

function keyBytes(base64) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function saveSubscription(sub) {
  const j = sub.toJSON();
  const { error } = await supabase.rpc('register_web_push', {
    p_endpoint: j.endpoint,
    p_p256dh: j.keys?.p256dh,
    p_auth: j.keys?.auth,
    p_ua: navigator.userAgent,
  });
  if (error) throw error;
  store.set(ENDPOINT_KEY, j.endpoint);
}

// Asks the browser for permission (call this from a button tap) and turns notifications on.
// Returns the new status.
export async function enableWebPush() {
  const status = await webPushStatus();
  if (['unsupported', 'iphone', 'not-ready', 'blocked'].includes(status)) return status;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  const reg = await navigator.serviceWorker.register(SW_URL, { scope: '/' });
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey()) });
  }
  await saveSubscription(sub);
  return 'on';
}

// Already allowed before: make sure this browser is linked to whoever is logged in now.
export async function refreshWebPush() {
  try {
    if (!browserCan() || !vapidKey() || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.register(SW_URL, { scope: '/' });
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey()) });
    await saveSubscription(sub);
  } catch (e) {
    console.warn('Web notifications refresh failed:', e?.message ?? e);
  }
}

// Turn off on this browser.
export async function disableWebPush() {
  try {
    const reg = await navigator.serviceWorker.getRegistration(SW_URL);
    const sub = await reg?.pushManager.getSubscription();
    const endpoint = sub?.endpoint ?? store.get(ENDPOINT_KEY);
    if (endpoint) await supabase.rpc('unregister_web_push', { p_endpoint: endpoint });
    await sub?.unsubscribe();
  } catch {}
  store.del(ENDPOINT_KEY);
  return 'off';
}

// Logging out: this browser stops getting that account's notifications.
export async function unregisterWebPush() {
  if (Platform.OS !== 'web') return;
  const endpoint = store.get(ENDPOINT_KEY);
  if (!endpoint) return;
  try {
    await supabase.rpc('unregister_web_push', { p_endpoint: endpoint });
  } catch {}
  store.del(ENDPOINT_KEY);
}

// ---------- tapping a notification ----------
// The service worker opens /?open=<data> (or messages an open tab). data = { chatId, other, group, callId, kind, screen }.
const parseOpen = (href) => {
  try {
    const raw = new URL(href, window.location.origin).searchParams.get('open');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

let launchData = null;
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  launchData = parseOpen(window.location.href);
  if (launchData) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('open');
      window.history.replaceState(null, '', url.pathname + (url.search || '') + url.hash);
    } catch {}
  }
}

export function listenForWebTaps(onOpen) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return () => {};
  const ok = (d) => d && (d.screen || d.callId || (d.chatId && (d.other?.id || d.group?.id)));
  if (ok(launchData)) {
    const d = launchData;
    launchData = null;
    onOpen(d);
  }
  if (!('serviceWorker' in navigator)) return () => {};
  const handler = (e) => {
    if (e.data?.type !== 'pulse-open') return;
    const d = parseOpen(e.data.url);
    if (ok(d)) onOpen(d);
  };
  navigator.serviceWorker.addEventListener('message', handler);
  return () => navigator.serviceWorker.removeEventListener('message', handler);
}
