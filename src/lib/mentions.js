// @mentions: finding them while typing, and turning text into tagged ids.
const HANDLE = /(^|[^\w@.])@([a-z0-9_.]{1,30})/gi;

// The "@partial" word right before the cursor, if any: { start, query }.
export function activeMention(text, caret) {
  const end = caret ?? text.length;
  const before = text.slice(0, end);
  const m = /(^|\s)@([a-z0-9_.]{0,30})$/i.exec(before);
  if (!m) return null;
  return { start: end - m[2].length - 1, end, query: m[2].toLowerCase() };
}

// Replace "@par" with "@username " and say where the cursor goes.
export function insertMention(text, at, username) {
  const rest = text.slice(at.end);
  const gap = rest.startsWith(' ') ? '' : ' ';
  const next = `${text.slice(0, at.start)}@${username}${gap}${rest}`;
  return { text: next, caret: at.start + username.length + 2 };
}

// People whose username or name starts with what's typed (best 5).
export function suggest(people, query) {
  const q = (query ?? '').toLowerCase();
  return people
    .filter((p) => p.username)
    .map((p) => {
      const u = p.username.toLowerCase();
      const n = (p.display_name ?? '').toLowerCase();
      const score = !q ? 1 : u.startsWith(q) ? 3 : n.split(/\s+/).some((w) => w.startsWith(q)) ? 2 : u.includes(q) ? 1 : 0;
      return { p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.p.username.localeCompare(b.p.username))
    .slice(0, 5)
    .map((x) => x.p);
}

// Usernames written in the text (lowercase, unique).
export function handlesIn(text = '') {
  const out = new Set();
  for (const m of String(text).matchAll(HANDLE)) out.add(m[2].toLowerCase().replace(/\.+$/, ''));
  return [...out];
}

// Ids of the people (from the list) tagged in the text.
export function mentionIds(text, people) {
  const handles = handlesIn(text);
  if (!handles.length) return [];
  const byName = new Map(people.filter((p) => p.username).map((p) => [p.username.toLowerCase(), p.id ?? p.user_id]));
  return [...new Set(handles.map((h) => byName.get(h)).filter(Boolean))];
}

// Split text into plain bits and @handle bits for drawing.
export function splitMentions(text = '') {
  const parts = [];
  let last = 0;
  for (const m of String(text).matchAll(HANDLE)) {
    const handle = m[2].replace(/\.+$/, '');
    const at = m.index + m[1].length;
    if (at > last) parts.push({ text: text.slice(last, at) });
    parts.push({ text: `@${handle}`, handle: handle.toLowerCase() });
    last = at + handle.length + 1;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
