import AsyncStorage from '@react-native-async-storage/async-storage';

// Accounts saved on this device, so you can switch without logging out and back in.
// Stored like Supabase stores your normal login: only on this device.
const KEY = 'pulse:v1:accounts';
export const MAX_ACCOUNTS = 5;

async function read() {
  try {
    const list = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
const write = (list) => AsyncStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_ACCOUNTS))).catch(() => {});

// Newest first. Each: { id, email, username, display_name, avatar_url, refresh_token, access_token, used_at }
export const savedAccounts = read;

export async function rememberSession(session, profile) {
  if (!session?.user?.id || !session.refresh_token) return;
  const list = await read();
  const entry = {
    id: session.user.id,
    email: session.user.email ?? '',
    username: profile?.username ?? list.find((a) => a.id === session.user.id)?.username ?? '',
    display_name: profile?.display_name ?? list.find((a) => a.id === session.user.id)?.display_name ?? '',
    avatar_url: profile?.avatar_url ?? null,
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    used_at: Date.now(),
  };
  await write([entry, ...list.filter((a) => a.id !== entry.id)]);
}

export async function forgetAccount(id) {
  await write((await read()).filter((a) => a.id !== id));
}

// Keeps the account in the list but needing a fresh login (its saved login stopped working).
export async function markNeedsLogin(id) {
  await write((await read()).map((a) => (a.id === id ? { ...a, access_token: null, refresh_token: null } : a)));
}
