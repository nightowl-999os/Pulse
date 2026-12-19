// Turns chat activity into a plant that grows when you both talk and wilts when you don't.
// Each stage has its own sky, glow and particles for the garden scene.
const STAGES = [
  { rank: 5, min: 21, emoji: '🌳', name: 'Flourishing', line: 'This friendship is thriving. Legendary.',
    sky: ['#FFB547', '#FF5C9A', '#5B2A86'], glow: '#FFD873', particles: 'petals' },
  { rank: 4, min: 14, emoji: '🌸', name: 'Blooming', line: 'It’s flowering. Keep it up!',
    sky: ['#FF8FC7', '#B04CFF', '#3B1F7A'], glow: '#FF8FC7', particles: 'petals' },
  { rank: 3, min: 7, emoji: '🪴', name: 'Growing', line: 'Getting stronger every week.',
    sky: ['#4BF0B0', '#36A9FF', '#23306E'], glow: '#4BF0B0', particles: 'fireflies' },
  { rank: 2, min: 3, emoji: '🌿', name: 'Seedling', line: 'A few good days in. It’s taking root.',
    sky: ['#7FE7C4', '#4C7BFF', '#22225A'], glow: '#7FE7C4', particles: 'fireflies' },
  { rank: 1, min: 1, emoji: '🌱', name: 'Sprout', line: 'It just sprouted. Talk again tomorrow.',
    sky: ['#FFB3C7', '#8A6BFF', '#1E1A4A'], glow: '#B6FFD9', particles: 'sparkles' },
];

const SEED = { rank: 0, emoji: '🌰', name: 'Seed', line: 'Plant it: both of you send a message on the same day.',
  sky: ['#6B5B95', '#2E2459', '#120E2E'], glow: '#C9B8FF', particles: 'sparkles' };
const WILTING = { rank: -1, emoji: '🥀', name: 'Wilting', sky: ['#8C7A8F', '#4A3F5C', '#1A1528'], glow: '#C48A9A', particles: 'leaves' };
const DRIED = { rank: -2, emoji: '🍂', name: 'Dried up', sky: ['#7A6A55', '#3E3346', '#15111F'], glow: '#B08A5A', particles: 'leaves' };

export const MILESTONES = [
  { at: 1000, emoji: '🏵️', name: '1,000 messages', title: '1,000 messages together!' },
  { at: 500, emoji: '🌻', name: '500 messages', title: '500 messages together!' },
  { at: 100, emoji: '🌼', name: '100 messages', title: '100 messages together!' },
];

const todayUTC = () => {
  const d = new Date();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

export function gardenState(g) {
  const total = Number(g?.total_messages) || 0;
  const days = Number(g?.active_days_30) || 0;
  const streak = Number(g?.streak) || 0;
  const last = g?.last_active ? Date.parse(`${g.last_active}T00:00:00Z`) : null;
  const idle = last == null ? null : Math.round((todayUTC() - last) / 86400000);

  let stage;
  if (last == null) stage = SEED;
  else if (idle >= 10) stage = { ...DRIED, line: `No real chats for ${idle} days. Say hi to start regrowing it.` };
  else if (idle >= 3) stage = { ...WILTING, line: `It’s been ${idle} days. Talk today to revive it.` };
  else stage = STAGES.find((s) => days >= s.min) ?? STAGES[STAGES.length - 1];

  const next = STAGES.slice().reverse().find((s) => s.min > days);
  const prevMin = STAGES.slice().reverse().filter((s) => s.min <= days).pop()?.min ?? 0;
  const badges = MILESTONES.filter((m) => total >= m.at);
  const nextMilestone = MILESTONES.slice().reverse().find((m) => total < m.at);
  const lastMilestone = badges[0] ?? null;

  return { ...stage, streak, days, total, idle, next, prevMin, badges, nextMilestone, lastMilestone };
}
