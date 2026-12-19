import 'react-native-gesture-handler';
import React, { useEffect } from 'react';
import { View, ActivityIndicator, AppState, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer, DarkTheme, createNavigationContainerRef, StackActions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';

import { AuthProvider, useAuth } from './src/context/AuthContext';
import { configureForegroundHandling, registerForPush, listenForTaps, scheduleCapsuleReminders } from './src/lib/push';
// Defines the background task for the Reply / Mark as read buttons (must load at startup).
import { registerNotifyTask } from './src/lib/notifyTask';
import { refreshWebPush, listenForWebTaps } from './src/lib/webPush';
import { upcomingCapsules } from './src/lib/api';
import { PresenceProvider } from './src/context/PresenceContext';
import { AuraProvider } from './src/context/AuraContext';
import { colors } from './src/theme';
import Screen from './src/components/Screen';
import Glass from './src/components/Glass';
import Txt from './src/components/Txt';
import { PrimaryButton, TextButton } from './src/components/ui';
import LoginScreen from './src/screens/LoginScreen';
import SignupScreen from './src/screens/SignupScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import ChatListScreen from './src/screens/ChatListScreen';
import NewChatScreen from './src/screens/NewChatScreen';
import ChatScreen from './src/screens/ChatScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import BlockedScreen from './src/screens/BlockedScreen';
import StarredScreen from './src/screens/StarredScreen';
import DeleteAccountScreen from './src/screens/DeleteAccountScreen';
import GalleryScreen from './src/screens/GalleryScreen';
import MomentsScreen from './src/screens/MomentsScreen';
import NewGroupScreen from './src/screens/NewGroupScreen';
import BroadcastScreen from './src/screens/BroadcastScreen';
import GroupInfoScreen from './src/screens/GroupInfoScreen';
import CallScreen from './src/screens/CallScreen';
import SyncsScreen from './src/screens/SyncsScreen';
import AvatarMakerScreen from './src/screens/AvatarMakerScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import AuraScreen from './src/screens/AuraScreen';
import AppThemeScreen from './src/screens/AppThemeScreen';
import AppIconScreen from './src/screens/AppIconScreen';
import { ThemeProvider, useAppTheme } from './src/context/ThemeContext';
import { NavStyleProvider } from './src/context/NavStyleContext';
import NavChrome from './src/components/NavChrome';
import DialogHost from './src/components/DialogHost';
import { supabase } from './src/lib/supabase';
import { getProfile } from './src/lib/api';
import { inviteCaptured, pendingInvite, redeemInvite, clearPendingInvite } from './src/lib/invite';
import { notify } from './src/lib/dialog';

const Stack = createNativeStackNavigator();
const navigationRef = createNavigationContainerRef();
// The name of the screen you are on, so the bottom bar knows when to show.
const RouteContext = React.createContext(null);

// Signs this phone up for notifications and opens the right chat when one is tapped.
function PushManager() {
  const { session } = useAuth();
  const myId = session?.user?.id;

  // Ring when someone calls while the app is open.
  useEffect(() => {
    if (!myId) return;
    const openCall = (params) => {
      const current = navigationRef.getCurrentRoute();
      if (current?.name === 'Call' && current.params?.callId === params.callId) return;
      navigationRef.dispatch(StackActions.push('Call', params));
    };
    const ch = supabase
      .channel(`incoming-calls:${myId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'calls' }, async ({ new: row }) => {
        if (!row || row.caller_id === myId || row.status !== 'ringing') return;
        if (Date.now() - new Date(row.created_at).getTime() > 45000) return;
        const peer = await getProfile(row.caller_id).catch(() => null);
        if (navigationRef.isReady()) openCall({ callId: row.id, incoming: true, peer, kind: row.kind });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [myId]);

  useEffect(() => {
    configureForegroundHandling();
    registerNotifyTask();
    registerForPush().then(() => scheduleCapsuleReminders(upcomingCapsules));
    // Re-check for new time capsules whenever the app comes back to the front.
    const appSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') scheduleCapsuleReminders(upcomingCapsules);
    });
    // Opens the right screen when a notification is tapped (phone or browser).
    const openFromTap = ({ chatId, other, group, callId, kind, screen, startUserId }) => {
      const open = () => {
        if (screen === 'Syncs') return navigationRef.navigate('Syncs');
        if (screen === 'Moments') return navigationRef.dispatch(StackActions.push('Moments', startUserId ? { startUserId } : {}));
        if (callId) {
          const cur = navigationRef.getCurrentRoute();
          if (cur?.name === 'Call' && cur.params?.callId === callId) return;
          return navigationRef.dispatch(StackActions.push('Call', { callId, incoming: true, peer: other, kind }));
        }
        const current = navigationRef.getCurrentRoute();
        if (current?.name === 'Chat' && current.params?.chatId === chatId) return;
        navigationRef.dispatch(StackActions.push('Chat', group ? { chatId, group } : { chatId, other }));
      };
      if (navigationRef.isReady()) open();
      else setTimeout(open, 800);
    };
    const stopTaps = listenForTaps(openFromTap);
    // Web version: browser notifications.
    refreshWebPush();
    const stopWebTaps = listenForWebTaps(openFromTap);
    return () => {
      appSub.remove();
      stopTaps();
      stopWebTaps();
    };
  }, []);
  return null;
}

// Opened Pulse from someone's invite link: once you're logged in, sync with them and open your chat.
function InviteRedeemer() {
  useEffect(() => {
    let alive = true;
    (async () => {
      await inviteCaptured;
      const code = await pendingInvite();
      if (!code || !alive) return;
      try {
        const r = await redeemInvite(code);
        await clearPendingInvite();
        if (!r?.chat_id) return; // your own link
        const go = () =>
          navigationRef.dispatch(StackActions.push('Chat', {
            chatId: r.chat_id,
            other: { id: r.user_id, username: r.username, display_name: r.display_name, avatar_url: r.avatar_url, badge: r.badge },
          }));
        if (navigationRef.isReady()) go();
        else setTimeout(go, 800);
      } catch (e) {
        await clearPendingInvite();
        notify('Invite didn’t work', e?.message ?? 'That invite link isn’t valid any more.');
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  return null;
}

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.accent,
    background: colors.base,
    card: colors.base,
    text: colors.text,
    border: 'transparent',
  },
};

// Every screen draws its own glass header, so the native one is off.
const screenOptions = {
  headerShown: false,
  contentStyle: { backgroundColor: colors.base },
  animation: 'slide_from_right',
};

function Splash() {
  return (
    <Screen>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.pink} size="large" />
      </View>
    </Screen>
  );
}

function ProfileProblem() {
  const { refreshProfile, signOut } = useAuth();
  return (
    <Screen>
      <View style={{ flex: 1, padding: 22, justifyContent: 'center' }}>
        <Glass radius={28} style={{ padding: 22, gap: 12 }}>
          <Txt weight="extrabold" size={24}>Couldn’t load your profile</Txt>
          <Txt size={15} color={colors.textDim}>Check your connection and try again.</Txt>
          <PrimaryButton title="Try again" onPress={refreshProfile} style={{ marginTop: 8 }} />
          <TextButton title="Log out" color={colors.textDim} onPress={signOut} />
        </Glass>
      </View>
    </Screen>
  );
}

function Root() {
  const { session, loading, profile, awaitingCode, addingAccount } = useAuth();
  const routeName = React.useContext(RouteContext);
  const signedIn = !!session && !awaitingCode && !addingAccount;
  if (loading || (signedIn && profile === undefined)) return <Splash />;
  if (signedIn && profile === null) return <ProfileProblem />;

  return (
    <>
    {signedIn && profile ? <PushManager /> : null}
    {signedIn && profile ? <InviteRedeemer /> : null}
    <NavChrome route={signedIn ? routeName : null} navigationRef={navigationRef}>
    <Stack.Navigator screenOptions={() => ({ ...screenOptions, contentStyle: { backgroundColor: colors.base } })}>
      {!signedIn ? (
        <>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Signup" component={SignupScreen} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name="Chats" component={ChatListScreen} />
          <Stack.Screen name="NewChat" component={NewChatScreen} options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="Chat" component={ChatScreen} />
          <Stack.Screen name="Profile" component={ProfileScreen} />
          <Stack.Screen name="Blocked" component={BlockedScreen} />
          <Stack.Screen name="Starred" component={StarredScreen} />
          <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} />
          <Stack.Screen name="Gallery" component={GalleryScreen} />
          <Stack.Screen name="NewGroup" component={NewGroupScreen} />
          <Stack.Screen name="Broadcast" component={BroadcastScreen} />
          <Stack.Screen name="GroupInfo" component={GroupInfoScreen} />
          <Stack.Screen name="Syncs" component={SyncsScreen} />
          <Stack.Screen name="AvatarMaker" component={AvatarMakerScreen} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="Aura" component={AuraScreen} />
          <Stack.Screen name="AppTheme" component={AppThemeScreen} />
          <Stack.Screen name="AppIcon" component={AppIconScreen} />
          <Stack.Screen name="Call" component={CallScreen} options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="Moments" component={MomentsScreen} options={{ animation: 'fade', gestureEnabled: false }} />
        </>
      )}
    </Stack.Navigator>
    </NavChrome>
    </>
  );
}

// Redraws the whole app when the theme changes, keeping you on the same screen.
let savedNavState;
function ThemedNavigation() {
  const { version, ready } = useAppTheme();
  const [routeName, setRouteName] = React.useState(null);
  if (!ready) return <Splash />;
  return (
    <NavigationContainer
      key={version}
      theme={{ ...navTheme, colors: { ...navTheme.colors, background: colors.base, card: colors.base } }}
      ref={navigationRef}
      initialState={savedNavState}
      onReady={() => setRouteName(navigationRef.getCurrentRoute()?.name ?? null)}
      onStateChange={(state) => {
        savedNavState = state;
        setRouteName(navigationRef.getCurrentRoute()?.name ?? null);
      }}
    >
      <RouteContext.Provider value={routeName}>
        <Root />
      </RouteContext.Provider>
    </NavigationContainer>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.base }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        {!fontsLoaded ? (
          <Splash />
        ) : (
          <ThemeProvider>
            <AuthProvider>
              <AuraProvider>
              <PresenceProvider>
                <NavStyleProvider>
                  <ThemedNavigation />
                </NavStyleProvider>
              </PresenceProvider>
              </AuraProvider>
            </AuthProvider>
            <DialogHost />
          </ThemeProvider>
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
