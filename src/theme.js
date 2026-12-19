// Pulse "glass" theme: colorful glowing backdrop, frosted panels, gradient accents.
export const colors = {
  base: '#0B0820',
  text: '#FFFFFF',
  textDim: 'rgba(255,255,255,0.66)',
  textFaint: 'rgba(255,255,255,0.42)',
  glass: 'rgba(255,255,255,0.08)',
  glassStrong: 'rgba(255,255,255,0.14)',
  glassPressed: 'rgba(255,255,255,0.2)',
  glassBorder: 'rgba(255,255,255,0.16)',
  input: 'rgba(5,3,20,0.32)',
  sheet: '#1D1540',
  gap: '#120C2C',
  accent: '#C3A6FF',
  violet: '#8E6BFF',
  pink: '#FF4F9A',
  cyan: '#36D1FF',
  snap: '#FFC24B',
  online: '#4BF0B0',
  read: '#8FFBFF',
  danger: '#FF5C7A',
  scrim: 'rgba(6,4,18,0.72)',

  // older names, kept so every file resolves
  bg: '#0B0820',
  surface: 'rgba(255,255,255,0.08)',
  surfaceAlt: 'rgba(255,255,255,0.14)',
  border: 'rgba(255,255,255,0.16)',
  onAccent: '#FFFFFF',
};

export const gradients = {
  primary: ['#7B5CFF', '#C64BFF', '#FF4F9A'],
  mine: ['#6C5CFF', '#B04CFF', '#FF4F9A'],
  snap: ['#FFC24B', '#FF7A59'],
  cool: ['#36D1FF', '#7B5CFF'],
  danger: ['#FF5C7A', '#FF8A5C'],
  mint: ['#4BF0B0', '#36A9FF'],
  sheet: ['#2B1E5C', '#150E33'],
  highlight: ['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)'],
};

export const avatarGradients = [
  ['#FF8A5C', '#FF4F9A'],
  ['#36D1FF', '#7B5CFF'],
  ['#4BF0B0', '#36A9FF'],
  ['#FFC24B', '#FF7A59'],
  ['#B44CFF', '#FF4F9A'],
  ['#7B5CFF', '#36D1FF'],
];

export const font = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
};

export const REACTIONS = ['❤️', '😂', '😮', '😢', '🔥', '👍'];

// ---------- Mood rings ----------
export const MOODS = {
  chill: { emoji: '😌', label: 'Chill', colors: ['#36D1FF', '#4BF0B0'] },
  happy: { emoji: '😊', label: 'Happy', colors: ['#FFC24B', '#FF8A5C'] },
  hyped: { emoji: '🔥', label: 'Hyped', colors: ['#FF7A59', '#FF4F9A'] },
  love: { emoji: '🥰', label: 'In love', colors: ['#FF4F9A', '#FF9AC1'] },
  focus: { emoji: '🎧', label: 'Focused', colors: ['#7B5CFF', '#36D1FF'] },
  busy: { emoji: '⏳', label: 'Busy', colors: ['#9A95B3', '#5B5675'] },
  low: { emoji: '🌧️', label: 'Low', colors: ['#5B7CFF', '#3A4A9F'] },
};

const future = (v) => !!v && new Date(v).getTime() > Date.now();

// The mood only counts while it hasn't expired (moods last 24 hours).
export const activeMood = (mood, until) => (mood && future(until) ? MOODS[mood] ?? null : null);
export const isFree = (until) => future(until);

// ---------- Moments ----------
export const MOMENT_BGS = {
  violet: ['#6C5CFF', '#B04CFF', '#FF4F9A'],
  sunset: ['#FFC24B', '#FF7A59', '#FF4F9A'],
  ocean: ['#36D1FF', '#5B7CFF', '#7B5CFF'],
  mint: ['#4BF0B0', '#36A9FF'],
  night: ['#2B1E5C', '#0B0820'],
};
export const MOMENT_RING = ['#4BF0B0', '#36D1FF', '#7B5CFF'];

// ======================================================================
// APP THEMES. Each theme recolours the backdrop, accents, buttons and your
// chat bubbles. applyAppTheme() updates the shared colour objects in place;
// the app then redraws (see ThemeContext).
// ======================================================================
export const backdrop = {
  top: '#170D3D',
  mid: '#0D0A26',
  blobs: ['#7B5CFF', '#FF4F9A', '#36D1FF', '#FFB547'],
  stars: false,
};

const t = (key, name, emoji, o) => ({ key, name, emoji, ...o });
export const APP_THEMES = [
  t('pulse', 'Pulse', '💜', {
    base: '#0B0820', top: '#170D3D', mid: '#0D0A26', sheet: '#1D1540', gap: '#120C2C',
    accent: '#C3A6FF', violet: '#8E6BFF', pink: '#FF4F9A', cyan: '#36D1FF',
    primary: ['#7B5CFF', '#C64BFF', '#FF4F9A'], mine: ['#6C5CFF', '#B04CFF', '#FF4F9A'],
    blobs: ['#7B5CFF', '#FF4F9A', '#36D1FF', '#FFB547'],
  }),
  t('ocean', 'Deep Ocean', '🌊', {
    base: '#03111D', top: '#06304A', mid: '#051C2E', sheet: '#0B2840', gap: '#061827',
    accent: '#8FE6FF', violet: '#3A7BFF', pink: '#00C6FF', cyan: '#2BE0D0',
    primary: ['#00C6FF', '#0083E0', '#3A4BFF'], mine: ['#00B4DB', '#0072D6', '#3A4BFF'],
    blobs: ['#0072FF', '#00C6FF', '#2BD9C4', '#4A3AFF'],
  }),
  t('sunset', 'Lagos Sunset', '🌇', {
    base: '#160811', top: '#40112A', mid: '#240B1A', sheet: '#2E1022', gap: '#1C0A15',
    accent: '#FFB894', violet: '#C13DFF', pink: '#FF4F7A', cyan: '#FFC24B',
    primary: ['#FFB347', '#FF5E62', '#C13DFF'], mine: ['#FF9A3D', '#FF4F7A', '#C2349B'],
    blobs: ['#FF7A3D', '#FF4F7A', '#C13DFF', '#FFC24B'],
  }),
  t('aurora', 'Aurora', '🌌', {
    base: '#03120F', top: '#0A3128', mid: '#061C18', sheet: '#0D2A24', gap: '#061815',
    accent: '#A6FFE6', violet: '#7B5CFF', pink: '#2BF5B0', cyan: '#1FC8D6',
    primary: ['#2BF5B0', '#1FB8D6', '#7B5CFF'], mine: ['#22D3A0', '#14A0C9', '#6C5CFF'],
    blobs: ['#2BF5B0', '#7B5CFF', '#1FC8D6', '#B6FF5C'],
  }),
  t('gold', 'Royal Gold', '👑', {
    base: '#0C0A05', top: '#2C2209', mid: '#171206', sheet: '#241C0C', gap: '#130F06',
    accent: '#FFE3A0', violet: '#C99A3E', pink: '#E8B04A', cyan: '#FFD873',
    primary: ['#FFE08A', '#E3A93F', '#A8701E'], mine: ['#F5D06F', '#D9A441', '#9C6A1F'],
    blobs: ['#E8B04A', '#FFD873', '#8A5A1E', '#FFF1C2'],
  }),
  t('blossom', 'Cherry Blossom', '🌸', {
    base: '#170A12', top: '#3D1830', mid: '#241020', sheet: '#2E1428', gap: '#1C0C17',
    accent: '#FFD1E4', violet: '#C97BFF', pink: '#FF6FA8', cyan: '#FFB3D1',
    primary: ['#FFB3D1', '#FF6FA8', '#D63C76'], mine: ['#FF9AC4', '#FF5C9E', '#C2366E'],
    blobs: ['#FF6FA8', '#FFB3D1', '#C97BFF', '#FFE3EE'],
  }),
  t('neon', 'Cyber Neon', '⚡', {
    base: '#050508', top: '#10102A', mid: '#08080F', sheet: '#12121F', gap: '#09090F',
    accent: '#7DFFB8', violet: '#7B2BFF', pink: '#FF2BD6', cyan: '#00E5FF',
    primary: ['#39FF88', '#00E5FF', '#FF2BD6'], mine: ['#00E5FF', '#7B2BFF', '#FF2BD6'],
    blobs: ['#FF2BD6', '#00E5FF', '#39FF88', '#7B2BFF'],
  }),
  t('lavender', 'Lavender Dream', '🪻', {
    base: '#110D20', top: '#2E2456', mid: '#1A1535', sheet: '#241D44', gap: '#140F27',
    accent: '#E6DCFF', violet: '#9E8CFF', pink: '#E59CFF', cyan: '#B6C8FF',
    primary: ['#D9C9FF', '#A08CFF', '#7A6BFF'], mine: ['#B8A6FF', '#8F7DFF', '#6E5CF0'],
    blobs: ['#9E8CFF', '#E59CFF', '#B6C8FF', '#FFD6F5'],
  }),
  t('ember', 'Ember', '🔥', {
    base: '#130504', top: '#3E0F09', mid: '#220806', sheet: '#2C0D0A', gap: '#180605',
    accent: '#FFC39A', violet: '#D7263D', pink: '#FF5E3A', cyan: '#FFB347',
    primary: ['#FFB347', '#FF5E3A', '#D7263D'], mine: ['#FF9A3D', '#F0442E', '#B81D33'],
    blobs: ['#FF5E3A', '#D7263D', '#FFB347', '#7A1020'],
  }),
  t('glacier', 'Glacier', '🧊', {
    base: '#081019', top: '#1C3248', mid: '#0F1B29', sheet: '#16263A', gap: '#0B1520',
    accent: '#D6F3FF', violet: '#5A8CFF', pink: '#8FD8FF', cyan: '#C8F4FF',
    primary: ['#E0F7FF', '#8FD8FF', '#4A8CFF'], mine: ['#9ED9FF', '#5AA9FF', '#3D6BFF'],
    blobs: ['#8FD8FF', '#4A8CFF', '#E0F7FF', '#6F7BFF'],
  }),
  t('forest', 'Emerald Forest', '🌿', {
    base: '#05110A', top: '#12331E', mid: '#0A1C10', sheet: '#11281A', gap: '#07160D',
    accent: '#C9FFB0', violet: '#109A6E', pink: '#2BD97C', cyan: '#B6FF5C',
    primary: ['#C6FF6B', '#2BD97C', '#109A6E'], mine: ['#9EF25C', '#22C46E', '#0E8560'],
    blobs: ['#2BD97C', '#109A6E', '#B6FF5C', '#0F5C3A'],
  }),
  t('galaxy', 'Galaxy', '🪐', {
    base: '#04020D', top: '#1C0B40', mid: '#0A0620', sheet: '#170D35', gap: '#0A0619',
    accent: '#F0C4FF', violet: '#8E5CFF', pink: '#FF7AE6', cyan: '#3DA2FF',
    primary: ['#FF7AE6', '#8E5CFF', '#3DA2FF'], mine: ['#E86BFF', '#7B4CFF', '#2D8CFF'],
    blobs: ['#5B2BFF', '#FF4FD8', '#2B8CFF', '#9E7BFF'], stars: true,
  }),
  // ---- Pulse Aura exclusives ----
  t('prism', 'Aura Prism', '🔮', {
    aura: true,
    base: '#080614', top: '#1E1446', mid: '#0E0A24', sheet: '#1B1438', gap: '#0D0920',
    accent: '#D9CCFF', violet: '#9C8CFF', pink: '#FF7AD9', cyan: '#7CF5FF',
    primary: ['#7CF5FF', '#9C8CFF', '#FF7AD9'], mine: ['#5FD8FF', '#8C7BFF', '#F06BD0'],
    blobs: ['#7CF5FF', '#FF7AD9', '#9C8CFF', '#FFD36E'], stars: true,
  }),
  t('obsidian', 'Black Diamond', '💎', {
    aura: true,
    base: '#050507', top: '#16161C', mid: '#0A0A0E', sheet: '#15151B', gap: '#0A0A0D',
    accent: '#F2F2F7', violet: '#A0A0B8', pink: '#E8E8F0', cyan: '#C9D6FF',
    primary: ['#FFFFFF', '#C9C9D6', '#8C8CA3'], mine: ['#3A3A48', '#24242E', '#14141A'],
    blobs: ['#4A4A5C', '#9C9CB8', '#2A2A36', '#DADAF0'],
  }),
];

export const findAppTheme = (key) => APP_THEMES.find((x) => x.key === key) ?? APP_THEMES[0];

export function applyAppTheme(key) {
  const th = findAppTheme(key);
  Object.assign(colors, {
    base: th.base, bg: th.base, sheet: th.sheet, gap: th.gap,
    accent: th.accent, violet: th.violet, pink: th.pink, cyan: th.cyan,
  });
  gradients.primary = th.primary;
  gradients.mine = th.mine;
  gradients.cool = [th.cyan, th.violet];
  gradients.sheet = [th.sheet, th.gap];
  Object.assign(backdrop, { top: th.top, mid: th.mid, blobs: th.blobs, stars: !!th.stars });
  return th;
}

// ======================================================================
// CHAT THEMES. Set per chat from the ⋯ menu; both people see them.
// ======================================================================
const c = (key, name, emoji, o) => ({ key, name, emoji, ...o });
export const CHAT_THEMES = [
  c('default', 'Default', '✨', { follows: true }),
  c('love', 'In Love', '💕', { bg: ['#3A0A22', '#1E0614', '#12030C'], pattern: 'hearts', patternColor: '#FF6FA8', mine: ['#FF6FA8', '#FF3D7F', '#C2185B'] }),
  c('ocean', 'Ocean', '🌊', { bg: ['#05385A', '#04203A', '#021222'], pattern: 'waves', patternColor: '#4FD6FF', mine: ['#00C6FF', '#0083E0', '#1E4BD6'] }),
  c('galaxy', 'Galaxy', '🪐', { bg: ['#2A0F5A', '#120635', '#05020F'], pattern: 'stars', patternColor: '#E9D8FF', mine: ['#FF7AE6', '#8E5CFF', '#3DA2FF'] }),
  c('sunset', 'Golden Hour', '🌅', { bg: ['#5A1E12', '#3A0F22', '#190814'], pattern: 'dots', patternColor: '#FFB38A', mine: ['#FFB347', '#FF5E62', '#C2349B'] }),
  c('forest', 'Forest', '🍃', { bg: ['#0F3A20', '#082414', '#04120A'], pattern: 'leaves', patternColor: '#7CF2A0', mine: ['#9EF25C', '#22C46E', '#0E8560'] }),
  c('gold', 'Luxe', '💎', { bg: ['#2E2408', '#191305', '#0A0803'], pattern: 'sparkles', patternColor: '#FFD873', mine: ['#FFE08A', '#D9A441', '#9C6A1F'] }),
  c('neon', 'Neon Nights', '🎧', { bg: ['#140B2E', '#0A0618', '#040309'], pattern: 'grid', patternColor: '#00E5FF', mine: ['#00E5FF', '#7B2BFF', '#FF2BD6'] }),
  c('bubblegum', 'Bubblegum', '🍬', { bg: ['#4A1A4A', '#2A0F33', '#160821'], pattern: 'bubbles', patternColor: '#FFC2F0', mine: ['#FF9AE0', '#C77DFF', '#7BA8FF'] }),
  c('mocha', 'Mocha', '☕', { bg: ['#3A2418', '#22150E', '#120B07'], pattern: 'dots', patternColor: '#E6B98A', mine: ['#E6B98A', '#B9784A', '#7A4A2A'] }),
  c('matcha', 'Matcha', '🍵', { bg: ['#2C3A16', '#1A240C', '#0D1306'], pattern: 'leaves', patternColor: '#C9F29B', mine: ['#C9F29B', '#8CC152', '#5B8A2E'] }),
  c('midnight', 'Midnight', '🌙', { bg: ['#141A3A', '#0A0E24', '#04060F'], pattern: 'stars', patternColor: '#9FB4FF', mine: ['#7F9CFF', '#5B6CFF', '#3A3AD6'] }),
  // ---- Pulse Aura exclusives ----
  c('borealis', 'Northern Lights', '🌌', { aura: true, bg: ['#06323A', '#14104A', '#05040F'], pattern: 'waves', patternColor: '#7CF5FF', mine: ['#7CF5FF', '#9C8CFF', '#FF7AD9'] }),
  c('diamond', 'Diamond', '💎', { aura: true, bg: ['#1C1C26', '#0E0E14', '#050507'], pattern: 'sparkles', patternColor: '#E8E8FF', mine: ['#FFFFFF', '#BFC3D9', '#7D8199'] }),
];
export const findChatTheme = (key) => CHAT_THEMES.find((x) => x.key === key) ?? CHAT_THEMES[0];
