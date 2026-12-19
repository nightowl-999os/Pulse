import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable, Animated, StyleSheet, Linking, Platform } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import Txt from './Txt';
import Icon from './Icon';
import Glass, { Gradient } from './Glass';
import { colors, gradients } from '../theme';
import { effectOf } from '../lib/aura';
import { clock, snippetOf, duration, countdown, dateTimeLabel, decodePoll, unwrapBody } from '../lib/format';
import { playPulse, pulseLength } from '../lib/pulse';
import { PulseLine } from './PulsePad';
import NameBadge from './NameBadge';
import PresidentBadge from './PresidentBadge';
import VoiceNote from './VoiceNote';
import { stickerSource } from '../lib/stickers';
import { useSignedUrl } from '../hooks/useSignedUrl';
import MentionText from './MentionText';
import { fileLook, fileSize } from '../lib/media';
import { fileLink } from '../lib/api';
import { notify } from '../lib/dialog';

const TRIGGER = 56;

// Drag a message to the right to reply to it.
function SwipeToReply({ enabled, onReply, children, style }) {
  const x = useRef(new Animated.Value(0)).current;
  const armed = useRef(false);

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .enabled(enabled)
        .activeOffsetX(14)
        .failOffsetX(-14)
        .failOffsetY([-12, 12])
        .onUpdate((e) => {
          const dx = Math.max(0, Math.min(e.translationX, 96));
          x.setValue(dx);
          if (dx >= TRIGGER && !armed.current) {
            armed.current = true;
            Haptics.selectionAsync();
          } else if (dx < TRIGGER) {
            armed.current = false;
          }
        })
        .onFinalize(() => {
          if (armed.current) onReply();
          armed.current = false;
          Animated.spring(x, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 9 }).start();
        }),
    [enabled, onReply, x]
  );

  const iconOpacity = x.interpolate({ inputRange: [0, TRIGGER], outputRange: [0, 1], extrapolate: 'clamp' });
  const iconScale = x.interpolate({ inputRange: [0, TRIGGER], outputRange: [0.5, 1], extrapolate: 'clamp' });

  return (
    <GestureDetector gesture={gesture}>
      <View style={style}>
        <Animated.View style={[styles.replyHint, { opacity: iconOpacity, transform: [{ scale: iconScale }] }]}>
          <Icon name="reply" size={18} color={colors.text} />
        </Animated.View>
        <Animated.View style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

// A soft glow behind a message you jumped to (from search, a reply or the pinned bar).
function Flash({ on }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return;
    v.setValue(1);
    Animated.timing(v, { toValue: 0, duration: 1600, delay: 300, useNativeDriver: true }).start();
  }, [on]);
  if (!on) return null;
  return <Animated.View pointerEvents="none" style={[styles.flash, { opacity: v }]} />;
}

// New messages pop in; older ones render instantly.
function Appear({ animate, children }) {
  const v = useRef(new Animated.Value(animate ? 0 : 1)).current;
  useEffect(() => {
    if (animate) Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 7 }).start();
  }, []);
  return (
    <Animated.View
      style={{ opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }] }}
    >
      {children}
    </Animated.View>
  );
}

function PhotoBody({ item, onOpen }) {
  const url = useSignedUrl(item.image_path);
  const source = url ? { uri: url, cacheKey: item.image_path } : item.local_uri ? { uri: item.local_uri } : null;
  return (
    <Pressable onPress={() => source && onOpen(item)}>
      {source ? (
        <Image source={source} style={styles.photo} contentFit="cover" transition={180} recyclingKey={item.client_id} />
      ) : (
        <View style={[styles.photo, { backgroundColor: 'rgba(255,255,255,0.1)' }]} />
      )}
    </Pressable>
  );
}

// A document / file: coloured tile with its type, name and size. Tap to open or download.
function FileBody({ item, mine }) {
  const [busy, setBusy] = useState(false);
  const look = fileLook(item.file_name ?? item.body, item.mime_type);
  const open = async () => {
    if (busy) return;
    if (!item.image_path) return item.local_uri && Linking.openURL(item.local_uri).catch(() => {});
    setBusy(true);
    try {
      const url = await fileLink(item.image_path, item.file_name ?? item.body);
      if (Platform.OS === 'web') window.open(url, '_blank', 'noopener');
      else await Linking.openURL(url);
    } catch {
      notify('Couldn’t open the file', 'It may have been deleted. Ask them to send it again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable onPress={open} style={({ pressed }) => [styles.fileRow, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`Open ${item.file_name ?? 'file'}`}>
      <Gradient colors={look.colors} style={styles.fileIcon}>
        <Icon name="file" size={20} color="#fff" />
        <Txt weight="extrabold" size={8} color="#fff" style={{ marginTop: 1, letterSpacing: 0.4 }}>{look.label}</Txt>
      </Gradient>
      <View style={{ flexShrink: 1, minWidth: 120 }}>
        <Txt weight="bold" size={15} numberOfLines={2}>{item.file_name ?? item.body ?? 'File'}</Txt>
        <Txt size={12} color={mine ? 'rgba(255,255,255,0.75)' : colors.textDim}>
          {[fileSize(item.file_size), busy ? 'Opening…' : item.status === 'sending' ? 'Uploading…' : 'Tap to open'].filter(Boolean).join(' · ')}
        </Txt>
      </View>
    </Pressable>
  );
}

// "Replied to your moment": a small picture of the moment above the reply.
function MomentRefCard({ moment, mine, onOpen }) {
  const url = useSignedUrl(moment?.thumb ?? null, 'moments');
  const gone = moment?.expires_at && new Date(moment.expires_at).getTime() < Date.now();
  return (
    <Pressable
      onPress={!gone && onOpen ? () => onOpen(moment) : undefined}
      style={[styles.momentRef, { backgroundColor: mine ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.07)' }]}
      accessibilityLabel={gone ? 'Moment no longer available' : 'See the moment'}
    >
      <View style={styles.momentThumb}>
        {url && !gone ? (
          <Image source={{ uri: url, cacheKey: moment.thumb }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <Gradient colors={moment?.bg ? [moment.bg, '#150E33'] : ['#FF4F9A', '#7B5CFF']} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 3 }]}>
            {moment?.text && !gone ? <Txt weight="bold" size={8} color="#fff" numberOfLines={4} style={{ textAlign: 'center' }}>{moment.text}</Txt> : <Icon name="sparkle" size={16} color="#fff" />}
          </Gradient>
        )}
      </View>
      <View style={{ flexShrink: 1 }}>
        <Txt weight="bold" size={12} color={mine ? 'rgba(255,255,255,0.9)' : colors.accent}>{mine ? 'You replied to their moment' : 'Replied to your moment'}</Txt>
        <Txt size={12} color={mine ? 'rgba(255,255,255,0.7)' : colors.textDim} numberOfLines={1}>
          {gone ? 'Moment no longer available' : moment?.kind === 'video' ? '🎥 Video' : moment?.kind === 'text' ? (moment?.text || 'Text moment') : '📷 Photo'}
        </Txt>
      </View>
    </Pressable>
  );
}

function VideoBody({ item, onOpen }) {
  const url = useSignedUrl(item.thumb_path);
  const source = url ? { uri: url, cacheKey: item.thumb_path } : item.local_thumb ? { uri: item.local_thumb } : null;
  return (
    <Pressable onPress={() => onOpen(item)}>
      <View style={styles.photo}>
        {source ? (
          <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} recyclingKey={item.client_id} />
        ) : (
          <Gradient colors={['#2B1E5C', '#150E33']} style={StyleSheet.absoluteFill} />
        )}
        <View style={styles.videoShade} />
        <Gradient colors={gradients.primary} style={styles.playBtn}>
          <Icon name="play" size={26} color="#fff" />
        </Gradient>
        {item.duration_ms ? (
          <View style={styles.durationChip}>
            <Icon name="video" size={13} color="#fff" />
            <Txt weight="bold" size={12} color="#fff" style={{ lineHeight: 16 }}>{duration(item.duration_ms)}</Txt>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function SnapBody({ item, mine, onOpen, togetherReady, otherName }) {
  const what = item.together_only ? 'together snap' : item.media_kind === 'video' ? 'video snap' : 'snap';
  if (item.together_only && !mine && !item.viewed_at) {
    return (
      <Pressable onPress={() => onOpen(item)} style={[styles.snapRow, styles.snapClosed, togetherReady && styles.togetherReady]}>
        <Txt size={18}>✨</Txt>
        <View style={{ flexShrink: 1 }}>
          <Txt weight="bold" size={15} color={togetherReady ? '#fff' : colors.snap}>
            {togetherReady ? 'Tap to open it together' : 'Together snap'}
          </Txt>
          <Txt size={12} color={colors.textDim}>
            {togetherReady ? `You and ${otherName} are both here` : `Opens only while ${otherName} is in this chat too`}
          </Txt>
        </View>
      </Pressable>
    );
  }
  if (mine) {
    return (
      <View style={styles.snapRow}>
        {item.viewed_at ? <View style={[styles.snapSquare, styles.snapSquareOpen]} /> : <Gradient colors={gradients.snap} style={styles.snapSquare} />}
        <Txt weight="bold" size={15} color={colors.snap}>
          {item.viewed_at ? 'Opened' : item.status ? `Sending ${what}` : item.together_only ? 'Together snap delivered' : item.media_kind === 'video' ? 'Video snap delivered' : 'Snap delivered'}
        </Txt>
      </View>
    );
  }
  if (item.viewed_at) {
    return (
      <View style={styles.snapRow}>
        <View style={[styles.snapSquare, styles.snapSquareOpen]} />
        <Txt weight="semibold" size={15} color={colors.textDim}>{item.together_only ? 'Opened together' : item.media_kind === 'video' ? 'Video snap opened' : 'Snap opened'}</Txt>
      </View>
    );
  }
  return (
    <Pressable onPress={() => onOpen(item)} style={[styles.snapRow, styles.snapClosed]}>
      <Gradient colors={gradients.snap} style={styles.snapSquare} />
      <View>
        <Txt weight="bold" size={15} color={colors.snap}>Tap to view {what}</Txt>
        <Txt size={12} color={colors.textDim}>Plays once, then it’s gone</Txt>
      </View>
    </Pressable>
  );
}

// A rhythm someone tapped out. Tap to feel it as vibration.
function PulseBody({ item, mine, autoPlay }) {
  const [active, setActive] = useState(-1);
  const beat = useRef(new Animated.Value(0)).current;
  const stopRef = useRef(null);
  const pattern = Array.isArray(item.pulse_pattern) ? item.pulse_pattern : [];

  const play = () => {
    stopRef.current?.();
    stopRef.current = playPulse(pattern, (i) => {
      setActive(i);
      beat.setValue(1);
      Animated.spring(beat, { toValue: 0, useNativeDriver: true, speed: 28, bounciness: 14 }).start();
    });
    setTimeout(() => setActive(-1), pulseLength(pattern) + 500);
  };

  useEffect(() => {
    if (autoPlay) play();
  }, [autoPlay]);
  useEffect(() => () => stopRef.current?.(), []);

  return (
    <Pressable onPress={play} style={styles.pulseRow} accessibilityLabel="Play pulse">
      <Animated.View style={{ transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [1, 1.4] }) }] }}>
        <Txt size={30} style={{ lineHeight: 38 }}>💓</Txt>
      </Animated.View>
      <View style={{ gap: 5 }}>
        <Txt weight="bold" size={15}>{mine ? 'You sent a pulse' : 'Pulse'}</Txt>
        <PulseLine pattern={pattern} active={active} width={140} light={mine} />
        <Txt size={12} color={mine ? 'rgba(255,255,255,0.75)' : colors.textDim}>Tap to feel it</Txt>
      </View>
    </Pressable>
  );
}

// Re-renders on a timer so countdowns tick.
function useNow(every) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

function CapsulePhoto({ path, onOpen }) {
  const url = useSignedUrl(path);
  if (!url) return <View style={[styles.capsulePhoto, { backgroundColor: 'rgba(255,255,255,0.1)' }]} />;
  return (
    <Pressable onPress={() => onOpen({ type: 'image', image_path: path })}>
      <Image source={{ uri: url, cacheKey: path }} style={styles.capsulePhoto} contentFit="cover" transition={200} />
    </Pressable>
  );
}

// A sealed message that opens at a set time.
function CapsuleBody({ item, mine, opened, onOpenCapsule, onSealCapsule, onOpenPhoto }) {
  const unlock = new Date(item.unlock_at).getTime();
  const left = unlock - Date.now();
  useNow(left < 3600 * 1000 ? 1000 : 30000);
  const ready = Date.now() >= unlock;
  const reveal = useRef(new Animated.Value(opened ? 1 : 0)).current;

  useEffect(() => {
    if (opened) Animated.spring(reveal, { toValue: 1, useNativeDriver: true, speed: 12, bounciness: 8 }).start();
  }, [!!opened]);

  if (opened) {
    const peeking = mine && !ready;
    return (
      <Animated.View style={{ gap: 6, opacity: reveal, transform: [{ scale: reveal.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }}>
        <Txt weight="bold" size={12} color={mine ? 'rgba(255,255,255,0.8)' : colors.snap}>
          ⏳ {ready ? 'Time capsule · opened' : `Only you can see this until ${dateTimeLabel(item.unlock_at)}`}
        </Txt>
        {opened.image_path ? <CapsulePhoto path={opened.image_path} onOpen={onOpenPhoto} /> : null}
        {opened.body ? <Txt size={16} style={{ lineHeight: 22 }}>{opened.body}</Txt> : null}
        {peeking ? (
          <Pressable onPress={() => onSealCapsule?.(item)} hitSlop={6} style={styles.sealBtn}>
            <Icon name="hourglass" size={14} color="#fff" />
            <Txt weight="bold" size={12} color="#fff">Seal it again</Txt>
          </Pressable>
        ) : null}
      </Animated.View>
    );
  }

  return (
    <Pressable onPress={() => (mine || ready) && onOpenCapsule(item)} style={styles.capsuleRow}>
      <Gradient colors={ready ? gradients.primary : gradients.snap} style={styles.capsuleIcon}>
        <Icon name="hourglass" size={22} color="#fff" />
      </Gradient>
      <View style={{ flexShrink: 1 }}>
        <Txt weight="bold" size={15}>
          {ready ? (mine ? 'Time capsule · opened' : 'Ready to open ✨') : 'Time capsule'}
        </Txt>
        <Txt size={12} color={mine ? 'rgba(255,255,255,0.8)' : colors.textDim}>
          {ready
            ? mine ? 'Tap to see what you sent' : 'Tap to open it'
            : `Opens in ${countdown(left)} · ${dateTimeLabel(item.unlock_at)}`}
        </Txt>
        {mine && !ready ? <Txt size={11} color="rgba(255,255,255,0.65)">Tap to peek at what you sealed</Txt> : null}
      </View>
    </Pressable>
  );
}

function Quote({ quote, name, mine, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityLabel="Go to the original message"
      style={[styles.quote, { borderLeftColor: quote?.type === 'snap' ? colors.snap : mine ? '#fff' : colors.accent }]}
    >
      <Txt weight="bold" size={13} color={mine ? '#fff' : colors.accent} numberOfLines={1}>{name}</Txt>
      <Txt size={13} color={mine ? 'rgba(255,255,255,0.8)' : colors.textDim} numberOfLines={2}>{quote ? snippetOf(quote) : 'Original message'}</Txt>
    </Pressable>
  );
}

// Your messages glow with the brand gradient; theirs are frosted glass.
function BubbleShell({ mine, deleted, bare, style, children, mineColors }) {
  if (bare) return <View style={style}>{children}</View>; // stickers float without a bubble
  if (mine && !deleted) {
    return <Gradient colors={mineColors ?? gradients.mine} style={style}>{children}</Gradient>;
  }
  return (
    <Glass radius={20} strong={!mine} style={[style, mine && { backgroundColor: 'rgba(140,107,255,0.25)' }]}>
      {children}
    </Glass>
  );
}

function summarize(reactions = {}) {
  const counts = {};
  Object.values(reactions).forEach((e) => (counts[e] = (counts[e] || 0) + 1));
  return Object.entries(counts);
}

function MessageBubble({
  item, mine, joinAbove, joinBelow, quote, quoteName, read, replyEnabled = true,
  onLongPress, onReply, onOpenPhoto, onOpenSnap, onRetry,
  autoPlay, capsule, onOpenCapsule, onSealCapsule, togetherReady, otherName, senderLabel,
  mineColors, onPressSender, onReplayEffect, knownHandles, onPressMention, onOpenMoment,
  starred = false, highlighted = false, onPressQuote, onPollVote, myId,
}) {
  const big = 20;
  const small = 6;
  const shape = mine
    ? { borderTopRightRadius: joinAbove ? small : big, borderBottomRightRadius: joinBelow ? small : big }
    : { borderTopLeftRadius: joinAbove ? small : big, borderBottomLeftRadius: joinBelow ? small : big };

  const isPhoto = (item.type === 'image' || item.type === 'video') && !item.deleted;
  const isSticker = item.type === 'sticker' && !item.deleted;
  const reactions = summarize(item.reactions);
  const failed = item.status === 'failed';
  const fx = !item.deleted && item.effect ? effectOf(item.effect) : null;

  const plain = unwrapBody(item.body);
  if (plain.goneAt && Date.now() > plain.goneAt && !item.status) return null;

  const poll = !item.deleted && item.type === 'text' ? decodePoll(item.body) : null;
  const voteKey = poll ? Object.values(item.reactions || {}) : [];
  const counts = poll ? poll.o.map((_, i) => voteKey.filter((e) => e === String(i + 1)).length) : [];
  const mineVote = poll ? item.reactions?.[myId] : null;

  let body;
  if (item.deleted) {
    body = <Txt size={15} color={mine ? 'rgba(255,255,255,0.75)' : colors.textDim}>This message was deleted</Txt>;
  } else if (item.type === 'image') {
    body = (
      <>
        <PhotoBody item={item} onOpen={onOpenPhoto} />
        {item.body ? <MentionText size={16} style={styles.caption} known={knownHandles} mine={mine} onPressMention={onPressMention}>{item.body}</MentionText> : null}
      </>
    );
  } else if (item.type === 'video') {
    body = (
      <>
        <VideoBody item={item} onOpen={onOpenPhoto} />
        {item.body ? <MentionText size={16} style={styles.caption} known={knownHandles} mine={mine} onPressMention={onPressMention}>{item.body}</MentionText> : null}
      </>
    );
  } else if (item.type === 'snap') {
    body = <SnapBody item={item} mine={mine} onOpen={onOpenSnap} togetherReady={togetherReady} otherName={otherName} />;
  } else if (item.type === 'sticker' && !item.deleted) {
    const src = stickerSource(item.body);
    body = src ? (
      <Image source={src} style={styles.sticker} contentFit="contain" transition={120} />
    ) : (
      <Txt size={14} color={colors.textDim}>🎨 Sticker</Txt>
    );
  } else if (item.type === 'voice') {
    body = <VoiceNote item={item} mine={mine} />;
  } else if (item.type === 'pulse') {
    body = <PulseBody item={item} mine={mine} autoPlay={autoPlay} />;
  } else if (item.type === 'capsule') {
    body = <CapsuleBody item={item} mine={mine} opened={capsule} onOpenCapsule={onOpenCapsule} onSealCapsule={onSealCapsule} onOpenPhoto={onOpenPhoto} />;
  } else if (item.type === 'file') {
    body = <FileBody item={item} mine={mine} />;
  } else if (poll) {
    const total = counts.reduce((a, b) => a + b, 0) || 1;
    body = (
      <View style={{ gap: 8, minWidth: 200 }}>
        <Txt weight="bold" size={16} color={mine ? '#fff' : colors.text}>{poll.q}</Txt>
        {poll.o.map((opt, i) => {
          const n = counts[i];
          const on = mineVote === String(i + 1);
          return (
            <Pressable key={i} onPress={() => onPollVote?.(item, i)} style={{ borderRadius: 12, overflow: 'hidden', backgroundColor: mine ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)' }}>
              <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.round((n / total) * 100)}%`, backgroundColor: on ? 'rgba(255,255,255,0.35)' : 'rgba(156,140,255,0.35)' }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 8 }}>
                <Txt weight={on ? 'bold' : 'semibold'} size={14} color={mine ? '#fff' : colors.text}>{opt}</Txt>
                <Txt size={13} color={mine ? 'rgba(255,255,255,0.8)' : colors.textDim}>{n}</Txt>
              </View>
            </Pressable>
          );
        })}
      </View>
    );
  } else {
    body = (
      <>
        {item.moment_ref ? <MomentRefCard moment={item.moment_ref} mine={mine} onOpen={onOpenMoment} /> : null}
        <MentionText size={16} style={{ lineHeight: 22 }} known={knownHandles} mine={mine} onPressMention={onPressMention}>{plain.text}</MentionText>
      </>
    );
  }

  let tick = null;
  if (mine && !item.deleted) {
    if (item.status === 'sending') tick = <Txt size={11} color="rgba(255,255,255,0.7)">•••</Txt>;
    else if (!failed) tick = <Txt weight="extrabold" size={12} color={read ? colors.read : 'rgba(255,255,255,0.7)'}>{read ? '✓✓' : '✓'}</Txt>;
  }

  return (
    <Appear animate={item.animate}>
      <Flash on={highlighted} />
      <View style={[styles.row, { marginTop: joinAbove ? 2 : 10, alignItems: mine ? 'flex-end' : 'flex-start' }]}>
        <SwipeToReply
          enabled={replyEnabled && !item.status && !item.deleted}
          onReply={() => onReply(item)}
          style={{ maxWidth: '80%' }}
        >
          <Pressable
            onLongPress={() => onLongPress(item)}
            delayLongPress={260}
            onPress={failed ? () => onRetry(item) : fx && onReplayEffect ? () => onReplayEffect(item) : undefined}
          >
            <BubbleShell mine={mine} deleted={item.deleted} bare={isSticker} mineColors={mineColors} style={[styles.bubble, shape, isPhoto && styles.photoBubble, isSticker && styles.stickerBubble, failed && { opacity: 0.65 }]}>
              {senderLabel ? (
                <Pressable onPress={onPressSender} disabled={!onPressSender} hitSlop={6} style={styles.sender} accessibilityLabel={`See ${senderLabel.name}’s profile`}>
                  <Txt weight="bold" size={13} color={senderLabel.color} numberOfLines={1} style={{ flexShrink: 1 }}>{senderLabel.name}</Txt>
                  <NameBadge badge={senderLabel.badge} userId={senderLabel.userId} size={12} />
                  {senderLabel.president ? <PresidentBadge compact /> : null}
                </Pressable>
              ) : null}
              {item.forwarded && !item.deleted ? (
                <View style={styles.forwarded}>
                  <Icon name="forward" size={12} color={mine && !isSticker ? 'rgba(255,255,255,0.75)' : colors.textDim} />
                  <Txt size={12} style={{ fontStyle: 'italic' }} color={mine && !isSticker ? 'rgba(255,255,255,0.75)' : colors.textDim}>Forwarded</Txt>
                </View>
              ) : null}
              {item.reply_to && !item.deleted ? <Quote quote={quote} name={quoteName} mine={mine} onPress={onPressQuote && quote ? () => onPressQuote(item.reply_to) : undefined} /> : null}
              {body}
              <View style={[styles.meta, isPhoto && { paddingHorizontal: 8, paddingBottom: 4 }, isSticker && styles.stickerMeta]}>
                {fx ? (
                  <Txt size={11} color={mine && !isSticker ? 'rgba(255,255,255,0.85)' : colors.textDim} accessibilityLabel={`Sent with ${fx.label}. Tap to replay.`}>
                    {fx.emoji} ·
                  </Txt>
                ) : null}
                {starred && !item.deleted ? (
                  <Txt size={11} color={mine && !isSticker ? '#FFE07A' : '#FFC24B'} accessibilityLabel="Starred">★</Txt>
                ) : null}
                {item.edited_at && !item.deleted ? (
                  <Txt size={11} color={mine && !isSticker ? 'rgba(255,255,255,0.72)' : colors.textDim}>edited ·</Txt>
                ) : null}
                <Txt size={11} color={mine && !isSticker ? 'rgba(255,255,255,0.72)' : colors.textDim}>{clock(item.created_at)}</Txt>
                {tick}
              </View>
            </BubbleShell>
          </Pressable>
        </SwipeToReply>

        {reactions.length > 0 && !poll && (
          <View style={[styles.reactions, mine ? { marginRight: 6 } : { marginLeft: 6 }]}>
            {reactions.map(([emoji, n]) => (
              <Txt key={emoji} size={13}>{emoji}{n > 1 ? ` ${n}` : ''}</Txt>
            ))}
          </View>
        )}

        {failed && (
          <Pressable onPress={() => onRetry(item)} hitSlop={8}>
            <Txt weight="semibold" size={12} color={colors.danger} style={{ marginTop: 4 }}>
              Not sent. Tap to retry.
            </Txt>
          </Pressable>
        )}
      </View>
    </Appear>
  );
}

export default React.memo(MessageBubble);

const styles = StyleSheet.create({
  row: { paddingHorizontal: 10 },
  flash: { ...StyleSheet.absoluteFillObject, top: -2, bottom: -4, backgroundColor: 'rgba(255,194,75,0.22)' },
  forwarded: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 3, paddingHorizontal: 2 },
  bubble: { paddingHorizontal: 14, paddingTop: 9, paddingBottom: 6, borderRadius: 20, overflow: 'hidden' },
  photoBubble: { padding: 4, paddingTop: 4, paddingBottom: 0 },
  photo: { width: 236, height: 290, borderRadius: 16, overflow: 'hidden' },
  videoShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(8,5,25,0.25)' },
  playBtn: {
    position: 'absolute', top: '50%', left: '50%', width: 58, height: 58, borderRadius: 29,
    marginLeft: -29, marginTop: -29, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.5)', paddingLeft: 3,
  },
  durationChip: {
    position: 'absolute', left: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999,
  },
  sender: { flexDirection: 'row', alignItems: 'center', gap: 3, marginBottom: 3, paddingHorizontal: 2 },
  pulseRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, paddingRight: 4 },
  sticker: { width: 150, height: 150 },
  stickerBubble: { backgroundColor: 'transparent', paddingHorizontal: 0, paddingVertical: 0 },
  stickerMeta: { alignSelf: 'flex-end', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(11,8,32,0.55)' },
  sealBtn: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.25)',
  },
  capsuleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  capsuleIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  capsulePhoto: { width: 220, height: 220, borderRadius: 14 },
  togetherReady: { borderColor: '#fff', backgroundColor: 'rgba(255,79,154,0.22)' },
  caption: { paddingHorizontal: 8, paddingTop: 6, lineHeight: 22 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, paddingRight: 4, maxWidth: 270 },
  fileIcon: { width: 46, height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  momentRef: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 6, paddingRight: 12, borderRadius: 14, marginBottom: 6, marginTop: 2 },
  momentThumb: { width: 40, height: 56, borderRadius: 9, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.08)' },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 5, marginTop: 2 },
  replyHint: {
    position: 'absolute', left: -2, top: 0, bottom: 0, justifyContent: 'center',
  },
  quote: {
    borderLeftWidth: 3, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10, marginBottom: 6,
    backgroundColor: 'rgba(0,0,0,0.18)', minWidth: 140,
  },
  snapRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  snapSquare: { width: 16, height: 16, borderRadius: 5 },
  snapSquareOpen: { borderWidth: 2, borderColor: 'rgba(255,255,255,0.55)' },
  snapClosed: { borderWidth: 1.5, borderColor: 'rgba(255,194,75,0.7)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, marginVertical: 2 },
  reactions: {
    flexDirection: 'row', gap: 6, marginTop: -6, paddingHorizontal: 9, paddingVertical: 3,
    backgroundColor: '#2A1F55', borderRadius: 999, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.22)',
  },
});
