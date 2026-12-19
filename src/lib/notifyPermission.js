import { Platform, Linking } from 'react-native';
import { pushSupported, registerForPush, nativeNotificationStatus } from './push';
import { webPushStatus, enableWebPush, disableWebPush } from './webPush';

// One way to ask for notifications on phones and on the web, always from Pulse's own pop-up
// first, so people understand why before the system's "Allow?" box appears.
//
// status(): 'on' | 'off' | 'blocked' | 'unsupported' | 'iphone' | 'not-ready'
export async function notificationStatus() {
  if (Platform.OS === 'web') return webPushStatus();
  return nativeNotificationStatus();
}

// Shows the system's "Allow notifications?" box and turns them on. Returns the new status.
export async function turnOnNotifications() {
  if (Platform.OS === 'web') return enableWebPush();
  if (!pushSupported) return 'unsupported';
  await registerForPush({ ask: true });
  return nativeNotificationStatus();
}

export async function turnOffWebNotifications() {
  return disableWebPush();
}

// Only for 'blocked': the phone's own settings page for Pulse.
export const openPhoneSettings = () => Linking.openSettings().catch(() => {});

export const blockedHelp =
  Platform.OS === 'web'
    ? 'Click the icon on the left of the address bar, set Notifications to Allow, then reload Pulse.'
    : 'You turned notifications off for Pulse earlier, so your phone needs you to switch them back on: tap Open settings → Notifications → turn on.';
