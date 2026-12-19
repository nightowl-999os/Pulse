import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Pressable, ScrollView, Animated, Easing, ActivityIndicator, BackHandler,
  StyleSheet, useWindowDimensions, TextInput, KeyboardAvoidingView, Platform, Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';

import { useAuth } from '../context/AuthContext';
import { useAura } from '../context/AuraContext';
import * as api from '../lib/api';
import { confirm, notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import { useSignedUrl } from '../hooks/useSignedUrl';
import Backdrop from '../components/Backdrop';
import Avatar from '../components/Avatar';
import NameBadge from '../components/NameBadge';
import PulseHalo from '../components/PulseHalo';
import GradientText from '../components/GradientText';
import Txt from '../components/Txt';
import Icon from '../components/Icon';
import Glass, { Gradient } from '../components/Glass';
import MomentComposer from '../components/MomentComposer';
import MomentViewersSheet from '../components/MomentViewersSheet';
import ReportSheet from '../components/ReportSheet';
import MentionText from '../components/MentionText';
import { makeId } from '../lib/format';
import { colors, gradients, font, MOMENT_BGS, MOMENT_RING } from '../theme';


// Fill the whole screen. (On the web a video only stretches with a real width and height;
// otherwise it shows at its own size in the top-left corner.)
const FILL = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' };
const IMAGE_MS = 5000;
const QUICK_REACTS = ['❤️', '😂', '😮', '🔥', '👏', '😢'];
const AUDIENCE_LABEL = { close: '⭐ Close friends', custom: '👥 Only some people' };

function ago(v) {
  const mins = Math.max(1, Math.round((Date.now() - new Date(v).getTime()) / 60000));
  if (mins < 60) return `${mins}m`;
  return `${Math.round(mins / 60)}h`;
}

// ---------------------------------------------------------------------------
// Full-screen media
// ---------------------------------------------------------------------------

function MomentImage({ path, onReady }) {
  const url = useSignedUrl(path, 'moments');
  if (!url) return null;
  return (
    <Image
      source={{ uri: url, cacheKey: `moments:${path}` }}
      style={FILL}
      contentFit="contain"
      transition={150}
      onLoad={onReady}
    />
  );
}

function MomentVideo({ uri, paused, onReady }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });

  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay') onReady(player.duration ? player.duration * 1000 : null);
    });
    return () => sub.remove();
  }, [player]);

  useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [paused]);

  return <VideoView player={player} style={FILL} contentFit="contain" nativeControls={false} />;
}

function SignedVideo({ path, paused, onReady }) {
  const url = useSignedUrl(path, 'moments');
  if (!url) return null;
  return <MomentVideo key={url} uri={url} paused={paused} onReady={onReady} />;
}

// ---------------------------------------------------------------------------
// The full-screen viewer for one person's moments
// ---------------------------------------------------------------------------

// pinnedMode: show someone's pinned moments (Pulse Aura) instead of their live ones.
function StoryViewer({ author, myId, navigation, onNextAuthor, onPrevAuthor, onClose, onZoomOut, onAdd, onChanged, pinnedMode = false }) {
  const insets = useSafeAreaInsets();
  const mine = author.user_id === myId;
  const { isAura } = useAura();

  const [items, setItems] = useState(null);
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [videoMs, setVideoMs] = useState(null);
  const [viewersFor, setViewersFor] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [typing, setTyping] = useState(false); // reply box focused: hold the moment still
  const [sentToast, setSentToast] = useState(null);
  const toastAnim = useRef(new Animated.Value(0)).current;

  const progress = useRef(new Animated.Value(0)).current;
  const progressValue = useRef(0);
  const zoom = useRef(new Animated.Value(1)).current;
  const goNextRef = useRef(() => {});
  const goPrevRef = useRef(() => {});
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [flash, setFlash] = useState(null); // 'left' | 'right'
  const flashAnim = useRef(new Animated.Value(0)).current;
  const showFlash = (side) => {
    setFlash(side);
    flashAnim.setValue(1);
    Animated.timing(flashAnim, { toValue: 0, duration: 380, useNativeDriver: true }).start();
  };

  useEffect(() => {
    const id = progress.addListener(({ value }) => (progressValue.current = value));
    return () => progress.removeListener(id);
  }, []);

  useEffect(() => {
    let alive = true;
    (pinnedMode ? api.pinnedMoments(author.user_id) : api.momentsOf(author.user_id))
      .then((list) => {
        if (!alive) return;
        if (!list.length) return onNextAuthor();
        setItems(list);
        const firstUnseen = list.findIndex((m) => !m.seen);
        setIndex(mine || firstUnseen < 0 ? 0 : firstUnseen);
      })
      .catch(() => alive && onNextAuthor());
    return () => {
      alive = false;
    };
  }, [author.user_id]);

  const item = items?.[index];

  // New moment on screen: reset the bar, and mark it seen.
  useEffect(() => {
    if (!item) return;
    progress.setValue(0);
    progressValue.current = 0;
    setVideoMs(null);
    setReady(item.kind === 'text');
    if (!mine) {
      // Every view counts (Aura members can see rewatches).
      api.markMomentViewed(item.id);
      if (!item.seen) {
        setItems((prev) => prev.map((m) => (m.id === item.id ? { ...m, seen: true } : m)));
        onChanged?.();
      }
    }
  }, [item?.id]);

  const duration =
    item?.kind === 'video'
      ? videoMs ?? item.duration_ms ?? 15000
      : item?.kind === 'text'
        ? Math.min(9000, 4000 + (item.body?.length ?? 0) * 40)
        : IMAGE_MS;

  const goNext = () => {
    if (items && index < items.length - 1) setIndex(index + 1);
    else onNextAuthor();
  };
  const goPrev = () => {
    if (index > 0) setIndex(index - 1);
    else onPrevAuthor();
  };
  goNextRef.current = goNext;
  goPrevRef.current = goPrev;

  // The progress bar drives moving on to the next moment.
  useEffect(() => {
    if (!item || !ready || paused || typing || viewersFor || reportTarget) return;
    const remaining = Math.max(60, (1 - progressValue.current) * duration);
    const anim = Animated.timing(progress, { toValue: 1, duration: remaining, easing: Easing.linear, useNativeDriver: false });
    anim.start(({ finished }) => finished && goNextRef.current());
    return () => anim.stop();
  }, [item?.id, ready, paused, typing, duration, viewersFor, reportTarget]);

  // Tap the right side for the next moment, the left side to go back. Hold anywhere to pause.
  // The top and bottom strips are left alone so their buttons keep working.
  const tap = useMemo(
    () =>
      Gesture.Tap()
        .runOnJS(true)
        .maxDuration(260)
        .onEnd((e, success) => {
          if (!success) return;
          if (e.y < insets.top + 80 || e.y > screenH - insets.bottom - 170) return;
          if (e.x < screenW * 0.3) {
            showFlash('left');
            goPrevRef.current();
          } else {
            showFlash('right');
            goNextRef.current();
          }
        }),
    [screenW, screenH, insets.top, insets.bottom]
  );
  const hold = useMemo(
    () =>
      Gesture.LongPress()
        .runOnJS(true)
        .minDuration(220)
        .onStart(() => setPaused(true))
        .onFinalize(() => setPaused(false)),
    []
  );

  // Pinch in to shrink the moment and fly back out to the map.
  const pinch = useMemo(
    () =>
      Gesture.Pinch()
        .runOnJS(true)
        .onBegin(() => setPaused(true))
        .onUpdate((e) => zoom.setValue(Math.max(0.45, Math.min(1, e.scale))))
        .onEnd((e) => {
          if (e.scale < 0.82) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            Animated.timing(zoom, { toValue: 0.3, duration: 160, useNativeDriver: true }).start(() => onZoomOut());
          } else {
            Animated.spring(zoom, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 6 }).start();
            setPaused(false);
          }
        }),
    [onZoomOut]
  );

  const gestures = useMemo(() => Gesture.Simultaneous(pinch, Gesture.Exclusive(hold, tap)), [pinch, hold, tap]);

  // Reply to this exact moment: it lands in your chat with them, with a little picture of the moment.
  // You stay in the moments; a quick "Sent" shows instead.
  const reply = async (body) => {
    const text = String(body ?? '').trim();
    if (!text || !item) return;
    const momentId = item.id;
    setReplyText('');
    Keyboard.dismiss();
    setTyping(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      const chatId = await api.openDirectChat(author.user_id);
      await api.sendMessage({ chat_id: chatId, sender_id: myId, client_id: makeId(), type: 'text', body: text, moment_ref: { moment_id: momentId } });
      setSentToast(text.length <= 3 ? `${text} sent` : 'Reply sent');
      toastAnim.setValue(0);
      Animated.sequence([
        Animated.spring(toastAnim, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 10 }),
        Animated.delay(1100),
        Animated.timing(toastAnim, { toValue: 0, duration: 220, useNativeDriver: true }),
      ]).start(() => setSentToast(null));
    } catch (e) {
      setReplyText(text);
      setPaused(true);
      await notify('Reply not sent', friendlyError(e));
      setPaused(false);
    }
  };
  const openChat = async () => {
    try {
      const chatId = await api.openDirectChat(author.user_id);
      navigation.navigate('Chat', {
        chatId,
        other: { id: author.user_id, username: author.username, display_name: author.display_name, avatar_url: author.avatar_url, badge: author.badge },
      });
    } catch (e) {
      notify('Couldn’t open the chat', friendlyError(e));
    }
  };

  // Pin to your profile (Pulse Aura): stays there after it expires.
  const togglePin = async () => {
    if (!item) return;
    if (!isAura) {
      setPaused(true);
      return navigation.navigate('Aura', { from: 'pin' });
    }
    const next = !item.pinned;
    setItems((prev) => prev.map((m) => (m.id === item.id ? { ...m, pinned: next } : m)));
    try {
      await api.pinMoment(item.id, next);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      setItems((prev) => prev.map((m) => (m.id === item.id ? { ...m, pinned: !next } : m)));
      setPaused(true);
      await notify(next ? 'Couldn’t pin it' : 'Couldn’t unpin it', friendlyError(e));
      setPaused(false);
    }
  };

  const remove = async () => {
    setPaused(true);
    const ok = await confirm('Delete this moment?', 'It disappears for everyone straight away.', { confirmText: 'Delete', destructive: true });
    if (!ok) return setPaused(false);
    try {
      await api.deleteMoment(item);
      const rest = items.filter((m) => m.id !== item.id);
      onChanged?.();
      if (!rest.length) return onNextAuthor();
      setItems(rest);
      setIndex(Math.min(index, rest.length - 1));
      setPaused(false);
    } catch (e) {
      notify('Not deleted', friendlyError(e));
      setPaused(false);
    }
  };

  return (
    <GestureDetector gesture={gestures}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: '#000',
            overflow: 'hidden',
            transform: [{ scale: zoom }],
            borderRadius: zoom.interpolate({ inputRange: [0.45, 1], outputRange: [60, 0] }),
            opacity: zoom.interpolate({ inputRange: [0.3, 0.7, 1], outputRange: [0, 1, 1] }),
          },
        ]}
      >
        {!item ? (
          <ActivityIndicator color={colors.online} size="large" style={{ flex: 1 }} />
        ) : item.kind === 'text' ? (
          <Gradient colors={MOMENT_BGS[item.bg] ?? MOMENT_BGS.violet} style={[StyleSheet.absoluteFill, styles.textMoment]}>
            <Txt weight="extrabold" size={30} style={{ lineHeight: 40, textAlign: 'center' }}>{item.body}</Txt>
          </Gradient>
        ) : item.kind === 'video' ? (
          <SignedVideo
            key={item.id}
            path={item.media_path}
            paused={paused}
            onReady={(ms) => {
              if (ms) setVideoMs(ms);
              setReady(true);
            }}
          />
        ) : (
          <MomentImage key={item.id} path={item.media_path} onReady={() => setReady(true)} />
        )}
        {item && !ready ? <ActivityIndicator color={colors.online} size="large" style={StyleSheet.absoluteFill} /> : null}

        {/* A quick arrow shows which way you tapped */}
        {flash ? (
          <Animated.View pointerEvents="none" style={[styles.flash, flash === 'left' ? { left: 18 } : { right: 18 }, { opacity: flashAnim }]}>
            <Icon name={flash === 'left' ? 'back' : 'chevron'} size={30} color="#fff" />
          </Animated.View>
        ) : null}
        {paused && ready ? (
          <View pointerEvents="none" style={styles.pausedTag}>
            <Icon name="pause" size={16} color="#fff" />
            <Txt weight="bold" size={12} color="#fff">Paused</Txt>
          </View>
        ) : null}

        {/* Top: progress bars + who posted it */}
        <LinearGradient colors={['rgba(0,0,0,0.6)', 'rgba(0,0,0,0)']} style={[styles.topShade, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
          <View style={styles.bars}>
            {(items ?? [null]).map((m, i) => (
              <View key={m?.id ?? i} style={styles.bar}>
                <Animated.View
                  style={[
                    styles.barFill,
                    {
                      width:
                        i < index ? '100%'
                        : i > index ? '0%'
                        : progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                    },
                  ]}
                />
              </View>
            ))}
          </View>
          <View style={styles.authorRow}>
            <Avatar name={author.display_name} uri={author.avatar_url} userId={author.user_id} size={36} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Txt weight="bold" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{mine ? 'Your moment' : author.display_name}</Txt>
                <NameBadge badge={author.badge} userId={author.user_id} size={13} />
              </View>
              {item ? (
                <Txt size={12} color="rgba(255,255,255,0.75)">
                  {ago(item.created_at)} ago{item.pinned ? ' · 📌 Pinned' : ''}{item.hours === 48 ? ' · 48h' : ''}
                  {AUDIENCE_LABEL[item.audience] && (mine || item.audience === 'close') ? ` · ${mine ? AUDIENCE_LABEL[item.audience] : '⭐ Close friends'}` : ''}
                </Txt>
              ) : null}
            </View>
            <Pressable onPress={onZoomOut} style={styles.iconBtn} hitSlop={6} accessibilityLabel="See everyone’s moments">
              <Icon name="zoomout" size={21} color="#fff" />
            </Pressable>
            <Pressable onPress={onClose} style={styles.iconBtn} hitSlop={6} accessibilityLabel="Close">
              <Icon name="close" size={22} color="#fff" />
            </Pressable>
          </View>
        </LinearGradient>

        {/* Bottom: caption + actions */}
        <KeyboardAvoidingView
          behavior="padding"
          style={styles.bottomWrap}
          pointerEvents="box-none"
        >
        <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)']} style={[styles.bottomShade, { paddingBottom: insets.bottom + 14 }]} pointerEvents="box-none">
          {item?.kind !== 'text' && item?.body ? (
            <MentionText size={16} highlight="#C9B8FF" style={{ textAlign: 'center', marginBottom: 12, lineHeight: 22 }}>{item.body}</MentionText>
          ) : null}
          <View style={styles.actions}>
            {mine ? (
              <>
                <Pressable onPress={() => { setPaused(true); setViewersFor(item?.id); }} style={styles.pill}>
                  <Icon name="eye" size={18} color="#fff" />
                  <Txt weight="bold" size={14}>{Number(item?.views ?? 0)}</Txt>
                  {Number(item?.replays) > 0 ? (
                    <>
                      <Icon name="replay" size={15} color="#fff" />
                      <Txt weight="bold" size={14}>{Number(item.replays)}</Txt>
                    </>
                  ) : null}
                </Pressable>
                <Pressable onPress={togglePin} style={[styles.pill, item?.pinned && { backgroundColor: 'rgba(185,164,255,0.35)' }]} accessibilityLabel={item?.pinned ? 'Unpin from your profile' : 'Pin to your profile'}>
                  <Icon name="pin" size={17} color="#fff" />
                  <Txt weight="bold" size={14}>{item?.pinned ? 'Pinned' : 'Pin'}</Txt>
                </Pressable>
                {!pinnedMode ? (
                  <Pressable onPress={onAdd} style={styles.pill}>
                    <Icon name="plus" size={18} color="#fff" />
                    <Txt weight="bold" size={14}>Add</Txt>
                  </Pressable>
                ) : null}
                <Pressable onPress={remove} style={styles.pill} accessibilityLabel="Delete this moment">
                  <Icon name="trash" size={18} color={colors.danger} />
                </Pressable>
              </>
            ) : (
              <View style={{ flex: 1, gap: 10 }}>
                {!pinnedMode ? (
                  <View style={styles.reactRow}>
                    {QUICK_REACTS.map((e) => (
                      <Pressable key={e} onPress={() => reply(e)} hitSlop={4} style={({ pressed }) => [styles.reactBtn, pressed && { transform: [{ scale: 1.25 }] }]} accessibilityLabel={`React ${e}`}>
                        <Txt size={24}>{e}</Txt>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                <View style={styles.replyRow}>
                {pinnedMode ? (
                  <Pressable onPress={openChat} style={({ pressed }) => [{ flex: 1 }, pressed && { transform: [{ scale: 0.97 }] }]}>
                    <Gradient colors={gradients.primary} horizontal style={styles.replyBtn}>
                      <Icon name="chat" size={18} color="#fff" />
                      <Txt weight="bold" size={14} color="#fff">Message {author.display_name}</Txt>
                    </Gradient>
                  </Pressable>
                ) : (
                  <View style={styles.replyBox}>
                    <TextInput
                      value={replyText}
                      onChangeText={setReplyText}
                      onFocus={() => setTyping(true)}
                      onBlur={() => setTyping(false)}
                      placeholder={`Reply to ${author.display_name}…`}
                      placeholderTextColor="rgba(255,255,255,0.6)"
                      selectionColor={colors.pink}
                      style={styles.replyInput}
                      maxLength={1000}
                      returnKeyType="send"
                      onSubmitEditing={() => reply(replyText)}
                      blurOnSubmit
                    />
                    {replyText.trim() ? (
                      <Pressable onPress={() => reply(replyText)} hitSlop={6} accessibilityLabel="Send reply">
                        <Gradient colors={gradients.primary} style={styles.sendDot}>
                          <Icon name="send" size={17} color="#fff" />
                        </Gradient>
                      </Pressable>
                    ) : null}
                  </View>
                )}
                <Pressable
                  onPress={() => {
                    setPaused(true);
                    setReportTarget({ reporterId: myId, userId: author.user_id, name: author.display_name });
                  }}
                  style={styles.pill}
                  accessibilityLabel="Report"
                >
                  <Icon name="flag" size={18} color="#fff" />
                </Pressable>
                </View>
              </View>
            )}
          </View>
          {mine ? (
            <Txt size={11} color="rgba(255,255,255,0.5)" style={{ textAlign: 'center', marginTop: 10 }}>
              Tap right for next · left to go back · hold to pause · pinch to see everyone
            </Txt>
          ) : null}
        </LinearGradient>
        </KeyboardAvoidingView>

        {sentToast ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.sentToast, { opacity: toastAnim, transform: [{ scale: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }]}
          >
            <Icon name="check" size={18} color="#fff" />
            <Txt weight="bold" size={15} color="#fff">{sentToast}</Txt>
          </Animated.View>
        ) : null}

        <MomentViewersSheet momentId={viewersFor} onClose={() => { setViewersFor(null); setPaused(false); }} />
        <ReportSheet target={reportTarget} onClose={() => { setReportTarget(null); setPaused(false); }} onBlock={() => {}} />
      </Animated.View>
    </GestureDetector>
  );
}

// ---------------------------------------------------------------------------
// The winding road of everyone's moments
// ---------------------------------------------------------------------------

const NODE = 76;

function MapNode({ node, x, y, isMe, onPress, delay, myBadge }) {
  const unseen = Number(node.unseen) > 0;
  const has = Number(node.total) > 0;
  const appear = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(appear, { toValue: 1, delay, useNativeDriver: true, speed: 12, bounciness: 9 }).start();
  }, []);

  return (
    <Animated.View
      style={[
        styles.node,
        { left: x - 65, top: y - NODE / 2 - 4, opacity: appear, transform: [{ scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] },
      ]}
    >
      <Pressable onPress={onPress} style={({ pressed }) => [{ alignItems: 'center' }, pressed && { transform: [{ scale: 0.94 }] }]}>
        <View style={{ width: NODE + 8, height: NODE + 8, alignItems: 'center', justifyContent: 'center' }}>
          <PulseHalo size={NODE + 8} active={unseen} />
          <Avatar
            name={node.display_name}
            uri={node.avatar_url}
            userId={node.user_id}
            size={NODE}
            ring
            ringColors={unseen ? MOMENT_RING : isMe && has ? gradients.cool : ['#5B5675', '#3A3550']}
          />
          {isMe && (
            <Gradient colors={MOMENT_BGS.mint} style={styles.plus}>
              <Icon name="plus" size={14} color="#fff" />
            </Gradient>
          )}
        </View>
        <View style={styles.label}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, maxWidth: 124 }}>
          <Txt weight="bold" size={13} numberOfLines={1} style={{ flexShrink: 1, textAlign: 'center' }}>
            {isMe ? 'Your moment' : node.display_name}
          </Txt>
          <NameBadge badge={node.badge ?? (isMe ? myBadge : null)} userId={node.user_id} size={12} />
        </View>
        <Txt weight={unseen ? 'bold' : 'regular'} size={11} color={unseen ? colors.online : colors.textDim}>
          {isMe ? (has ? `${node.total} live · tap to view` : 'Tap to add') : unseen ? `${node.unseen} new` : `${node.total} seen`}
        </Txt>
        </View>
      </Pressable>
    </Animated.View>
  );
}

function MomentsMap({ feed, myId, profile, onOpen, onAdd, onClose, onZoomIn }) {
  const { width, height: screenH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);

  const mine = feed.find((a) => a.user_id === myId);
  const others = feed.filter((a) => a.user_id !== myId);
  const nodes = [
    mine ?? { user_id: myId, display_name: profile?.display_name ?? 'You', avatar_url: profile?.avatar_url, total: 0, unseen: 0 },
    ...others,
  ];
  const newCount = others.filter((a) => Number(a.unseen) > 0).length;

  // Zigzag trail: each stop alternates left and right, about 3½ stops per screen.
  const TOP = insets.top + 170;
  const STEP = Math.max(150, Math.round((screenH - insets.top - 120) / 3.4));
  const left = width * 0.24;
  const right = width * 0.76;
  const points = nodes.map((_, k) => ({ x: k % 2 === 0 ? left : right, y: TOP + k * STEP }));
  const height = Math.max(screenH + 40, TOP + (nodes.length - 1) * STEP + STEP + 120);

  // The trail starts above the screen, zigzags through every stop, and keeps going off the bottom.
  const first = points[0];
  const last = points[points.length - 1];
  const tailX = nodes.length % 2 === 0 ? left : right;
  const road =
    `M ${first.x === left ? right : left} -40 L ${first.x} ${first.y}` +
    points.slice(1).map((p) => ` L ${p.x} ${p.y}`).join('') +
    ` L ${tailX} ${last.y + STEP} L ${tailX === left ? right : left} ${height + 60}`;

  const pinchOut = useMemo(
    () =>
      Gesture.Pinch()
        .runOnJS(true)
        .onEnd((e) => {
          if (e.scale > 1.2) onZoomIn();
        }),
    [onZoomIn]
  );

  return (
    <GestureDetector gesture={pinchOut}>
      <Animated.View
        style={{
          flex: 1,
          opacity: enter,
          transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1] }) }],
        }}
      >
        <Backdrop animate />
        <ScrollView contentContainerStyle={{ height }} showsVerticalScrollIndicator={false}>
          <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
            <Path d={road} stroke="rgba(75,240,176,0.10)" strokeWidth={96} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d={road} stroke="rgba(54,209,255,0.16)" strokeWidth={74} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d={road} stroke="rgba(20,14,48,0.85)" strokeWidth={60} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d={road} stroke="rgba(255,255,255,0.10)" strokeWidth={60} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d={road} stroke="rgba(75,240,176,0.75)" strokeWidth={4} strokeDasharray="10 16" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </Svg>
          {nodes.map((n, k) => (
            <MapNode
              key={n.user_id}
              node={n}
              x={points[k].x}
              y={points[k].y}
              isMe={k === 0}
              myBadge={profile?.badge}
              delay={k * 70}
              onPress={() => (k === 0 && !Number(n.total) ? onAdd() : onOpen(n.user_id))}
            />
          ))}
          {!others.length && (
            <Glass radius={24} style={[styles.emptyCard, { top: TOP + STEP - 50 }]}>
              <Txt weight="extrabold" size={18}>No moments yet</Txt>
              <Txt size={14} color={colors.textDim} style={{ textAlign: 'center' }}>
                When people you chat with post a moment, they appear along this road. Share one of your own to start it off.
              </Txt>
            </Glass>
          )}
        </ScrollView>

        <LinearGradient colors={['rgba(11,8,32,0.95)', 'rgba(11,8,32,0)']} style={[styles.mapHeader, { paddingTop: insets.top + 10 }]}>
          <View style={{ flex: 1 }}>
            <GradientText weight="extrabold" size={32} colors={MOMENT_RING} style={{ letterSpacing: -1.2, lineHeight: 40 }}>moments</GradientText>
            <Txt size={13} color={colors.textDim}>
              {newCount ? `${newCount} ${newCount === 1 ? 'person has' : 'people have'} something new · pinch out to watch` : 'Disappear after 24 hours'}
            </Txt>
          </View>
          <Pressable onPress={onAdd} style={styles.iconBtn} hitSlop={6} accessibilityLabel="Post a moment">
            <Icon name="plus" size={22} color="#fff" />
          </Pressable>
          <Pressable onPress={onClose} style={styles.iconBtn} hitSlop={6} accessibilityLabel="Close">
            <Icon name="close" size={22} color="#fff" />
          </Pressable>
        </LinearGradient>
      </Animated.View>
    </GestureDetector>
  );
}

// ---------------------------------------------------------------------------
// Screen: starts full screen on new moments (or on the map if nothing's new)
// ---------------------------------------------------------------------------

export default function MomentsScreen({ route, navigation }) {
  const { startUserId, pinnedOf } = route.params ?? {};
  const { session, profile } = useAuth();
  const { isAura } = useAura();
  const myId = session.user.id;

  const [feed, setFeed] = useState(null);
  const [mode, setMode] = useState(null); // 'viewer' | 'map'
  const [current, setCurrent] = useState(null);
  const [composerOpen, setComposerOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const f = await api.momentsFeed();
      setFeed(f);
      return f;
    } catch {
      setFeed([]);
      return [];
    }
  }, []);

  useEffect(() => {
    api.cleanupMyExpiredMoments(myId, isAura);
    if (pinnedOf) {
      setFeed([]);
      setMode('pinned');
      return;
    }
    load().then((f) => {
      const start = startUserId
        ? f.find((a) => a.user_id === startUserId)
        : f.find((a) => a.user_id !== myId && Number(a.unseen) > 0);
      if (start) {
        setCurrent(start.user_id);
        setMode('viewer');
      } else {
        setMode('map');
      }
    });
  }, []);

  // Android back button: viewer → map → close.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (mode === 'viewer') {
        setMode('map');
        load();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [mode]);

  const order = feed ?? [];
  const idx = order.findIndex((a) => a.user_id === current);

  const toMap = () => {
    setMode('map');
    load();
  };
  const nextAuthor = () => {
    const n = order[idx + 1];
    if (n) setCurrent(n.user_id);
    else toMap();
  };
  const prevAuthor = () => {
    const p = order[idx - 1];
    if (p) setCurrent(p.user_id);
  };
  const zoomIn = () => {
    const target = order.find((a) => a.user_id !== myId && Number(a.unseen) > 0) ?? order.find((a) => a.user_id !== myId) ?? order[0];
    if (target) {
      setCurrent(target.user_id);
      setMode('viewer');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.base }}>
      {mode === 'pinned' && pinnedOf ? (
        <StoryViewer
          author={pinnedOf}
          myId={myId}
          navigation={navigation}
          pinnedMode
          onNextAuthor={() => navigation.goBack()}
          onPrevAuthor={() => {}}
          onClose={() => navigation.goBack()}
          onZoomOut={() => navigation.goBack()}
          onAdd={() => {}}
          onChanged={() => {}}
        />
      ) : mode === null || feed === null ? (
        <ActivityIndicator color={colors.online} size="large" style={{ flex: 1 }} />
      ) : mode === 'viewer' && idx >= 0 ? (
        <StoryViewer
          key={current}
          author={order[idx]}
          myId={myId}
          navigation={navigation}
          onNextAuthor={nextAuthor}
          onPrevAuthor={prevAuthor}
          onClose={() => navigation.goBack()}
          onZoomOut={toMap}
          onAdd={() => setComposerOpen(true)}
          onChanged={() => {}}
        />
      ) : (
        <MomentsMap
          feed={order}
          myId={myId}
          profile={profile}
          onOpen={(uid) => {
            setCurrent(uid);
            setMode('viewer');
          }}
          onAdd={() => setComposerOpen(true)}
          onClose={() => navigation.goBack()}
          onZoomIn={zoomIn}
        />
      )}

      <MomentComposer
        visible={composerOpen}
        userId={myId}
        onUpsell={() => {
          setComposerOpen(false);
          navigation.navigate('Aura', { from: 'moments' });
        }}
        onClose={() => setComposerOpen(false)}
        onPosted={async () => {
          setComposerOpen(false);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          await load();
          setMode('map');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  textMoment: { alignItems: 'center', justifyContent: 'center', padding: 30 },
  flash: {
    position: 'absolute', top: '46%', width: 54, height: 54, borderRadius: 27,
    backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center',
  },
  pausedTag: {
    position: 'absolute', top: '46%', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.45)',
  },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 12, paddingBottom: 24 },
  bars: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#fff' },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.3)' },
  bottomShade: { paddingHorizontal: 18, paddingTop: 40 },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
  },
  replyBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 999 },
  bottomWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  reactRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8 },
  reactBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  replyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  replyBox: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderRadius: 24, paddingLeft: 18, paddingRight: 5,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)', backgroundColor: 'rgba(0,0,0,0.25)',
  },
  replyInput: { flex: 1, color: '#fff', fontSize: 15, paddingVertical: 10, fontFamily: font.medium, outlineStyle: 'none' },
  sendDot: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  sentToast: {
    position: 'absolute', alignSelf: 'center', top: '42%', flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999, backgroundColor: 'rgba(20,12,48,0.85)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
  },
  node: { position: 'absolute', width: 130, alignItems: 'center' },
  label: {
    alignItems: 'center', marginTop: 6, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12,
    backgroundColor: 'rgba(11,8,32,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
  },
  plus: {
    position: 'absolute', right: 0, bottom: 0, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2.5, borderColor: colors.gap,
  },
  emptyCard: { position: 'absolute', left: 24, right: 24, padding: 20, alignItems: 'center', gap: 6 },
  mapHeader: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingBottom: 30 },
});
