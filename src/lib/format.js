const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const ms = (v) => (v ? new Date(v).getTime() : 0);
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const daysAgo = (d) => Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);

export const dayKey = (v) => startOfDay(new Date(v));
export const sameDay = (a, b) => dayKey(a) === dayKey(b);

export function clock(v) {
  if (!v) return '';
  const d = new Date(v);
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ap}`;
}

export function dayLabel(v) {
  const d = new Date(v);
  const n = daysAgo(d);
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  if (n < 7) return DAYS[d.getDay()];
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function listTime(v) {
  if (!v) return '';
  const d = new Date(v);
  const n = daysAgo(d);
  if (n === 0) return clock(v);
  if (n === 1) return 'Yesterday';
  if (n < 7) return SHORT[d.getDay()];
  return `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`;
}

export function lastSeenLabel(v) {
  if (!v) return '';
  const d = new Date(v);
  if (Date.now() - d.getTime() < 60000) return 'last seen just now';
  const n = daysAgo(d);
  if (n === 0) return `last seen today at ${clock(v)}`;
  if (n === 1) return `last seen yesterday at ${clock(v)}`;
  return `last seen ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const POLL_MARK = '\u2060poll:';
export const GONE_MARK = '\u2060gone:';

export function encodePoll(question, options) {
  return POLL_MARK + JSON.stringify({ q: question, o: options.filter(Boolean).slice(0, 4) });
}

export function decodePoll(body) {
  if (typeof body !== 'string' || !body.startsWith(POLL_MARK)) return null;
  try {
    const d = JSON.parse(body.slice(POLL_MARK.length));
    if (!d?.q || !Array.isArray(d.o) || d.o.length < 2) return null;
    return { q: String(d.q), o: d.o.map(String) };
  } catch {
    return null;
  }
}

// Timed messages store an expiry in the text so both phones hide them without a new database column.
export function wrapVanish(body, goneAt) {
  if (!goneAt) return body;
  return `${GONE_MARK}${goneAt}\n${body}`;
}

export function unwrapBody(body) {
  if (typeof body !== 'string' || !body.startsWith(GONE_MARK)) return { text: body || '', goneAt: 0 };
  const nl = body.indexOf('\n');
  if (nl < 0) return { text: body, goneAt: 0 };
  return { text: body.slice(nl + 1), goneAt: Number(body.slice(GONE_MARK.length, nl)) || 0 };
}

export function snippetOf(m) {
  if (!m) return '';
  if (m.deleted) return 'Deleted message';
  if (m.type === 'sticker') return '🎨 Sticker';
  if (m.type === 'voice') return '🎤 Voice note';
  if (m.type === 'pulse') return '💓 Pulse';
  if (m.type === 'capsule') return '⏳ Time capsule';
  if (m.type === 'file') return `📎 ${m.file_name ?? m.body ?? 'File'}`;
  if (typeof m.body === 'string' && m.body.startsWith('\u2060poll:')) return '📊 Poll';
  if (typeof m.body === 'string' && m.body.startsWith('\u2060gone:')) {
    const text = unwrapBody(m.body).text;
    return text || 'Message';
  }
  if (m.type === 'snap' && m.together_only) return '✨ Together snap';
  if (m.type === 'snap') return m.media_kind === 'video' ? '📸 Video snap' : '📸 Snap';
  if (m.type === 'image') return m.body ? `📷 ${m.body}` : '📷 Photo';
  if (m.type === 'video') return m.body ? `🎥 ${m.body}` : '🎥 Video';
  return m.body;
}

export function duration(msTotal) {
  if (!msTotal) return '';
  const total = Math.round(msTotal / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// "Fri 24 Oct · 9:00 PM"
export function dateTimeLabel(v) {
  if (!v) return '';
  const d = new Date(v);
  return `${SHORT[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} · ${clock(v)}`;
}

// "2d 4h", "3h 12m", "8m", "40s"
export function countdown(msLeft) {
  const s = Math.max(0, Math.round(msLeft / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

// Minutes left until a time, e.g. for "free to talk · 42m left".
export const minutesLeft = (v) => Math.max(0, Math.round((new Date(v).getTime() - Date.now()) / 60000));
