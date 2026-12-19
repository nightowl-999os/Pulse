// Registers Pulse's alternate home-screen icons in app.json.
// Run from inside your project folder:  node ~/pulse-supabase/scripts/add-app-icons.js
const fs = require('fs');
const path = require('path');

const file = path.join(process.cwd(), 'app.json');
if (!fs.existsSync(file)) {
  console.error('No app.json here. Run this from inside ~/pulse (cd ~/pulse first).');
  process.exit(1);
}
const app = JSON.parse(fs.readFileSync(file, 'utf8'));
const e = app.expo;

const ICONS = [
  ['Midnight', '#1A1440'], ['Sunset', '#FF6A55'], ['Ocean', '#0A7FE0'], ['Aurora', '#20C7B0'],
  ['Gold', '#D19A3C'], ['Blossom', '#F06FA2'], ['Neon', '#0B0B14'], ['Onyx', '#1C1C20'],
].map(([name, backgroundColor]) => ({
  name,
  ios: `./assets/app-icons/${name.toLowerCase()}/icon.png`,
  android: { foregroundImage: `./assets/app-icons/${name.toLowerCase()}/foreground.png`, backgroundColor },
}));

for (const icon of ICONS) {
  for (const p of [icon.ios, icon.android.foregroundImage]) {
    if (!fs.existsSync(path.join(process.cwd(), p))) {
      console.error(`Missing ${p}. Copy the assets folder in first (cp -r ~/pulse-supabase/assets/. ~/pulse/assets/).`);
      process.exit(1);
    }
  }
}

const nameOf = (p) => (Array.isArray(p) ? p[0] : p);
e.plugins = (e.plugins || []).filter((p) => nameOf(p) !== 'expo-alternate-app-icons');
e.plugins.push(['expo-alternate-app-icons', ICONS]);
fs.writeFileSync(file, JSON.stringify(app, null, 2) + '\n');
console.log(`app icons registered (${ICONS.length} extra icons)`);
