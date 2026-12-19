// Voice notes recorded in a browser.
// Chrome (on Chromebooks, Windows, Android browsers…) records Opus audio (WebM or MP4), which many
// iPhones can't play. So unless the browser recorded AAC (which every device plays), we turn the
// recording into a WAV file before sending. WAV plays everywhere, including every iPhone.
import { Platform } from 'react-native';

const web = Platform.OS === 'web' && typeof window !== 'undefined';
const AAC = 'audio/mp4;codecs=mp4a.40.2';
const RATE = 16000; // clear for voice, and small enough (about 1.9 MB a minute)
let recordedAs = null;

// Ask for AAC where the browser can record it, and remember what it actually used.
if (web && window.MediaRecorder && !window.MediaRecorder.__pulse) {
  const Original = window.MediaRecorder;
  let aacOk = false;
  try {
    aacOk = Original.isTypeSupported(AAC);
  } catch {}
  class PulseRecorder extends Original {
    constructor(stream, options = {}) {
      const audioOnly = stream?.getVideoTracks?.().length === 0;
      super(stream, audioOnly && aacOk ? { ...options, mimeType: AAC } : options);
      if (audioOnly) recordedAs = this.mimeType || options.mimeType || null;
    }
  }
  PulseRecorder.__pulse = true;
  window.MediaRecorder = PulseRecorder;
}

async function sniff(blob) {
  const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  if (String.fromCharCode(...head.slice(4, 8)) === 'ftyp') return 'audio/mp4';
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'audio/webm';
  if (String.fromCharCode(...head.slice(0, 4)) === 'OggS') return 'audio/ogg';
  if (String.fromCharCode(...head.slice(0, 4)) === 'RIFF') return 'audio/wav';
  return blob.type?.split(';')[0] || 'audio/webm';
}

function encodeWav(samples, rate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

async function toWav(blob) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const length = Math.max(1, Math.ceil(decoded.duration * RATE));
    const off = new OfflineAudioContext(1, length, RATE); // mixes down to mono and resamples
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start();
    const out = await off.startRendering();
    return encodeWav(out.getChannelData(0), RATE);
  } finally {
    ctx.close?.().catch?.(() => {});
  }
}

// Get a recorded voice note ready to send: { uri, mime }.
export async function prepareVoiceNote(uri) {
  if (!web) return { uri, mime: 'audio/mp4' };
  let blob;
  try {
    blob = await (await fetch(uri)).blob();
  } catch {
    return { uri, mime: 'audio/webm' };
  }
  const type = await sniff(blob).catch(() => 'audio/webm');
  const isAac = type === 'audio/mp4' && (!recordedAs || /mp4a|aac/i.test(recordedAs) || !/opus/i.test(recordedAs));
  if (isAac || type === 'audio/wav') return { uri, mime: type };
  try {
    const wav = await toWav(blob);
    return { uri: URL.createObjectURL(wav), mime: 'audio/wav' };
  } catch {
    return { uri, mime: type }; // couldn't convert: send as it is
  }
}
