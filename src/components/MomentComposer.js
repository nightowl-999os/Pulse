import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Pressable, TextInput, KeyboardAvoidingView, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import Txt from './Txt';
import Icon from './Icon';
import Sheet, { Grabber } from './Sheet';
import { Gradient } from './Glass';
import { postMoment } from '../lib/api';
import { makeThumbnail } from '../lib/media';
import { notify } from '../lib/dialog';
import { friendlyError } from '../lib/errors';
import { colors, font, gradients, MOMENT_BGS } from '../theme';
import { useAura } from '../context/AuraContext';
import AuraTag from './AuraTag';
import MentionSuggest from './MentionSuggest';
import { AudienceSheet, PeoplePicker, CloseFriendsSheet, AUDIENCES } from './AudiencePicker';
import { useSyncs } from '../hooks/useSyncs';
import { activeMention, insertMention, suggest, mentionIds } from '../lib/mentions';
import { useKeyboardOverlap } from './KeyboardAvoid';
import { prepareForSend, saveToGallery } from '../lib/photo';
import PhotoEditor, { PhotoTools } from './PhotoEditor';


// Fill the whole screen. (On the web a video only stretches with a real width and height;
// otherwise it shows at its own size in the top-left corner.)
const FILL = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' };
const MAX_MOMENT_VIDEO_MS = 60 * 1000;

function Option({ icon, tint, title, text, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.glassPressed }]}>
      <Gradient colors={tint} style={styles.optionIcon}>
        <Icon name={icon} size={24} color="#fff" />
      </Gradient>
      <View style={{ flex: 1 }}>
        <Txt weight="bold" size={17}>{title}</Txt>
        <Txt size={13} color={colors.textDim}>{text}</Txt>
      </View>
    </Pressable>
  );
}

function VideoPreview({ uri }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  return <VideoView player={player} style={FILL} contentFit="contain" nativeControls={false} />;
}

// Post a photo, video or text moment. It disappears after 24 hours (48 with Pulse Aura).
export default function MomentComposer({ visible, userId, onClose, onPosted, onUpsell }) {
  const insets = useSafeAreaInsets();
  const { isAura } = useAura();
  const bottomRef = useRef(null);
  const overlap = useKeyboardOverlap(bottomRef);
  const [hours, setHours] = useState(24);
  const [stage, setStage] = useState('pick'); // pick | media | text
  const [media, setMedia] = useState(null);
  const [hd, setHd] = useState(false);
  const [editing, setEditing] = useState(false);
  const [caption, setCaption] = useState('');
  const [text, setText] = useState('');
  const [bg, setBg] = useState('violet');
  const [posting, setPosting] = useState(false);
  const [audience, setAudience] = useState('syncs');
  const [people, setPeople] = useState([]); // for 'custom'
  const [sheet, setSheet] = useState(null); // 'audience' | 'people' | 'close'
  const [caret, setCaret] = useState(null);
  const syncs = useSyncs(visible ? userId : null);

  useEffect(() => {
    if (!visible) {
      setStage('pick'); setMedia(null); setCaption(''); setText(''); setBg('violet'); setPosting(false); setHours(24);
      setAudience('syncs'); setPeople([]); setSheet(null); setCaret(null); setHd(false); setEditing(false);
    }
  }, [visible]);

  // @tag syncs in the caption (or text moment).
  const words = stage === 'text' ? text : caption;
  const setWords = stage === 'text' ? setText : setCaption;
  const tagAt = caret != null ? activeMention(words, caret) : null;
  const tagList = tagAt ? suggest(syncs.synced, tagAt.query) : [];
  const pickTag = (p) => {
    const next = insertMention(words, tagAt, p.username);
    setWords(next.text);
    setCaret(next.caret);
  };

  const chooseAudience = (key) => {
    if (key === 'custom') return setSheet('people');
    setAudience(key);
    setSheet(null);
  };

  const pick = async (source) => {
    try {
      let res;
      if (source === 'gallery') {
        res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.75 });
      } else {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return notify('Camera is off', 'Allow camera access in your phone settings to post moments.');
        res = source === 'video'
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'], videoMaxDuration: 30 })
          : await ImagePicker.launchCameraAsync({ quality: 1 });
      }
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      const isVideo = a.type === 'video' || source === 'video';
      if (isVideo && a.duration && a.duration > MAX_MOMENT_VIDEO_MS) {
        return notify('Video too long', 'Moments can be up to 60 seconds. Trim it and try again.');
      }
      setMedia({ uri: a.uri, kind: isVideo ? 'video' : 'image', mimeType: a.mimeType ?? (isVideo ? 'video/mp4' : 'image/jpeg'), duration: a.duration ?? null });
      setStage('media');
    } catch (e) {
      notify('Couldn’t open that', friendlyError(e));
    }
  };

  const share = async () => {
    setPosting(true);
    try {
      const who = { audience, people: audience === 'custom' ? people : [], mentions: mentionIds(words, syncs.synced) };
      if (stage === 'text') {
        await postMoment(userId, { kind: 'text', body: text, bg, hours, ...who });
      } else {
        let uri = media.uri;
        let mimeType = media.mimeType;
        if (media.kind === 'image') {
          const ready = await prepareForSend(uri, { hd });
          uri = ready.uri;
          mimeType = ready.mimeType;
        }
        const thumbUri = media.kind === 'video' ? await makeThumbnail(uri) : null;
        await postMoment(userId, {
          kind: media.kind, uri, mimeType, thumbUri, body: caption, durationMs: media.duration, hours, ...who,
        });
      }
      onPosted?.();
    } catch (e) {
      setPosting(false);
      notify('Moment not shared', friendlyError(e));
    }
  };

  const shareButton = (disabled) => (
    <Pressable onPress={share} disabled={disabled || posting} style={({ pressed }) => [{ opacity: disabled ? 0.5 : 1 }, pressed && { transform: [{ scale: 0.96 }] }]}>
      <Gradient colors={MOMENT_BGS.mint} horizontal style={styles.shareBtn}>
        {posting ? <ActivityIndicator color="#fff" /> : <Txt weight="extrabold" size={15} color="#fff">Share moment</Txt>}
      </Gradient>
    </Pressable>
  );

  if (stage === 'pick') {
    return (
      <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
        <Sheet style={{ paddingTop: 10, paddingHorizontal: 12, paddingBottom: insets.bottom + 16 }}>
          <Grabber />
          <Txt weight="extrabold" size={22} style={{ paddingHorizontal: 8 }}>New moment</Txt>
          <Txt size={14} color={colors.textDim} style={{ paddingHorizontal: 8, marginBottom: 6 }}>
            It lasts {hours} hours. You choose who sees it on the next step.
          </Txt>
          <View style={styles.hoursRow}>
            {[24, 48].map((h) => {
              const locked = h === 48 && !isAura;
              const on = hours === h;
              return (
                <Pressable
                  key={h}
                  onPress={() => (locked ? onUpsell?.() : setHours(h))}
                  style={[styles.hoursChip, on && styles.hoursOn]}
                  accessibilityLabel={`Lasts ${h} hours`}
                >
                  <Txt weight="bold" size={14}>{h} hours</Txt>
                  {h === 48 ? <AuraTag locked={locked} /> : null}
                </Pressable>
              );
            })}
          </View>
          <Option icon="image" tint={gradients.cool} title="Photo or video" text="From your gallery (videos up to 60s)" onPress={() => pick('gallery')} />
          <Option icon="camera" tint={gradients.snap} title="Take a photo" text="Snap something right now" onPress={() => pick('camera')} />
          <Option icon="video" tint={gradients.primary} title="Record a video" text="Up to 30 seconds" onPress={() => pick('video')} />
          <Option icon="text" tint={MOMENT_BGS.mint} title="Text" text="Words on a colourful background" onPress={() => setStage('text')} />
        </Sheet>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#000' }} behavior="padding">
        {stage === 'media' && media ? (
          media.kind === 'video'
            ? <VideoPreview key={media.uri} uri={media.uri} />
            : <Image source={{ uri: media.uri }} style={FILL} contentFit="contain" />
        ) : (
          <Gradient colors={MOMENT_BGS[bg]} style={[StyleSheet.absoluteFill, styles.textStage, { paddingBottom: 120 + overlap }]}>
            <TextInput
              value={text}
              onChangeText={setText}
              onSelectionChange={(e) => setCaret(e.nativeEvent.selection?.end ?? null)}
              placeholder="Type your moment…"
              placeholderTextColor="rgba(255,255,255,0.7)"
              style={styles.bigText}
              multiline
              autoFocus
              maxLength={300}
              selectionColor="#fff"
              textAlign="center"
            />
          </Gradient>
        )}

        <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
          <Pressable onPress={onClose} style={styles.round} hitSlop={8} accessibilityLabel="Cancel">
            <Icon name="close" size={22} color="#fff" />
          </Pressable>
          <Pressable onPress={() => setSheet('audience')} style={styles.audChip} accessibilityLabel={`Who can see it: ${AUDIENCES[audience].label}`}>
            <Txt size={14}>{AUDIENCES[audience].emoji}</Txt>
            <Txt weight="bold" size={13} color="#fff">
              {audience === 'custom' ? `${people.length} ${people.length === 1 ? 'person' : 'people'}` : AUDIENCES[audience].label}
            </Txt>
            <View style={{ transform: [{ rotate: '90deg' }] }}><Icon name="chevron" size={14} color="#fff" /></View>
          </Pressable>
        </View>
        {stage === 'text' && (
          <View style={[styles.dotsRow, { top: insets.top + 64 }]}>
            <View style={styles.dots}>
              {Object.keys(MOMENT_BGS).map((k) => (
                <Pressable key={k} onPress={() => setBg(k)} hitSlop={6}>
                  <Gradient colors={MOMENT_BGS[k]} style={[styles.dot, bg === k && styles.dotOn]} />
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <View ref={bottomRef} style={[styles.bottom, { paddingBottom: insets.bottom + 14, bottom: overlap }]}>
          {stage === 'media' && media?.kind === 'image' ? (
            <PhotoTools
              hd={hd}
              onToggleHd={() => setHd((v) => !v)}
              onEdit={() => setEditing(true)}
              onSave={async () => {
                try {
                  await saveToGallery(media.uri);
                  notify('Saved', 'The photo is in your gallery.');
                } catch (e) {
                  notify('Couldn’t save', e?.message ?? 'Allow photo access and try again.');
                }
              }}
            />
          ) : null}
          {tagList.length ? <MentionSuggest people={tagList.map((p) => ({ ...p, id: p.user_id }))} onPick={pickTag} style={styles.tagBox} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          {stage === 'media' ? (
            <TextInput
              value={caption}
              onChangeText={setCaption}
              onSelectionChange={(e) => setCaret(e.nativeEvent.selection?.end ?? null)}
              placeholder="Add a caption · @ to tag"
              placeholderTextColor="rgba(255,255,255,0.6)"
              style={styles.caption}
              maxLength={300}
              multiline
            />
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {shareButton(stage === 'text' && !text.trim())}
          </View>
        </View>
      </KeyboardAvoidingView>
      {editing && media?.kind === 'image' ? (
        <PhotoEditor
          uri={media.uri}
          onClose={() => setEditing(false)}
          onDone={(next) => { setMedia((m) => ({ ...m, uri: next, mimeType: 'image/jpeg' })); setEditing(false); }}
        />
      ) : null}

      <AudienceSheet
        visible={sheet === 'audience'}
        value={audience}
        customCount={people.length}
        onPick={chooseAudience}
        onEditClose={() => setSheet('close')}
        onClose={() => setSheet(null)}
      />
      <PeoplePicker
        visible={sheet === 'people'}
        title="🎯 Who can see it?"
        subtitle="Only the people you tick (and anyone you @tag)."
        people={syncs.loading ? null : syncs.synced}
        selected={people}
        onDone={(ids) => { setPeople(ids); setAudience('custom'); setSheet(null); }}
        onClose={() => setSheet('audience')}
      />
      <CloseFriendsSheet
        visible={sheet === 'close'}
        people={syncs.loading ? null : syncs.synced}
        onSaved={() => setAudience('close')}
        onClose={() => setSheet('audience')}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  hoursRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 8, marginBottom: 8 },
  hoursChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
    backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder,
  },
  hoursOn: { borderColor: '#B9A4FF', backgroundColor: 'rgba(185,164,255,0.2)' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 14, borderRadius: 20 },
  optionIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  textStage: { alignItems: 'center', justifyContent: 'center', padding: 28 },
  bigText: { color: '#fff', fontFamily: font.extrabold, fontSize: 30, lineHeight: 40, width: '100%', textAlign: 'center' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  audChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)',
  },
  dotsRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  tagBox: { position: 'absolute', left: 4, right: 4, bottom: '100%', marginHorizontal: 0 },
  dots: { flexDirection: 'row', gap: 10, backgroundColor: 'rgba(0,0,0,0.3)', padding: 8, borderRadius: 999 },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: 'transparent' },
  dotOn: { borderColor: '#fff' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 8, paddingHorizontal: 14, paddingTop: 14 },
  caption: {
    flex: 1, color: '#fff', fontFamily: font.medium, fontSize: 16, maxHeight: 110,
    backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12,
  },
  shareBtn: { paddingHorizontal: 20, paddingVertical: 14, borderRadius: 999, minWidth: 140, alignItems: 'center' },
});
