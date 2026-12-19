import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { View, Pressable, Vibration, BackHandler, Platform, Animated, Easing, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { AudioModule, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { supabase } from '../lib/supabase';
import * as api from '../lib/api';
import { notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import { callsSupported, callsUnavailableReason } from '../lib/calls';
import Screen from '../components/Screen';
import Avatar from '../components/Avatar';
import NameBadge from '../components/NameBadge';
import PulseHalo from '../components/PulseHalo';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import { Gradient } from '../components/Glass';
import Frosted from '../components/Frosted';
import { useAuth } from '../context/AuthContext';
import { colors, gradients } from '../theme';

const RING_TIMEOUT_MS = 40000;
const RINGTONE = require('../../assets/sounds/pulse_ringtone.wav');
const RINGBACK = require('../../assets/sounds/pulse_ringback.wav');

// The call room needs native code, so it's only loaded in real builds.
let roomModule = null;
function loadRoom() {
  if (roomModule || !callsSupported) return roomModule;
  try {
    roomModule = require('../components/CallRoom');
  } catch {
    roomModule = { available: false };
  }
  return roomModule;
}

async function askPermissions(video) {
  if (Platform.OS === 'web') return true;
  const mic = await AudioModule.requestRecordingPermissionsAsync();
  if (!mic.granted) return false;
  if (video) {
    const cam = await ImagePicker.requestCameraPermissionsAsync();
    if (!cam.granted) return false;
  }
  return true;
}

const timer = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// A round call button: frosted glass, or a solid colour for accept / end.
function RoundButton({ icon, label, colors: tint, onPress, active = true, size = 62, glow }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.btnWrap, pressed && { transform: [{ scale: 0.9 }] }]} accessibilityLabel={label}>
      {tint ? (
        <Gradient colors={tint} style={[styles.btn, { width: size, height: size, borderRadius: size / 2 }, glow && { shadowColor: tint[0], shadowOpacity: 0.7, shadowRadius: 18, elevation: 10 }]}>
          <Icon name={icon} size={size * 0.42} color="#fff" />
        </Gradient>
      ) : (
        <View style={[styles.btn, styles.glassBtn, { width: size, height: size, borderRadius: size / 2 }, !active && styles.btnOff]}>
          <Icon name={icon} size={size * 0.4} color={active ? '#fff' : '#120C2C'} />
        </View>
      )}
      {label ? <Txt weight="semibold" size={12} color="rgba(255,255,255,0.88)">{label}</Txt> : null}
    </Pressable>
  );
}

// Breathing glow behind the "Accept" button so it's the obvious thing to tap.
function Breathing({ children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  return <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }}>{children}</Animated.View>;
}

// The background: their photo, softly blurred, under a deep colour wash.
function CallBackdrop({ peer, video }) {
  const tint = video ? ['rgba(60,20,90,0.55)', 'rgba(11,8,32,0.92)'] : ['rgba(10,50,70,0.5)', 'rgba(6,8,24,0.94)'];
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0B0820' }]} />
      {peer?.avatar_url ? (
        <Image source={{ uri: peer.avatar_url }} style={[StyleSheet.absoluteFill, { opacity: 0.85 }]} contentFit="cover" blurRadius={60} />
      ) : null}
      <LinearGradient colors={tint} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 180 }} />
    </View>
  );
}

const QUICK_REPLIES = ['Can’t talk right now', 'I’ll call you back soon', 'Text me instead 💬'];

export default function CallScreen({ route, navigation }) {
  const { callId, incoming, peer, kind } = route.params;
  const video = kind === 'video';
  const insets = useSafeAreaInsets();
  const Room = loadRoom();
  const supported = callsSupported && Room?.available;

  const { session } = useAuth();
  const [chatId, setChatId] = useState(route.params.chatId ?? null);
  const [phase, setPhase] = useState(incoming ? 'incoming' : 'outgoing'); // incoming | outgoing | connecting | live | ended
  const [note, setNote] = useState('');
  const [pass, setPass] = useState(null);
  const [startedAt, setStartedAt] = useState(null);
  const [, tick] = useState(0);
  const ended = useRef(false);
  const joining = useRef(false);

  const finish = useCallback((text) => {
    if (ended.current) return;
    ended.current = true;
    Vibration.cancel();
    setPass(null);
    setNote(text);
    setPhase('ended');
    setTimeout(() => navigation.canGoBack() && navigation.goBack(), 1500);
  }, [navigation]);

  const hangUp = useCallback((text = 'Call ended') => {
    api.endCall(callId).catch(() => {});
    finish(text);
  }, [callId, finish]);

  const join = useCallback(async () => {
    if (ended.current || joining.current) return;
    joining.current = true;
    setPhase('connecting');
    try {
      if (!(await askPermissions(video))) {
        notify('Permission needed', `Allow microphone${video ? ' and camera' : ''} access in your phone settings to make calls.`);
        return hangUp('Call ended');
      }
      const p = await api.callPass(callId);
      if (ended.current) return;
      setPass(p);
      setStartedAt(Date.now());
      setPhase('live');
    } catch (e) {
      notify('Call failed', friendlyError(e));
      hangUp('Call failed');
    }
  }, [callId, video, hangUp]);

  // Follow the call's status (answered, declined, cancelled, ended).
  useEffect(() => {
    if (!supported) return;
    const react = (row) => {
      if (!row || ended.current) return;
      if (row.status === 'active' && !incoming) join();
      else if (row.status === 'declined') finish(`${peer?.display_name ?? 'They'} declined`);
      else if (row.status === 'missed') finish(incoming ? 'Missed call' : 'No answer');
      else if (row.status === 'ended') finish('Call ended');
    };
    api.getCall(callId).then((row) => {
      if (row?.chat_id) setChatId(row.chat_id);
      if (!row || (row.status !== 'ringing' && row.status !== 'active')) finish('Call ended');
      else react(row);
    }).catch(() => {});

    const ch = supabase
      .channel(`call:${callId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${callId}` }, ({ new: row }) => react(row))
      .subscribe();
    // Backup check in case a live update is missed.
    const poll = setInterval(() => api.getCall(callId).then(react).catch(() => {}), 4000);
    return () => {
      clearInterval(poll);
      supabase.removeChannel(ch);
    };
  }, [callId, supported]);

  // Ringing: vibrate for incoming calls, give up on outgoing ones after 40 seconds.
  useEffect(() => {
    if (!supported) return;
    if (phase === 'incoming') {
      if (Platform.OS === 'web') {
        const original = document.title;
        let on = false;
        const t = setInterval(() => {
          on = !on;
          document.title = on ? `📞 ${peer?.display_name ?? 'Someone'} is calling…` : original;
        }, 900);
        return () => {
          clearInterval(t);
          document.title = original;
        };
      }
      Vibration.vibrate([0, 900, 700], true);
      return () => Vibration.cancel();
    }
    if (phase === 'outgoing') {
      askPermissions(video).catch(() => {});
      const t = setTimeout(() => hangUp('No answer'), RING_TIMEOUT_MS);
      return () => clearTimeout(t);
    }
  }, [phase, supported]);

  // Sounds: the Pulse ringtone when someone calls you, a ringback while you wait for them.
  useEffect(() => {
    if (!supported) return;
    const source = phase === 'incoming' ? RINGTONE : phase === 'outgoing' ? RINGBACK : null;
    if (!source) return;
    let player = null;
    let cancelled = false;
    (async () => {
      try {
        // The ringtone respects silent mode; the caller's ringback always plays.
        await setAudioModeAsync({ playsInSilentMode: phase === 'outgoing' });
        if (cancelled) return;
        player = createAudioPlayer(source);
        player.loop = true;
        player.play();
      } catch {}
    })();
    return () => {
      cancelled = true;
      try {
        player?.pause();
        player?.remove();
      } catch {}
    };
  }, [phase, supported]);

  // Call timer.
  useEffect(() => {
    if (phase !== 'live') return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  // Android back button hangs up.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (phase === 'ended') return false;
      if (phase === 'incoming') hangUp('Declined');
      else hangUp('Call ended');
      return true;
    });
    return () => sub.remove();
  }, [phase]);

  // Leaving the screen any other way still ends the call.
  useEffect(() => () => {
    if (!ended.current) api.endCall(callId).catch(() => {});
  }, []);

  const accept = async () => {
    Vibration.cancel();
    try {
      await api.answerCall(callId);
      join();
    } catch (e) {
      finish(friendlyError(e));
    }
  };

  // Decline with a quick message (incoming calls).
  const declineWith = async (text) => {
    hangUp('Declined');
    if (!chatId || !session) return;
    try {
      await api.sendMessage({
        chat_id: chatId, sender_id: session.user.id, client_id: `qr-${callId}-${Date.now()}`, type: 'text', body: text,
      });
    } catch {}
  };

  // Expo Go / web: explain instead of crashing.
  if (!supported) {
    return (
      <Screen>
        <View style={[styles.center, { paddingTop: insets.top + 40 }]}>
          <Avatar name={peer?.display_name ?? ''} uri={peer?.avatar_url} size={110} ring />
          <Txt weight="extrabold" size={24} style={{ marginTop: 18 }}>Calls need the full app</Txt>
          <Txt size={15} color={colors.textDim} style={{ textAlign: 'center', paddingHorizontal: 30, marginTop: 8 }}>
            {callsUnavailableReason()}
          </Txt>
        </View>
        <View style={[styles.dockWrap, { paddingBottom: insets.bottom + 30 }]}>
          <RoundButton icon="close" label="Close" onPress={() => { api.endCall(callId).catch(() => {}); navigation.goBack(); }} />
        </View>
      </Screen>
    );
  }

  const statusText =
    phase === 'incoming' ? (video ? 'Incoming video call…' : 'Incoming voice call…')
    : phase === 'outgoing' ? 'Calling…'
    : phase === 'connecting' ? 'Connecting…'
    : phase === 'live' ? timer(Date.now() - (startedAt ?? Date.now()))
    : note;
  const ringing = phase === 'incoming' || phase === 'outgoing';

  // Top pill: what kind of call, and the timer once you're talking.
  const topBar = (
    <View style={[styles.top, { paddingTop: insets.top + 12 }]} pointerEvents="none">
      <Frosted radius={999} style={styles.topPill}>
        <View style={[styles.liveDot, { backgroundColor: phase === 'live' ? colors.online : video ? colors.pink : '#36D1FF' }]} />
        <Txt weight="bold" size={13} color="#fff">
          {video ? 'Pulse video call' : 'Pulse voice call'}{phase === 'live' ? ` · ${statusText}` : ''}
        </Txt>
      </Frosted>
    </View>
  );

  const peerCard = (dark) => (
    <View style={[styles.center, { paddingTop: insets.top + (dark ? 64 : 110) }]} pointerEvents="none">
      {!dark && (
        <View style={{ width: 190, height: 190, alignItems: 'center', justifyContent: 'center' }}>
          <PulseHalo size={190} active={ringing || phase === 'live'} color={video ? colors.pink : colors.online} />
          <Avatar name={peer?.display_name ?? ''} uri={peer?.avatar_url} userId={peer?.id} size={138} ring ringColors={video ? gradients.primary : ['#4BF0B0', '#36D1FF']} />
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: dark ? 0 : 22 }}>
        <Txt weight="extrabold" size={dark ? 22 : 32} style={styles.shadow} numberOfLines={1}>{peer?.display_name ?? 'Pulse'}</Txt>
        <NameBadge badge={peer?.badge} userId={peer?.id} size={dark ? 16 : 20} />
      </View>
      {phase !== 'live' ? (
        <Txt weight="semibold" size={16} color="rgba(255,255,255,0.82)" style={styles.shadow}>{statusText}</Txt>
      ) : !dark ? (
        <Txt weight="semibold" size={15} color="rgba(255,255,255,0.7)" style={styles.shadow}>@{peer?.username ?? ''}</Txt>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {!(phase === 'live' && video) ? <CallBackdrop peer={peer} video={video} /> : null}
      {phase === 'live' && pass ? (
        <Room.default
          url={pass.url}
          token={pass.token}
          video={video}
          onLeave={(why, detail) => {
            if (ended.current) return; // we already hung up; this is just the room closing
            const quick = startedAt && Date.now() - startedAt < 5000;
            if (why === 'error' || (quick && why !== 'peer-left')) {
              const msg = detail?.message ?? (detail != null ? `code ${String(detail)}` : why);
              notify('Call couldn’t connect', `The calling server didn’t accept the connection (${msg}). Check the LiveKit settings in Supabase.`);
              return hangUp('Couldn’t connect');
            }
            hangUp('Call ended');
          }}
          renderControls={(c) => (
            <>
              {video && c.joined ? (
                <LinearGradient colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)']} style={styles.videoShadeTop} pointerEvents="none" />
              ) : null}
              {video && c.joined ? (
                <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)']} style={styles.videoShadeBottom} pointerEvents="none" />
              ) : null}
              {topBar}
              {peerCard(video && c.joined)}
              {!c.joined && (
                <Txt size={14} color="rgba(255,255,255,0.7)" style={{ textAlign: 'center', marginTop: 10 }}>
                  Waiting for {peer?.display_name ?? 'them'} to connect…
                </Txt>
              )}
              <View style={[styles.dockWrap, { paddingBottom: insets.bottom + 22 }]}>
                <Frosted radius={36} style={styles.dock}>
                  <RoundButton icon={c.micOn ? 'mic' : 'micoff'} label={c.micOn ? 'Mute' : 'Unmute'} active={c.micOn} onPress={c.toggleMic} />
                  {c.canSpeaker ? (
                    <RoundButton icon="speaker" label={c.speakerOn ? 'Speaker' : 'Phone'} active={!c.speakerOn} onPress={c.toggleSpeaker} />
                  ) : null}
                  {video && (
                    <RoundButton icon={c.camOn ? 'video' : 'camoff'} label={c.camOn ? 'Camera' : 'Camera off'} active={c.camOn} onPress={c.toggleCam} />
                  )}
                  {video && <RoundButton icon="flip" label="Flip" onPress={c.flip} />}
                  <RoundButton icon="hangup" label="End" colors={['#FF5C7A', '#E8364F']} onPress={() => hangUp('Call ended')} glow />
                </Frosted>
              </View>
            </>
          )}
        />
      ) : (
        <>
          {topBar}
          {peerCard(false)}
          <View style={[styles.dockWrap, { paddingBottom: insets.bottom + 26 }]}>
            {phase === 'incoming' ? (
              <View style={{ width: '100%', gap: 22 }}>
                {chatId ? (
                  <View style={styles.quickRow}>
                    {QUICK_REPLIES.map((q) => (
                      <Pressable key={q} onPress={() => declineWith(q)} style={({ pressed }) => [pressed && { transform: [{ scale: 0.96 }] }]} accessibilityLabel={`Decline and reply: ${q}`}>
                        <Frosted radius={999} style={styles.quick}>
                          <Txt weight="semibold" size={13} color="#fff">{q}</Txt>
                        </Frosted>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                <View style={styles.answerRow}>
                  <RoundButton icon="hangup" label="Decline" size={76} colors={['#FF5C7A', '#E8364F']} onPress={() => hangUp('Declined')} glow />
                  <Breathing>
                    <RoundButton icon={video ? 'video' : 'phone'} label="Accept" size={76} colors={['#4BF0B0', '#1FBF7F']} onPress={accept} glow />
                  </Breathing>
                </View>
              </View>
            ) : phase === 'ended' ? null : (
              <Frosted radius={36} style={styles.dock}>
                <RoundButton icon="hangup" label={phase === 'outgoing' ? 'Cancel' : 'End'} size={68} colors={['#FF5C7A', '#E8364F']} onPress={() => hangUp('Call ended')} glow />
              </Frosted>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: 6, paddingHorizontal: 24 },
  shadow: { textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 10 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', zIndex: 5 },
  topPill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  videoShadeTop: { position: 'absolute', top: 0, left: 0, right: 0, height: 200 },
  videoShadeBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 260 },
  dockWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: 18 },
  dock: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-evenly', gap: 14, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 12, minWidth: 140 },
  answerRow: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end' },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  quick: { paddingHorizontal: 14, paddingVertical: 9 },
  btnWrap: { alignItems: 'center', gap: 8 },
  btn: { alignItems: 'center', justifyContent: 'center' },
  glassBtn: { backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  btnOff: { backgroundColor: '#FFFFFF' },
});
