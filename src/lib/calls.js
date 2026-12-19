import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Calls work in real phone builds (Play Store, APK, development build) and in the web version.
// They don't work inside Expo Go, which can't load LiveKit's native code.
export const inExpoGo = Constants.executionEnvironment === 'storeClient';
export const callsSupported = Platform.OS === 'web' || !inExpoGo;

export const callsUnavailableReason = () =>
  'Calls don’t work inside Expo Go. Use the Pulse app from the Play Store, a development build, or the web version.';
