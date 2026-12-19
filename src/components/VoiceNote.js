import React, { useEffect, useRef, useState } from 'react';
import { View, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useVoicePlayer } from '../lib/voicePlayer';
import Txt from './Txt';
import Icon from './Icon';
import { Gradient } from './Glass';
import { useSignedUrl } from '../hooks/useSignedUrl';
import { colors, gradients } from '../theme';

const RATES = [1, 1.5, 2];
let nowPlaying = null; // only one voice note plays at a time

const clock = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function Player({ uri, item, mine }) {
  const status = useVoicePlayer(uri);
  const player = status.id;
  const [rate, setRate] = useState(1);
  const [echo, setEcho] = useState(false);
  const echoed = useRef(false);
  const total = status.duration || (item.duration_ms ? item.duration_ms / 1000 : 0);
  const progress = total ? Math.min(1, (status.currentTime || 0) / total) : 0;
  const bars = Array.isArray(item.waveform) && item.waveform.length ? item.waveform : Array(40).fill(0.3);

  const pauseRef = useRef(status.pause);
  pauseRef.current = status.pause;
  useEffect(() => () => {
    if (nowPlaying?.id === player) nowPlaying = null;
  }, []);

  useEffect(() => {
    if (!echo || !status.finished || echoed.current) return;
    echoed.current = true;
    status.setRate(1.5);
    status.seekTo(0);
    status.play();
  }, [echo, status.finished]);

  // No waiting before play(): iPhone browsers only allow sound straight from the tap.
  const toggle = () => {
    if (status.playing) return status.pause();
    if (nowPlaying && nowPlaying.id !== player) {
      try { nowPlaying.pause(); } catch {}
    }
    nowPlaying = { id: player, pause: () => pauseRef.current() };
    if (status.finished || (total && status.currentTime >= total - 0.15)) status.seekTo(0);
    status.play();
  };

  const startEcho = () => {
    echoed.current = false;
    setEcho(true);
    if (!status.playing) toggle();
  };

  const cycleRate = () => {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    setRate(next);
    status.setRate(next);
  };

  const dim = mine ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.28)';
  const lit = mine ? '#fff' : colors.pink;

  return (
    <View style={styles.row}>
      <Pressable onPress={toggle} onLongPress={startEcho} accessibilityLabel={status.playing ? 'Pause voice note' : 'Play voice note'}>
        {mine ? (
          <View style={[styles.play, { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
            <Icon name={status.playing ? 'pause' : 'play'} size={20} color="#fff" />
          </View>
        ) : (
          <Gradient colors={gradients.primary} style={styles.play}>
            <Icon name={status.playing ? 'pause' : 'play'} size={20} color="#fff" />
          </Gradient>
        )}
      </Pressable>
      <View style={{ gap: 4 }}>
        <View style={styles.wave}>
          {bars.map((b, i) => (
            <View
              key={i}
              style={[styles.bar, { height: 4 + Math.max(0.1, b) * 22, backgroundColor: i / bars.length <= progress ? lit : dim }]}
            />
          ))}
        </View>
        <View style={styles.meta}>
          <Txt size={11} color={status.failed ? colors.danger : mine ? 'rgba(255,255,255,0.8)' : colors.textDim}>
            {status.failed ? 'Can’t play here · tap to retry' : echo ? 'Echo' : status.playing || status.currentTime > 0 ? clock(status.currentTime) : clock(total)}
          </Txt>
          <Pressable onPress={cycleRate} hitSlop={8} style={styles.rate}>
            <Txt weight="bold" size={11} color="#fff">{rate}×</Txt>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

// A voice note in the chat: play/pause, waveform that fills as it plays, and 1× / 1.5× / 2× speed.
export default function VoiceNote({ item, mine }) {
  const url = useSignedUrl(item.image_path);
  const uri = url ?? item.local_uri ?? null;
  if (!uri) {
    return (
      <View style={[styles.row, { paddingVertical: 8 }]}>
        <ActivityIndicator color={mine ? '#fff' : colors.pink} />
        <Txt size={13} color={mine ? 'rgba(255,255,255,0.8)' : colors.textDim}>Voice note</Txt>
      </View>
    );
  }
  return <Player key={uri} uri={uri} item={item} mine={mine} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2, minWidth: 220 },
  play: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', paddingLeft: 2 },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 28, width: 164, overflow: 'hidden' },
  bar: { width: 2.2, borderRadius: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rate: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.18)' },
});
