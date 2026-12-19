import { Style, Avatar } from '@dicebear/core';
import { supabase } from './supabase';

// Pulse avatars come in two DiceBear styles, generated on the phone:
//  • "Classic": "Avataaars" by Pablo Stanley (avataaars.com), free for personal and commercial use.
//  • "Adventurer": "Adventurer" by Lisa Wischofsky, CC BY 4.0, which requires the credit shown in the app.
const DEFINITIONS = {
  avataaars: () => require('@dicebear/styles/avataaars.json'),
  adventurer: () => require('@dicebear/styles/adventurer.json'),
};
const loaded = {};
const getStyle = (key) => (loaded[key] ??= new Style(DEFINITIONS[key]()));

export const AVATAR_STYLES = [
  { key: 'avataaars', label: 'Classic', credit: 'Classic avatars: “Avataaars” by Pablo Stanley, via DiceBear.' },
  { key: 'adventurer', label: 'Adventurer', credit: 'Adventurer avatars: “Adventurer” by Lisa Wischofsky, licensed under CC BY 4.0, via DiceBear.' },
];
export const styleOf = (a) => (a?.style === 'adventurer' ? 'adventurer' : 'avataaars');

// ---------- what you can pick ----------
export const SKIN = ['ffdbb4', 'edb98a', 'd08b5b', 'ae5d29', '8d5524', '614335', '4a2a17'];
export const HAIR_COLORS = ['2c1b18', '4a312c', '724133', 'a55728', 'b58143', 'd6b370', 'ecdcbf', 'e8e1e1', 'c93305', 'f59797', '6a4cff', '36d1ff'];
export const CLOTHES_COLORS = ['b04cff', 'ff4f9a', '36d1ff', '4bf0b0', 'ffb547', '262e33', 'ffffff', '3c4f5c', '65c9ff', 'ff5c5c', '25557c', 'a7ffc4'];
export const BACKGROUNDS = ['b6e3f4', 'c0aede', 'd1d4f9', 'ffd5dc', 'ffdfbf', 'c4f1d9', 'fbe8a6', '2e2165', '16404a', 'transparent'];

export const HAIRSTYLES = [
  'none', 'fro', 'froBand', 'dreads', 'dreads01', 'dreads02', 'frizzle', 'shortCurly', 'shortFlat', 'shortRound',
  'shortWaved', 'theCaesar', 'theCaesarAndSidePart', 'sides', 'shavedSides', 'shaggy', 'shaggyMullet', 'curly', 'curvy',
  'bigHair', 'bob', 'bun', 'frida', 'longButNotTooLong', 'miaWallace', 'straight01', 'straight02', 'straightAndStrand',
  'hijab', 'turban', 'hat', 'winterHat1', 'winterHat02', 'winterHat03', 'winterHat04',
];
export const EYES = ['default', 'happy', 'wink', 'winkWacky', 'squint', 'side', 'surprised', 'hearts', 'eyeRoll', 'closed', 'cry', 'xDizzy'];
export const EYEBROWS = ['default', 'defaultNatural', 'flatNatural', 'raisedExcited', 'raisedExcitedNatural', 'upDown', 'upDownNatural', 'angry', 'angryNatural', 'sadConcerned', 'sadConcernedNatural', 'frownNatural', 'unibrowNatural'];
export const MOUTHS = ['smile', 'twinkle', 'default', 'tongue', 'serious', 'eating', 'concerned', 'disbelief', 'grimace', 'sad', 'screamOpen'];
export const FACIAL_HAIR = ['none', 'beardLight', 'beardMedium', 'beardMajestic', 'moustacheFancy', 'moustacheMagnum'];
export const ACCESSORIES = ['none', 'prescription01', 'prescription02', 'round', 'kurt', 'wayfarers', 'sunglasses', 'eyepatch'];
export const CLOTHES = ['hoodie', 'shirtCrewNeck', 'shirtVNeck', 'shirtScoopNeck', 'graphicShirt', 'collarAndSweater', 'blazerAndShirt', 'blazerAndSweater', 'overall'];
export const GRAPHICS = ['bear', 'pizza', 'diamond', 'hola', 'deer', 'bat', 'cumbia', 'skull', 'skullOutline', 'resist'];

const HATS = new Set(['hijab', 'turban', 'hat', 'winterHat1', 'winterHat02', 'winterHat03', 'winterHat04']);
export const isHeadwear = (top) => HATS.has(top);

export const DEFAULT_AVATAR = {
  v: 1, style: 'avataaars', top: 'shortFlat', hair: '2c1b18', hat: 'b04cff', skin: 'd08b5b',
  eyes: 'default', eyebrows: 'defaultNatural', mouth: 'smile',
  facialHair: 'none', facialHairColor: '2c1b18',
  accessories: 'none', clothes: 'hoodie', clothesColor: 'b04cff', graphic: 'bear', bg: 'c0aede',
};

const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const range = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}${String(i + 1).padStart(2, '0')}`);

// ---------- Adventurer choices ----------
export const ADV_HAIR = ['none', ...range('short', 19), ...range('long', 26)];
export const ADV_EYES = range('variant', 26);
export const ADV_BROWS = range('variant', 15);
export const ADV_MOUTHS = range('variant', 30);
export const ADV_GLASSES = ['none', ...range('variant', 5)];
export const ADV_EARRINGS = ['none', ...range('variant', 6)];
export const ADV_DETAILS = ['none', 'blush', 'freckles', 'birthmark', 'mustache'];
export const ADV_SKIN = ['f2d3b1', 'ecad80', 'd08b5b', 'b16a3c', '9e5622', '763900', '4a2a17'];

export const DEFAULT_ADVENTURER = {
  v: 1, style: 'adventurer', hairStyle: 'short01', hairColor: '2c1b18', skin: 'b16a3c',
  eyes: 'variant01', eyebrows: 'variant01', mouth: 'variant23',
  glasses: 'none', earrings: 'none', details: 'none', bg: 'c0aede',
};

function randomAdventurer() {
  return {
    ...DEFAULT_ADVENTURER,
    hairStyle: pickOne(ADV_HAIR.slice(1)), hairColor: pickOne(HAIR_COLORS.slice(0, 8)), skin: pickOne(ADV_SKIN),
    eyes: pickOne(ADV_EYES), eyebrows: pickOne(ADV_BROWS), mouth: pickOne(ADV_MOUTHS),
    glasses: Math.random() < 0.2 ? pickOne(ADV_GLASSES.slice(1)) : 'none',
    earrings: Math.random() < 0.3 ? pickOne(ADV_EARRINGS.slice(1)) : 'none',
    details: Math.random() < 0.3 ? pickOne(ADV_DETAILS.slice(1)) : 'none',
    bg: pickOne(BACKGROUNDS.slice(0, 7)),
  };
}

function adventurerOptions(a, { transparent = false } = {}) {
  const r = { ...DEFAULT_ADVENTURER, ...a };
  const opt = (name, value, fallback) => ({
    [`${name}Variant`]: [value === 'none' ? fallback : value],
    [`${name}Probability`]: value === 'none' ? 0 : 100,
  });
  return {
    seed: 'pulse',
    ...opt('hair', r.hairStyle, 'short01'), hairColor: [r.hairColor], skinColor: [r.skin],
    eyesVariant: [r.eyes], eyesProbability: 100,
    eyebrowsVariant: [r.eyebrows], eyebrowsProbability: 100,
    mouthVariant: [r.mouth], mouthProbability: 100,
    ...opt('glasses', r.glasses, 'variant01'),
    ...opt('earrings', r.earrings, 'variant01'),
    ...opt('details', r.details, 'blush'),
    ...(transparent || r.bg === 'transparent' ? {} : { backgroundColor: [r.bg] }),
  };
}

// Tabs for the avatar maker, per style: which field the tiles change, the choices, an optional colour row.
export const AVATAR_TABS = {
  avataaars: [
    { key: 'skin', label: 'Skin', colorField: 'skin', colors: null },
    { key: 'hair', label: 'Hair', field: 'top', options: null, colorField: 'hair', colors: null },
    { key: 'eyes', label: 'Eyes', field: 'eyes', options: null },
    { key: 'brows', label: 'Brows', field: 'eyebrows', options: null },
    { key: 'mouth', label: 'Mouth', field: 'mouth', options: null },
    { key: 'beard', label: 'Beard', field: 'facialHair', options: null, colorField: 'facialHairColor', colors: null },
    { key: 'glasses', label: 'Glasses', field: 'accessories', options: null },
    { key: 'outfit', label: 'Outfit', field: 'clothes', options: null, colorField: 'clothesColor', colors: null },
    { key: 'bg', label: 'Background', colorField: 'bg', colors: null },
  ],
  adventurer: [
    { key: 'skin', label: 'Skin', colorField: 'skin', colors: null },
    { key: 'hair', label: 'Hair', field: 'hairStyle', options: null, colorField: 'hairColor', colors: null },
    { key: 'eyes', label: 'Eyes', field: 'eyes', options: null },
    { key: 'brows', label: 'Brows', field: 'eyebrows', options: null },
    { key: 'mouth', label: 'Mouth', field: 'mouth', options: null },
    { key: 'glasses', label: 'Glasses', field: 'glasses', options: null },
    { key: 'earrings', label: 'Earrings', field: 'earrings', options: null },
    { key: 'details', label: 'Details', field: 'details', options: null },
    { key: 'bg', label: 'Background', colorField: 'bg', colors: null },
  ],
};

export function randomAvatar(style = 'avataaars') {
  if (style === 'adventurer') return randomAdventurer();
  const hair = pickOne(HAIR_COLORS.slice(0, 8));
  return {
    ...DEFAULT_AVATAR,
    top: pickOne(HAIRSTYLES.filter((h) => h !== 'none')),
    hair, facialHairColor: hair,
    hat: pickOne(CLOTHES_COLORS),
    skin: pickOne(SKIN),
    eyes: pickOne(['default', 'happy', 'wink', 'squint', 'side']),
    eyebrows: pickOne(['default', 'defaultNatural', 'raisedExcitedNatural', 'flatNatural']),
    mouth: pickOne(['smile', 'twinkle', 'default', 'tongue']),
    facialHair: Math.random() < 0.3 ? pickOne(FACIAL_HAIR.slice(1)) : 'none',
    accessories: Math.random() < 0.25 ? pickOne(['prescription01', 'prescription02', 'round', 'wayfarers', 'sunglasses']) : 'none',
    clothes: pickOne(CLOTHES), clothesColor: pickOne(CLOTHES_COLORS), graphic: pickOne(GRAPHICS),
    bg: pickOne(BACKGROUNDS.slice(0, 7)),
  };
}

// ---------- recipe → DiceBear options ----------
function toOptions(a, { transparent = false } = {}) {
  const r = { ...DEFAULT_AVATAR, ...a };
  return {
    seed: 'pulse',
    topVariant: [r.top === 'none' ? 'shortFlat' : r.top], topProbability: r.top === 'none' ? 0 : 100,
    hairColor: [r.hair], hatColor: [r.hat], skinColor: [r.skin],
    eyesVariant: [r.eyes], eyesProbability: 100,
    eyebrowsVariant: [r.eyebrows], eyebrowsProbability: 100,
    mouthVariant: [r.mouth], mouthProbability: 100,
    noseVariant: ['default'], noseProbability: 100,
    facialHairVariant: [r.facialHair === 'none' ? 'beardLight' : r.facialHair], facialHairProbability: r.facialHair === 'none' ? 0 : 100,
    facialHairColor: [r.facialHairColor],
    accessoriesVariant: [r.accessories === 'none' ? 'round' : r.accessories], accessoriesProbability: r.accessories === 'none' ? 0 : 100,
    accessoriesColor: ['262e33'],
    clothesVariant: [r.clothes], clothesProbability: 100, clothesColor: [r.clothesColor],
    clothesGraphicVariant: [r.graphic], clothesGraphicProbability: r.clothes === 'graphicShirt' ? 100 : 0,
    ...(transparent || r.bg === 'transparent' ? {} : { backgroundColor: [r.bg] }),
  };
}

// The avatar as an SVG string.
export function avatarSvg(a, opts) {
  const key = styleOf(a);
  const options = key === 'adventurer' ? adventurerOptions(a, opts) : toOptions(a, opts);
  return new Avatar(getStyle(key), options).toString();
}

// ---------- expressions, for avatar stickers ----------
export const EXPRESSIONS = [
  { key: 'hi', label: 'HI!', eyes: 'happy', eyebrows: 'raisedExcitedNatural', mouth: 'smile' },
  { key: 'lol', label: 'LOL', eyes: 'squint', eyebrows: 'raisedExcited', mouth: 'smile' },
  { key: 'love', label: 'LOVE YOU', eyes: 'hearts', eyebrows: 'raisedExcitedNatural', mouth: 'smile' },
  { key: 'wink', label: 'HEY YOU', eyes: 'wink', eyebrows: 'defaultNatural', mouth: 'twinkle' },
  { key: 'cheeky', label: 'HEHE', eyes: 'winkWacky', eyebrows: 'upDown', mouth: 'tongue' },
  { key: 'omg', label: 'OMG!', eyes: 'surprised', eyebrows: 'raisedExcited', mouth: 'screamOpen' },
  { key: 'sad', label: 'NOOO', eyes: 'cry', eyebrows: 'sadConcerned', mouth: 'sad' },
  { key: 'eyeroll', label: 'REALLY?', eyes: 'eyeRoll', eyebrows: 'upDownNatural', mouth: 'serious' },
  { key: 'angry', label: 'GRR', eyes: 'squint', eyebrows: 'angry', mouth: 'grimace' },
  { key: 'dizzy', label: 'WHAT?!', eyes: 'xDizzy', eyebrows: 'flatNatural', mouth: 'disbelief' },
  { key: 'sleepy', label: 'GOODNIGHT', eyes: 'closed', eyebrows: 'flatNatural', mouth: 'serious' },
  { key: 'yum', label: 'YUM', eyes: 'happy', eyebrows: 'defaultNatural', mouth: 'eating' },
  { key: 'hmm', label: 'HMM…', eyes: 'side', eyebrows: 'sadConcernedNatural', mouth: 'concerned' },
  { key: 'cool', label: 'COOL', eyes: 'default', eyebrows: 'defaultNatural', mouth: 'twinkle', accessories: 'sunglasses' },
];

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Your avatar pulling a face, with a caption, on a transparent sticker.
export function stickerSvg(a, expr) {
  // Classic avatars pull a different face per sticker. Adventurer's faces are numbered designs,
  // so its stickers keep the face you picked (with a blush for the love one).
  const faced = styleOf(a) === 'adventurer'
    ? { ...a, ...(expr.key === 'love' ? { details: 'blush' } : {}), ...(expr.key === 'cool' && a.glasses === 'none' ? { glasses: 'variant01' } : {}) }
    : { ...a, eyes: expr.eyes, eyebrows: expr.eyebrows, mouth: expr.mouth, ...(expr.accessories ? { accessories: expr.accessories } : {}) };
  const face = avatarSvg(faced, { transparent: true })
    // nest it inside the sticker, replacing any size the avatar already carries
    .replace(/^<svg[^>]*>/, (tag) => tag.replace(/\s(width|height|x|y)="[^"]*"/g, '').replace(/^<svg/, '<svg x="12" y="0" width="256" height="256"'));
  const size = expr.label.length > 8 ? 30 : 38;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 300" width="280" height="300">' +
    face +
    `<text x="140" y="282" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="${size}" ` +
    'fill="#ffffff" stroke="#22172e" stroke-width="9" stroke-linejoin="round" paint-order="stroke">' + esc(expr.label) + '</text>' +
    '</svg>'
  );
}

// ---------- saving ----------
const hashOf = (s) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

// Save the recipe and upload the picture, so it shows everywhere a profile photo does.
export async function saveAvatar(uid, a) {
  const path = `${uid}/avatar-${Date.now()}.svg`;
  const { error } = await supabase.storage.from('avatars').upload(path, avatarSvg(a), { contentType: 'image/svg+xml', upsert: true });
  if (error) throw error;
  const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  const { error: e2 } = await supabase.from('profiles').update({ avatar_url: url, avatar_config: a }).eq('id', uid);
  if (e2) throw e2;
  return url;
}

// Upload an avatar sticker once (same avatar + same face reuse the same file) and return its message body.
const uploaded = new Map();
export async function avatarStickerBody(uid, a, expr) {
  const svg = stickerSvg(a, expr);
  const path = `${uid}/me-${expr.key}-${hashOf(svg)}.svg`;
  if (!uploaded.has(path)) {
    const { error } = await supabase.storage.from('stickers').upload(path, svg, { contentType: 'image/svg+xml', upsert: true });
    if (error) throw error;
    uploaded.set(path, true);
  }
  return `mine:${path}`;
}

// Fill the tab lists now that every list above is defined.
const LISTS = {
  avataaars: { skin: SKIN, hair: HAIR_COLORS, top: HAIRSTYLES, eyes: EYES, eyebrows: EYEBROWS, mouth: MOUTHS,
    facialHair: FACIAL_HAIR, facialHairColor: HAIR_COLORS, accessories: ACCESSORIES, clothes: CLOTHES, clothesColor: CLOTHES_COLORS, bg: BACKGROUNDS },
  adventurer: { skin: ADV_SKIN, hairStyle: ADV_HAIR, hairColor: HAIR_COLORS, eyes: ADV_EYES, eyebrows: ADV_BROWS, mouth: ADV_MOUTHS,
    glasses: ADV_GLASSES, earrings: ADV_EARRINGS, details: ADV_DETAILS, bg: BACKGROUNDS },
};
for (const [key, tabs] of Object.entries(AVATAR_TABS)) {
  for (const t of tabs) {
    if (t.field) t.options = LISTS[key][t.field];
    if (t.colorField) t.colors = LISTS[key][t.colorField];
  }
}
