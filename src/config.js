// Where your Pulse website (privacy policy, terms, account deletion page) is hosted.
// Deploy the /website folder to Netlify, then paste its address here (no trailing slash).
export const SITE_URL = 'https://pulseag.netlify.app';

export const LINKS = {
  privacy: `${SITE_URL}/privacy.html`,
  terms: `${SITE_URL}/terms.html`,
  deleteAccount: `${SITE_URL}/delete-account.html`,
};

// Pulse Aura payments (RevenueCat → Project settings → API keys → the Google Play "public" key, starts with goog_).
// Leave empty until you've set up RevenueCat; the Aura page then says "almost here".
export const REVENUECAT_ANDROID_KEY = 'goog_lSgTWmkcbnTgLhOgYnBGXtglaFG';
export const REVENUECAT_IOS_KEY = '';

// Where invite links send people (your Pulse web version) and the Play Store page.
export const WEB_URL = 'https://pulse-n-web.netlify.app';
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.rvxgiii.pulse';

// Browser notifications for the web version: the PUBLIC key from `npx web-push generate-vapid-keys`.
// (The private key goes in Supabase secrets, never here.)
export const WEB_PUSH_PUBLIC_KEY = '';
