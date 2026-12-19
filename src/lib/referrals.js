// Invite rewards: every 3 friends who join Pulse with your link = 1 free week of Pulse Aura (up to 8).
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

const listeners = new Set();
let latest = null;

export async function loadReferrals() {
  const { data, error } = await supabase.rpc('my_referrals');
  if (error) return latest; // e.g. 023 not run yet: just hide the progress
  latest = Array.isArray(data) ? data[0] ?? null : data ?? null;
  listeners.forEach((fn) => fn(latest));
  return latest;
}

// Ask the server to give any free weeks you've earned. Returns the number of weeks added.
export async function claimReferralWeeks() {
  const { data, error } = await supabase.functions.invoke('aura', { body: { claim: 'referral' } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  await loadReferrals();
  return data?.weeks ?? 0;
}

export const hasUnclaimed = (r) => !!r && r.earned > r.granted;

// { joined, per_reward, max_rewards, earned, granted } or null.
export function useReferrals() {
  const [r, setR] = useState(latest);
  useEffect(() => {
    listeners.add(setR);
    loadReferrals();
    return () => listeners.delete(setR);
  }, []);
  return r;
}
