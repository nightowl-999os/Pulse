import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { supabase } from './supabase';

const TOKEN_KEY = 'pulse.pushToken.v1';
const LAST_TAP_KEY = 'pulse.lastNotificationTap.v1';

// Push needs a real build: not the web, and not Expo Go (which dropped Android push support).
const isExpoGo = Constants.executionEnvironment === 'storeClient';
export const pushSupported = Platform.OS !== 'web' && !isExpoGo;

// Loaded only where it works, so the web version and Expo Go don't trip over it.
const N = () => require('expo-notifications');

// The chat currently on screen: no banner for messages you're already reading.
let activeChatId = null;
export const setActiveChat = (id) => {
  activeChatId = id;
};

// Message notifications get Reply and Mark as read buttons (when "Reply from notification" is on,
// the server adds categoryId 'message'). Neither button opens the app.
export async function setupQuickReply() {
  if (!pushSupported) return;
  try {
    await N().setNotificationCategoryAsync('message', [
      {
        identifier: 'reply',
        buttonTitle: 'Reply',
        textInput: { submitButtonTitle: 'Send', placeholder: 'Message…' },
        options: { opensAppToForeground: false },
      },
      { identifier: 'read', buttonTitle: 'Mark as read', options: { opensAppToForeground: false } },
    ]);
  } catch (e) {
    console.warn('Quick reply setup failed:', e?.message ?? e);
  }
}

const HANDLED_KEY = 'pulse.quickActions.v1';
const contentData = (n) => {
  const c = n?.request?.content ?? {};
  let d = c.data;
  if ((!d || typeof d === 'string') && (c.dataString || typeof d === 'string')) {
    try { d = JSON.parse(c.dataString ?? d); } catch { d = {}; }
  }
  return d ?? {};
};

// Handles the Reply and Mark as read buttons. Works with the app open, in the background,
// and (through the background task in notifyTask.js) when Pulse isn't running.
// Returns true if this was one of those buttons.
export async function handleQuickAction(response) {
  const action = response?.actionIdentifier;
  if (action !== 'reply' && action !== 'read') return false;
  const id = response?.notification?.request?.identifier ?? '';
  const data = contentData(response?.notification);
  const chatId = data.chatId;
  if (!chatId) return true;
  const text = String(response?.userText ?? '').trim();
  // The same tap can arrive twice (listener + background task): only act once.
  const key = `${id}|${action}|${text}`;
  try {
    const done = JSON.parse((await AsyncStorage.getItem(HANDLED_KEY)) || '[]');
    if (done.includes(key)) return true;
    await AsyncStorage.setItem(HANDLED_KEY, JSON.stringify([...done.slice(-30), key]));
  } catch {}

  try {
    const { data: auth } = await supabase.auth.getSession();
    const me = auth?.session?.user?.id;
    if (!me) throw new Error('signed out');
    if (action === 'reply' && text) {
      let h = 0;
      for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
      const row = {
        chat_id: chatId,
        sender_id: me,
        client_id: `nr-${h.toString(36)}-${text.length}`,
        type: 'text',
        body: text.slice(0, 4000),
      };
      const { error } = await supabase.from('messages').upsert(row, { onConflict: 'sender_id,client_id', ignoreDuplicates: true });
      if (error) throw error;
    }
    await supabase.rpc('mark_read', { p_chat: chatId });
    if (id) await N().dismissNotificationAsync(id).catch(() => {});
  } catch (e) {
    if (action === 'reply' && text) {
      await N().scheduleNotificationAsync({
        content: { title: 'Reply not sent', body: `Open Pulse to send: “${text.slice(0, 80)}”`, data, sound: 'default' },
        trigger: null,
      }).catch(() => {});
    }
  }
  return true;
}

export function configureForegroundHandling() {
  if (!pushSupported) return;
  setupQuickReply();
  N().setNotificationHandler({
    handleNotification: async (notification) => {
      const chatId = notification?.request?.content?.data?.chatId;
      const show = !(chatId && chatId === activeChatId);
      return {
        shouldShowBanner: show,
        shouldShowList: show,
        shouldShowAlert: show,
        shouldPlaySound: show,
        shouldSetBadge: false,
      };
    },
  });
}

// ask: show Android/iOS's own "Allow notifications?" box if we don't have permission yet.
// Pulse only asks after its own friendly pop-up (see notifyPermission.js), never out of the blue.
export async function registerForPush({ ask = false } = {}) {
  if (!pushSupported) return null;
  const Notifications = N();
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('messages', {
        name: 'Messages',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#FF4F9A',
      });
      // Incoming calls ring with the Pulse ringtone and a long vibration.
      await Notifications.setNotificationChannelAsync('incoming_calls', {
        name: 'Incoming calls',
        description: 'Rings with the Pulse ringtone when someone calls you',
        sound: 'pulse_ringtone.wav',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 1000, 700, 1000, 700, 1000, 700, 1000],
        enableVibrate: true,
        lightColor: '#4BF0B0',
      });
      // Pulses get their own heartbeat vibration, so you can feel one arrive even with Pulse closed.
      await Notifications.setNotificationChannelAsync('pulses', {
        name: 'Pulses',
        description: 'Vibrates like a heartbeat when someone sends you a pulse',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 180, 140, 180, 650, 180, 140, 180],
        enableVibrate: true,
        lightColor: '#FF4F9A',
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && ask) ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return null;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
    if (error) throw error;
    await AsyncStorage.setItem(TOKEN_KEY, token);
    return token;
  } catch (e) {
    console.warn('Push registration failed:', e?.message ?? e);
    return null;
  }
}

// Called before logging out, so this phone stops getting that account's messages.
export async function unregisterPush() {
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    if (!token) return;
    await supabase.rpc('unregister_push_token', { p_token: token });
    await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {}
}

// Runs onOpen({ chatId, other }) when someone taps a notification, including one that launched the app.
export function listenForTaps(onOpen) {
  if (!pushSupported) return () => {};
  const Notifications = N();

  const handle = async (response) => {
    // Reply / Mark as read buttons: handled without opening the chat.
    if (await handleQuickAction(response)) return;
    const id = response?.notification?.request?.identifier;
    if (!id) return;
    const last = await AsyncStorage.getItem(LAST_TAP_KEY).catch(() => null);
    if (last === id) return;
    await AsyncStorage.setItem(LAST_TAP_KEY, id).catch(() => {});
    const data = response.notification.request.content.data || {};
    if (data.screen || data.callId || (data.chatId && (data.other?.id || data.group?.id))) onOpen(data);
  };

  Notifications.getLastNotificationResponseAsync().then((r) => r && handle(r)).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}

// Schedules a reminder on this phone for each time capsule waiting for me,
// so it alerts at the exact moment the capsule opens.
export async function scheduleCapsuleReminders(fetchUpcoming) {
  if (!pushSupported) return;
  try {
    const Notifications = N();
    const upcoming = await fetchUpcoming();
    for (const c of upcoming ?? []) {
      const when = new Date(c.unlock_at);
      if (when.getTime() <= Date.now()) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: `capsule-${c.message_id}`,
        content: {
          title: 'A time capsule just opened ⏳',
          body: c.is_group ? `From ${c.sender_name} in ${c.group_name}. Tap to open it.` : `From ${c.sender_name}. Tap to open it.`,
          sound: 'default',
          data: c.is_group
            ? { chatId: c.chat_id, group: { id: c.chat_id, name: c.group_name, photo_url: c.group_photo } }
            : {
                chatId: c.chat_id,
                other: { id: c.sender_id, display_name: c.sender_name, username: c.sender_username, avatar_url: c.sender_avatar },
              },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes?.DATE ?? 'date',
          date: when,
          channelId: 'messages',
        },
      });
    }
  } catch (e) {
    console.warn('Capsule reminders failed:', e?.message ?? e);
  }
}

// 'on' | 'off' (can ask) | 'blocked' (said no for good: only the phone's Settings can change it) | 'unsupported'
export async function nativeNotificationStatus() {
  if (!pushSupported) return 'unsupported';
  try {
    const p = await N().getPermissionsAsync();
    if (p.status === 'granted') return 'on';
    return p.canAskAgain === false ? 'blocked' : 'off';
  } catch {
    return 'unsupported';
  }
}
