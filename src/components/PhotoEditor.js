import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Pressable, TextInput, ScrollView, StyleSheet, Image as RNImage, PanResponder } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { captureRef } from 'react-native-view-shot';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import Txt from './Txt';
import Icon from './Icon';
import { Gradient } from './Glass';
import { colors, gradients } from '../theme';
import { notify } from '../lib/dialog';
import { rotatePhoto, cropPhoto, saveToGallery } from '../lib/photo';
import { STICKER_PACKS, myStickers, stickerUrl } from '../lib/stickers';

const EMOJIS = ['😂', '❤️', '🔥', '✨', '😭', '👍', '😍', '🎉'];
const COLORS = ['#FFFFFF', '#FF4F9A', '#FFD873', '#36D1FF', '#4BF0B0', '#111111'];
const PRESETS = [
  { key: 'free', label: 'Free' },
  { key: '1:1', label: '1:1' },
  { key: '4:5', label: '4:5' },
  { key: '16:9', label: '16:9' },
];

function Tool({ label, onPress, on }) {
  return (
    <Pressable onPress={onPress} style={[styles.tool, on && styles.toolOn]} accessibilityLabel={label}>
      <Txt weight="bold" size={13} color="#fff">{label}</Txt>
    </Pressable>
  );
}

export function PhotoTools({ hd, onEdit, onSave, onToggleHd }) {
  return (
    <View style={styles.tools}>
      <Tool label="Edit" onPress={onEdit} />
      <Tool label="Save" onPress={onSave} />
      <Tool label={hd ? 'HD on' : 'HD'} onPress={onToggleHd} on={hd} />
    </View>
  );
}

function Layer({ item, selected, onSelect, onMove }) {
  const itemRef = useRef(item);
  itemRef.current = item;
  const start = useRef({ x: 0, y: 0 });
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      onSelect(itemRef.current.id);
      start.current = { x: itemRef.current.x, y: itemRef.current.y };
    },
    onPanResponderMove: (_, g) => {
      onMove(itemRef.current.id, { x: start.current.x + g.dx, y: start.current.y + g.dy });
    },
  })).current;
  return (
    <View {...pan.panHandlers} style={[styles.layer, { left: item.x, top: item.y, transform: [{ scale: item.scale || 1 }] }, selected && styles.layerOn]}>
      {item.emoji ? (
        <Txt size={42}>{item.emoji}</Txt>
      ) : item.src || item.uri ? (
        <Image source={item.src || { uri: item.uri }} style={{ width: 96, height: 96 }} contentFit="contain" />
      ) : (
        <View style={[styles.textBubble, item.bg && { backgroundColor: 'rgba(0,0,0,0.55)' }]}>
          <Txt weight="extrabold" size={28} color={item.color || '#fff'}>{item.text}</Txt>
        </View>
      )}
    </View>
  );
}

export default function PhotoEditor({ uri, onClose, onDone }) {
  const insets = useSafeAreaInsets();
  const shot = useRef(null);
  const [photo, setPhoto] = useState(uri);
  const [size, setSize] = useState(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [mode, setMode] = useState('edit');
  const [preset, setPreset] = useState('free');
  const [crop, setCrop] = useState(null);
  const [layers, setLayers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [draft, setDraft] = useState('');
  const [color, setColor] = useState('#FFFFFF');
  const [textBg, setTextBg] = useState(false);
  const [mine, setMine] = useState([]);
  const cropRef = useRef(null);

  useEffect(() => { setPhoto(uri); }, [uri]);
  useEffect(() => {
    RNImage.getSize(photo, (w, h) => setSize({ w, h }), () => setSize(null));
  }, [photo]);
  useEffect(() => {
    myStickers().then(setMine).catch(() => setMine([]));
  }, []);

  const fitRef = useRef(null);
  const cropStart = useRef(null);
  const fit = () => {
    if (!size || !box.w) return null;
    const scale = Math.min(box.w / size.w, box.h / size.h);
    const w = size.w * scale;
    const h = size.h * scale;
    return { scale, w, h, x: (box.w - w) / 2, y: (box.h - h) / 2 };
  };
  fitRef.current = fit();

  const startCrop = (key) => {
    const f = fit();
    if (!f) return;
    let w = f.w * 0.8;
    let h = f.h * 0.8;
    if (key === '1:1') { const s = Math.min(w, h); w = s; h = s; }
    if (key === '4:5') { h = Math.min(f.h * 0.85, w * 1.25); w = h * 0.8; }
    if (key === '16:9') { w = Math.min(f.w * 0.9, h * 16 / 9); h = w * 9 / 16; }
    const next = { x: f.x + (f.w - w) / 2, y: f.y + (f.h - h) / 2, w, h };
    setPreset(key);
    setCrop(next);
    cropRef.current = next;
    setMode('crop');
  };

  const cropPan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { cropStart.current = cropRef.current; },
    onPanResponderMove: (_, g) => {
      const c = cropStart.current;
      const f = fitRef.current;
      if (!c || !f) return;
      const next = {
        ...c,
        x: Math.min(f.x + f.w - c.w, Math.max(f.x, c.x + g.dx)),
        y: Math.min(f.y + f.h - c.h, Math.max(f.y, c.y + g.dy)),
      };
      cropRef.current = next;
      setCrop({ ...next });
    },
  })).current;

  const applyCrop = async () => {
    const f = fit();
    if (!f || !crop || !size) return;
    const originX = (crop.x - f.x) / f.scale;
    const originY = (crop.y - f.y) / f.scale;
    try {
      const next = await cropPhoto(photo, { originX, originY, width: crop.w / f.scale, height: crop.h / f.scale });
      setPhoto(next);
      setLayers([]);
      setMode('edit');
    } catch (e) {
      notify('Couldn’t crop', e?.message ?? 'Try again.');
    }
  };

  const addText = () => {
    const text = draft.trim();
    if (!text) return;
    setLayers((list) => [...list, { id: String(Date.now()), text, color, bg: textBg, x: 40, y: 80, scale: 1 }]);
    setDraft('');
    setMode('edit');
  };

  const addSticker = (sticker) => {
    setLayers((list) => [...list, { id: String(Date.now()), ...sticker, x: 50, y: 120, scale: 1 }]);
    setMode('edit');
  };

  const moveLayer = (id, pos) => {
    setLayers((list) => list.map((l) => (l.id === id ? { ...l, x: pos.x, y: pos.y } : l)));
  };

  const bump = (dir) => {
    setLayers((list) => list.map((l) => (l.id === selected ? { ...l, scale: Math.max(0.4, Math.min(4, (l.scale || 1) + dir)) } : l)));
  };

  const flatten = async () => {
    const next = await captureRef(shot, { format: 'jpg', quality: 1, result: 'tmpfile' });
    return next;
  };

  const done = async () => {
    try {
      const next = layers.length ? await flatten() : photo;
      onDone(next);
    } catch (e) {
      notify('Couldn’t save the edit', e?.message ?? 'Try again.');
    }
  };

  const save = async () => {
    try {
      const next = layers.length ? await flatten() : photo;
      await saveToGallery(next);
      notify('Saved', 'The photo is in your gallery.');
    } catch (e) {
      notify('Couldn’t save', e?.message ?? 'Allow photo access and try again.');
    }
  };

  const shown = fit();

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <GestureHandlerRootView style={styles.root}>
        <View
          ref={shot}
          collapsable={false}
          style={styles.stage}
          onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        >
          {shown ? (
            <Image source={{ uri: photo }} style={{ position: 'absolute', left: shown.x, top: shown.y, width: shown.w, height: shown.h }} contentFit="fill" />
          ) : (
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="contain" />
          )}
          {layers.map((item) => (
            <Layer key={item.id} item={item} selected={selected === item.id} onSelect={setSelected} onMove={(id, pos) => moveLayer(id, pos)} />
          ))}
        </View>

        {mode === 'crop' && crop ? (
          <View {...cropPan.panHandlers} style={[styles.crop, { left: crop.x, top: crop.y, width: crop.w, height: crop.h }]} />
        ) : null}

        <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={onClose} style={styles.round}><Icon name="close" size={22} color="#fff" /></Pressable>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {selected ? (
              <>
                <Tool label="Smaller" onPress={() => bump(-0.15)} />
                <Tool label="Bigger" onPress={() => bump(0.15)} />
              </>
            ) : null}
            <Pressable onPress={done}><Gradient colors={gradients.primary} style={styles.done}><Txt weight="bold" color="#fff">Done</Txt></Gradient></Pressable>
          </View>
        </View>

        <View style={[styles.dock, { paddingBottom: insets.bottom + 10 }]}>
          {mode === 'text' ? (
            <View style={{ gap: 8 }}>
              <TextInput value={draft} onChangeText={setDraft} placeholder="Type on the photo" placeholderTextColor="rgba(255,255,255,0.6)" style={styles.input} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {COLORS.map((c) => (
                  <Pressable key={c} onPress={() => setColor(c)} style={[styles.swatch, { backgroundColor: c }, color === c && styles.swatchOn]} />
                ))}
                <Tool label={textBg ? 'Box on' : 'Box'} onPress={() => setTextBg((v) => !v)} on={textBg} />
                <Tool label="Add text" onPress={addText} />
              </ScrollView>
            </View>
          ) : null}
          {mode === 'stickers' ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, alignItems: 'center' }}>
              {EMOJIS.map((emoji) => (
                <Pressable key={emoji} onPress={() => addSticker({ emoji })}><Txt size={32}>{emoji}</Txt></Pressable>
              ))}
              {STICKER_PACKS.flatMap((p) => p.stickers).slice(0, 16).map((s) => (
                <Pressable key={s.id} onPress={() => addSticker({ src: s.src })}>
                  <Image source={s.src} style={styles.sticker} contentFit="contain" />
                </Pressable>
              ))}
              {mine.slice(0, 12).map((s) => (
                <Pressable key={s.id} onPress={() => addSticker({ uri: stickerUrl(s.path) })}>
                  <Image source={{ uri: stickerUrl(s.path) }} style={styles.sticker} contentFit="contain" />
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {mode === 'crop' ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {PRESETS.map((p) => <Tool key={p.key} label={p.label} on={preset === p.key} onPress={() => startCrop(p.key)} />)}
              <Tool label="Apply crop" onPress={applyCrop} />
            </ScrollView>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Tool label="Crop" on={mode === 'crop'} onPress={() => startCrop(preset)} />
            <Tool label="Rotate" onPress={async () => { try { setPhoto(await rotatePhoto(photo)); setLayers([]); } catch (e) { notify('Couldn’t rotate', e?.message ?? 'Try again.'); } }} />
            <Tool label="Text" on={mode === 'text'} onPress={() => setMode('text')} />
            <Tool label="Stickers" on={mode === 'stickers'} onPress={() => setMode('stickers')} />
            <Tool label="Save" onPress={save} />
          </ScrollView>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  stage: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  done: { height: 40, paddingHorizontal: 16, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 10, paddingHorizontal: 12, paddingTop: 10, backgroundColor: 'rgba(0,0,0,0.55)' },
  tools: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 8 },
  tool: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)' },
  toolOn: { backgroundColor: '#7B5CFF' },
  crop: { position: 'absolute', borderWidth: 2, borderColor: '#fff' },
  layer: { position: 'absolute' },
  layerOn: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)', borderRadius: 8 },
  textBubble: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  input: { color: '#fff', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 },
  swatch: { width: 28, height: 28, borderRadius: 14 },
  swatchOn: { borderWidth: 2, borderColor: '#fff' },
  sticker: { width: 56, height: 56 },
});
