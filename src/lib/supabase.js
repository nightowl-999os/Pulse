import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// Supabase dashboard → Project Settings → API (Data API / API Keys).
const SUPABASE_URL = 'https://xmxbtmrptekkbuflahgn.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhteGJ0bXJwdGVra2J1ZmxhaGduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIwODkyNzgsImV4cCI6MjEwNzY2NTI3OH0._DQqMebe7sn770_V_nr_adOsN2whltiUP3_C2jUGn_U';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Only refresh the login token while the app is open.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
