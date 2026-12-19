// Run after `npx expo export -p web` (from ~/pulse):
//   node ~/pulse-supabase/scripts/web-finish.js
// 1. Copies the files in public/ (notification worker, icons, web app manifest) into dist/.
// 2. Adds the web-app tags to dist/index.html, so Pulse can be added to an iPhone or Android
//    home screen as its own app (full screen, with its icon) and can get notifications there.
const fs = require('fs');
const path = require('path');

const root = process.cwd();
const pub = path.join(root, 'public');
const dist = path.join(root, 'dist');
const html = path.join(dist, 'index.html');

if (!fs.existsSync(html)) {
  console.error('✗ dist/index.html not found. Run this from ~/pulse after: npx expo export -p web');
  process.exit(1);
}
if (!fs.existsSync(pub)) {
  console.error('✗ ~/pulse/public not found. Copy it in: cp -r ~/pulse-supabase/public ~/pulse/');
  process.exit(1);
}

let copied = 0;
for (const f of fs.readdirSync(pub)) {
  const from = path.join(pub, f);
  if (fs.statSync(from).isFile()) {
    fs.copyFileSync(from, path.join(dist, f));
    copied++;
  }
}

let page = fs.readFileSync(html, 'utf8');
const tags = [
  '<link rel="manifest" href="/manifest.webmanifest">',
  '<meta name="theme-color" content="#0B0820">',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
  '<meta name="apple-mobile-web-app-title" content="Pulse">',
];
const missing = tags.filter((t) => !page.includes(t));
if (missing.length) page = page.replace('</head>', `  ${missing.join('\n  ')}\n</head>`);

// Let the app draw under the iPhone notch/home bar (it already keeps content in the safe area).
page = page.replace(/<meta name="viewport" content="([^"]*)"/, (m, c) =>
  c.includes('viewport-fit') ? m : `<meta name="viewport" content="${c}, viewport-fit=cover"`
);

fs.writeFileSync(html, page);
console.log(`✓ web app ready: ${copied} files copied, ${missing.length} tags added to index.html`);
