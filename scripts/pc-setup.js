// Sets up a fresh Pulse project folder on a new computer (Windows, Mac or Linux).
// Run it from inside your pulse folder:   node scripts/pc-setup.js
// It writes app.json, eas.json, src/config.js and src/lib/supabase.js, asking you for your keys.
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const root = process.cwd();
const here = (...p) => path.join(root, ...p);
if (!fs.existsSync(here('package.json')) || !fs.existsSync(here('src'))) {
  console.error('\nRun this from inside your pulse folder (the one with package.json and src).\n');
  process.exit(1);
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const lines = [];
let waiting = null;
rl.on('line', (l) => (waiting ? (waiting(l.trim()), (waiting = null)) : lines.push(l.trim())));
const ask = (q) => {
  process.stdout.write(q);
  return lines.length ? Promise.resolve(lines.shift()) : new Promise((res) => (waiting = res));
};

const ICONS = [
  ['Midnight', '#1A1440'], ['Sunset', '#FF6A55'], ['Ocean', '#0A7FE0'], ['Aurora', '#20C7B0'],
  ['Gold', '#D19A3C'], ['Blossom', '#F06FA2'], ['Neon', '#0B0B14'], ['Onyx', '#1C1C20'],
].map(([name, backgroundColor]) => ({
  name,
  ios: `./assets/app-icons/${name.toLowerCase()}/icon.png`,
  android: { foregroundImage: `./assets/app-icons/${name.toLowerCase()}/foreground.png`, backgroundColor },
}));

(async () => {
  console.log('\nPulse setup. Press Enter to skip anything optional.\n');
  console.log('Supabase dashboard -> your Pulse project -> Project Settings -> API (or Data API / API Keys).');
  let url = await ask('1) Project URL (https://xxxx.supabase.co): ');
  while (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)) url = await ask('   That should look like https://abcd1234.supabase.co  Try again: ');
  url = url.replace(/\/$/, '');
  let key = await ask('2) anon / publishable key (long text, starts with eyJ or sb_publishable_): ');
  while (key.length < 20 || /service_role|sb_secret_/i.test(key)) {
    key = await ask(/sb_secret_|service_role/i.test(key)
      ? '   That is the SECRET key. Never put it in the app. Paste the anon / publishable one: '
      : '   That looks too short. Paste the whole key: ');
  }
  const rc = await ask('3) (optional) RevenueCat Google Play key (goog_...): ');
  const vapid = await ask('4) (optional) Web push PUBLIC key: ');
  rl.close();

  // ---- src/lib/supabase.js
  const sbFile = here('src', 'lib', 'supabase.js');
  let sb = fs.readFileSync(sbFile, 'utf8');
  sb = sb.replace(/const SUPABASE_URL = '[^']*';/, `const SUPABASE_URL = '${url}';`)
         .replace(/const SUPABASE_KEY = '[^']*';/, `const SUPABASE_KEY = '${key}';`);
  fs.writeFileSync(sbFile, sb);

  // ---- src/config.js
  const cfgFile = here('src', 'config.js');
  let cfg = fs.readFileSync(cfgFile, 'utf8');
  cfg = cfg.replace(/export const SITE_URL = '[^']*';/, "export const SITE_URL = 'https://pulseag.netlify.app';");
  if (rc) cfg = cfg.replace(/export const REVENUECAT_ANDROID_KEY = '[^']*';/, `export const REVENUECAT_ANDROID_KEY = '${rc}';`);
  if (vapid) cfg = cfg.replace(/export const WEB_PUSH_PUBLIC_KEY = '[^']*';/, `export const WEB_PUSH_PUBLIC_KEY = '${vapid}';`);
  fs.writeFileSync(cfgFile, cfg);

  // ---- app.json (keeps the slug/owner/projectId that are already there)
  const appFile = here('app.json');
  const old = fs.existsSync(appFile) ? JSON.parse(fs.readFileSync(appFile, 'utf8')).expo || {} : {};
  const mic = 'Pulse uses your microphone for voice notes and calls.';
  const cam = 'Pulse uses your camera for snaps, moments and video calls.';
  const expo = {
    name: 'Pulse',
    slug: old.slug || 'pulse',
    ...(old.owner ? { owner: old.owner } : {}),
    version: '1.6.0',
    orientation: 'portrait',
    icon: './assets/pulse-icon.png',
    userInterfaceStyle: 'dark',
    backgroundColor: '#0B0820',
    splash: { image: './assets/pulse-splash.png', resizeMode: 'contain', backgroundColor: '#0B0820' },
    ios: {
      supportsTablet: false,
      bundleIdentifier: 'com.rvxgiii.pulse',
      infoPlist: { NSMicrophoneUsageDescription: mic, NSCameraUsageDescription: cam },
    },
    android: {
      package: 'com.rvxgiii.pulse',
      versionCode: 16,
      adaptiveIcon: {
        foregroundImage: './assets/pulse-adaptive-foreground.png',
        backgroundImage: './assets/pulse-adaptive-background.png',
        backgroundColor: '#0B0820',
      },
      softwareKeyboardLayoutMode: 'resize',
      ...(fs.existsSync(here('google-services.json')) ? { googleServicesFile: './google-services.json' } : {}),
    },
    web: { favicon: './assets/pulse-icon.png', name: 'Pulse', shortName: 'Pulse', themeColor: '#0B0820', backgroundColor: '#0B0820' },
    plugins: [
      ['expo-image-picker', {
        photosPermission: 'Pulse uses your photos so you can send pictures and videos.',
        cameraPermission: cam,
        microphonePermission: mic,
      }],
      ['expo-notifications', {
        icon: './assets/pulse-notification-icon.png',
        color: '#7B5CFF',
        sounds: ['./assets/sounds/pulse_ringtone.wav'],
      }],
      ['expo-audio', { microphonePermission: mic }],
      'expo-video',
      '@livekit/react-native-expo-plugin',
      ['@config-plugins/react-native-webrtc', { cameraPermission: cam, microphonePermission: mic }],
      ['expo-alternate-app-icons', ICONS],
    ],
    extra: { ...(old.extra || {}) },
  };
  fs.writeFileSync(appFile, JSON.stringify({ expo }, null, 2) + '\n');

  // ---- eas.json
  const eas = {
    cli: { version: '>= 16.0.0', appVersionSource: 'remote' },
    build: {
      development: { developmentClient: true, distribution: 'internal' },
      preview: { distribution: 'internal', android: { buildType: 'apk' } },
      production: { autoIncrement: true },
    },
    submit: { production: {} },
  };
  if (!fs.existsSync(here('eas.json'))) fs.writeFileSync(here('eas.json'), JSON.stringify(eas, null, 2) + '\n');

  console.log('\nDone: app.json, eas.json, src/config.js and src/lib/supabase.js are set up.');
  if (!fs.existsSync(here('google-services.json'))) {
    console.log('\n!! google-services.json is missing. Without it, phone notifications will not work.');
    console.log('   Firebase console -> your project -> Project settings -> Your apps -> com.rvxgiii.pulse ->');
    console.log('   download google-services.json, put it in this pulse folder, then run this script again.\n');
  } else {
    console.log('google-services.json found. Notifications are set up.\n');
  }
})();
