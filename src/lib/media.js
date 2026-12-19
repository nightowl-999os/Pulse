import { Platform } from 'react-native';

export const MAX_VIDEO_MS = 2 * 60 * 1000; // gallery videos
export const SNAP_VIDEO_SECONDS = 15;      // recorded video snaps

// A still frame from the video, shown in the chat before it's played.
// Loaded only on phones, since the thumbnail tool doesn't exist in browsers.
export async function makeThumbnail(uri) {
  if (Platform.OS === 'web') return null;
  try {
    const VideoThumbnails = require('expo-video-thumbnails');
    const { uri: thumb } = await VideoThumbnails.getThumbnailAsync(uri, { time: 300, quality: 0.6 });
    return thumb;
  } catch {
    return null;
  }
}

// ---------- files (documents) ----------
// Matches what the "media" storage bucket accepts (see 020_social.sql).
const FILE_TYPES = [
  /^image\//, /^video\//, /^audio\//,
  /^application\/pdf$/, /^text\/(plain|csv)$/, /^application\/rtf$/,
  /^application\/(zip|x-zip-compressed|x-rar-compressed|vnd\.rar|x-7z-compressed)$/,
  /^application\/msword$/, /^application\/vnd\.openxmlformats-officedocument\./,
  /^application\/vnd\.ms-(excel|powerpoint)$/, /^application\/vnd\.oasis\.opendocument\./,
  /^application\/(epub\+zip|json)$/,
];
const BY_EXT = {
  pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', rtf: 'application/rtf', json: 'application/json',
  zip: 'application/zip', rar: 'application/vnd.rar', '7z': 'application/x-7z-compressed',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation', epub: 'application/epub+zip',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', aac: 'audio/aac',
  mp4: 'video/mp4', mov: 'video/quicktime', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic',
};

// Best guess at a file's type (some phones don't say).
export function fileType(name = '', given = '') {
  if (given && given !== 'application/octet-stream') return given;
  const ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? '').toLowerCase();
  return BY_EXT[ext] ?? given ?? 'application/octet-stream';
}
export const canSendFile = (mime) => FILE_TYPES.some((re) => re.test(mime || ''));

export function fileSize(bytes) {
  if (bytes == null) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

// Icon + colour for a file bubble.
export function fileLook(name = '', mime = '') {
  const m = fileType(name, mime);
  if (m.startsWith('audio/')) return { label: 'Audio', colors: ['#FF8A5C', '#FF4F9A'] };
  if (m.startsWith('video/')) return { label: 'Video', colors: ['#7B5CFF', '#C64BFF'] };
  if (m.startsWith('image/')) return { label: 'Image', colors: ['#36D1FF', '#7B5CFF'] };
  if (m === 'application/pdf') return { label: 'PDF', colors: ['#FF5C7A', '#E8364F'] };
  if (/word|opendocument\.text|rtf/.test(m)) return { label: 'DOC', colors: ['#3A7BFF', '#2B4FD8'] };
  if (/sheet|excel|csv/.test(m)) return { label: 'SHEET', colors: ['#1FBF7F', '#0E8F5C'] };
  if (/presentation|powerpoint/.test(m)) return { label: 'SLIDES', colors: ['#FFB547', '#FF7A59'] };
  if (/zip|rar|7z/.test(m)) return { label: 'ZIP', colors: ['#9C8CFF', '#5B4CC9'] };
  return { label: 'FILE', colors: ['#8E8AA8', '#5D5976'] };
}
