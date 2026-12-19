import { supabase } from './supabase';

// Built-in packs. A sticker message stores "pulse:<id>" for these,
// or "mine:<storage path>" for stickers people make themselves.
const st = (id, src) => ({ id, src });
export const STICKER_PACKS = [
  {
    key: 'pulse', name: 'Pulse',
    stickers: [
      st('omg', require('../../assets/stickers/omg.webp')),
      st('lol', require('../../assets/stickers/lol.webp')),
      st('noway', require('../../assets/stickers/noway.webp')),
      st('brb', require('../../assets/stickers/brb.webp')),
      st('onmyway', require('../../assets/stickers/onmyway.webp')),
      st('loveyou', require('../../assets/stickers/loveyou.webp')),
      st('missyou', require('../../assets/stickers/missyou.webp')),
      st('thankyou', require('../../assets/stickers/thankyou.webp')),
      st('goodmorning', require('../../assets/stickers/goodmorning.webp')),
      st('goodnight', require('../../assets/stickers/goodnight.webp')),
      st('yesss', require('../../assets/stickers/yesss.webp')),
      st('nope', require('../../assets/stickers/nope.webp')),
      st('hugs', require('../../assets/stickers/hugs.webp')),
      st('sorry', require('../../assets/stickers/sorry.webp')),
      st('congrats', require('../../assets/stickers/congrats.webp')),
      st('feelmypulse', require('../../assets/stickers/feelmypulse.webp')),
    ],
  },
  {
    key: 'naija', name: 'Naija',
    stickers: [
      st('omo', require('../../assets/stickers/omo.webp')),
      st('nowahala', require('../../assets/stickers/nowahala.webp')),
      st('abeg', require('../../assets/stickers/abeg.webp')),
      st('sharpsharp', require('../../assets/stickers/sharpsharp.webp')),
      st('chai', require('../../assets/stickers/chai.webp')),
      st('gbam', require('../../assets/stickers/gbam.webp')),
      st('oya', require('../../assets/stickers/oya.webp')),
      st('ehen', require('../../assets/stickers/ehen.webp')),
    ],
  },
];
const byId = Object.fromEntries(STICKER_PACKS.flatMap((p) => p.stickers).map((x) => [x.id, x.src]));

export const stickerUrl = (path) => supabase.storage.from('stickers').getPublicUrl(path).data.publicUrl;

// What to show for a sticker message's body.
export function stickerSource(body = '') {
  if (body.startsWith('pulse:')) return byId[body.slice(6)] ?? null;
  if (body.startsWith('mine:')) return { uri: stickerUrl(body.slice(5)) };
  return null;
}

export const isCustomSticker = (body = '') => body.startsWith('mine:');

const newName = (uid, ext) => `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;

export async function myStickers() {
  const { data, error } = await supabase.from('user_stickers').select('id, path, created_at').order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

// Make a sticker from a photo (already cropped square by the picker).
export async function makeSticker(uid, uri, mimeType = 'image/jpeg') {
  const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
  const path = newName(uid, ext);
  const body = await fetch(uri).then((r) => r.arrayBuffer());
  const { error } = await supabase.storage.from('stickers').upload(path, body, { contentType: mimeType, upsert: false });
  if (error) throw error;
  const { error: e2 } = await supabase.rpc('add_sticker', { p_path: path });
  if (e2) throw e2;
  return path;
}

// Save a sticker someone sent you into your own collection (your own copy, so it keeps working).
export async function saveSticker(uid, body) {
  if (!isCustomSticker(body)) return null;
  const from = body.slice(5);
  let path = from;
  if (!from.startsWith(`${uid}/`)) {
    path = newName(uid, from.split('.').pop() || 'jpg');
    // Download it through its public link and upload your own copy
    // (other people's sticker files can't be read directly, so nobody can list them).
    const { data: pub } = supabase.storage.from('stickers').getPublicUrl(from);
    const res = await fetch(pub.publicUrl);
    if (!res.ok) throw new Error('Couldn’t get that sticker');
    const type = res.headers.get('content-type') || 'image/png';
    const bytes = await res.arrayBuffer();
    const { error } = await supabase.storage.from('stickers').upload(path, bytes, { contentType: type, upsert: false });
    if (error) throw error;
  }
  const { error: e2 } = await supabase.rpc('add_sticker', { p_path: path });
  if (e2) throw e2;
  return path;
}

// Removes it from your collection. The picture itself stays, so stickers you already sent keep showing.
export async function removeSticker(row) {
  const { error } = await supabase.from('user_stickers').delete().eq('id', row.id);
  if (error) throw error;
}
