import AsyncStorage from '@react-native-async-storage/async-storage';

// Unsent text messages survive app restarts and are retried when the chat opens.
const KEY = 'pulse.outbox.v1';

async function read() {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
  } catch {
    return [];
  }
}

const write = (items) => AsyncStorage.setItem(KEY, JSON.stringify(items)).catch(() => {});

export async function add(msg) {
  const items = await read();
  if (items.some((i) => i.client_id === msg.client_id)) return;
  const { animate, status, ...clean } = msg;
  items.push(clean);
  await write(items);
}

export async function remove(clientId) {
  const items = await read();
  await write(items.filter((i) => i.client_id !== clientId));
}

const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

// Only your own unsent messages (several accounts can share one phone), and nothing older than
// 3 days: those are dropped instead of being retried forever.
export async function forChat(chatId, myId) {
  const items = await read();
  const now = Date.now();
  const fresh = items.filter((i) => now - new Date(i.created_at).getTime() < MAX_AGE_MS);
  if (fresh.length !== items.length) await write(fresh);
  return fresh.filter((i) => i.chat_id === chatId && (!myId || i.sender_id === myId));
}

export const clearAll = () => AsyncStorage.removeItem(KEY).catch(() => {});
