// The phone app uses expo-notifications (push.js); browser notifications are web-only.
export const webPushStatus = async () => 'unsupported';
export const enableWebPush = async () => 'unsupported';
export const refreshWebPush = async () => {};
export const disableWebPush = async () => 'unsupported';
export const unregisterWebPush = async () => {};
export const listenForWebTaps = () => () => {};
