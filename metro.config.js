// Metro (the code packer) settings for Pulse.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Supabase's packages point Metro at Node-only code (like "ws") through "package exports",
// which breaks on phones. So for Supabase only, resolve files the classic way.
// Everything else (Expo's own packages need it) keeps package exports on.
const SUPABASE = /[\\/]node_modules[\\/]@supabase[\\/]/;
const upstream = config.resolver.resolveRequest; // keep anything Expo set up
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const fromSupabase = moduleName.startsWith('@supabase/') || SUPABASE.test(context.originModulePath || '');
  const ctx = fromSupabase ? { ...context, unstable_enablePackageExports: false } : context;
  return upstream ? upstream(ctx, moduleName, platform) : context.resolveRequest(ctx, moduleName, platform);
};

module.exports = config;
