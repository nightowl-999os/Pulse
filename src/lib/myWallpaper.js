// Pulse Aura: your own photo as the background of your chats. Only you see it (saved on this device).
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'pulse:v1:myWallpaper';
const MAX_CHARS = 2_500_000; // about 1.8 MB of picture
let current; // undefined = not loaded yet
const listeners = new Set();

async function load() {
  if (current !== undefined) return current;
  try {
    current = (await AsyncStorage.getItem(KEY)) || null;
  } catch {
    current = null;
  }
  return current;
}

export async function setMyWallpaper(dataUri) {
  if (dataUri && dataUri.length > MAX_CHARS) throw new Error('That photo is too big. Try a smaller one or a screenshot.');
  current = dataUri || null;
  try {
    if (current) await AsyncStorage.setItem(KEY, current);
    else await AsyncStorage.removeItem(KEY);
  } catch {
    throw new Error('Couldn’t save the wallpaper on this device.');
  }
  listeners.forEach((fn) => fn(current));
}

// The picture (a data: link) or null.
export function useMyWallpaper() {
  const [uri, setUri] = useState(current ?? null);
  useEffect(() => {
    let alive = true;
    load().then((v) => alive && setUri(v));
    listeners.add(setUri);
    return () => {
      alive = false;
      listeners.delete(setUri);
    };
  }, []);
  return uri;
}
