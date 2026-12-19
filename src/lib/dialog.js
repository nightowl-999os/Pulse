import { Alert, Platform } from 'react-native';

// Pulse pop-ups. They're drawn by <DialogHost /> (mounted once in App.js) in the
// Pulse glass style, on phones and on the web. If the host isn't on screen yet,
// they fall back to the system pop-up so nothing is ever lost.

let host = null;

export function registerDialogHost(fn) {
  host = fn;
  return () => {
    if (host === fn) host = null;
  };
}

const join = (title, message) => (message ? `${title}\n\n${message}` : title);

function fallbackNotify(title, message) {
  if (Platform.OS === 'web') {
    window.alert(join(title, message));
    return Promise.resolve();
  }
  return new Promise((resolve) => Alert.alert(title, message, [{ text: 'OK', onPress: () => resolve() }], { onDismiss: () => resolve() }));
}

function fallbackConfirm(title, message, confirmText, destructive) {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(join(title, message)));
  return new Promise((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    )
  );
}

// Shows a message with one OK button. Resolves when it's closed.
export function notify(title, message, { okText = 'OK', icon } = {}) {
  if (!host) return fallbackNotify(title, message);
  return new Promise((resolve) => host({ kind: 'notify', title, message, okText, icon, resolve: () => resolve() }));
}

// Resolves true if the person confirms, false if they cancel.
export function confirm(title, message, { confirmText = 'OK', cancelText = 'Cancel', destructive = false, icon } = {}) {
  if (!host) return fallbackConfirm(title, message, confirmText, destructive);
  return new Promise((resolve) =>
    host({ kind: 'confirm', title, message, confirmText, cancelText, destructive, icon, resolve })
  );
}
