import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { useAppTheme } from './ThemeContext';
import { findAppTheme } from '../theme';
import { isActive, initPurchases, logOutPurchases, checkStoreMembership } from '../lib/aura';
import { notify } from '../lib/dialog';
import { loadReferrals, claimReferralWeeks, hasUnclaimed } from '../lib/referrals';

const GHOST_OFF = { ghost_receipts: false, ghost_typing: false, ghost_online: false, ghost_moments: false };
const FRESH_MS = 10 * 60 * 1000;

const AuraContext = createContext({
  isAura: false,
  auraUntil: null,
  ghost: GHOST_OFF,
  ghostSettings: GHOST_OFF,
  setGhost: async () => {},
  refresh: async () => {},
  request: () => {},
  isAuraId: () => false,
  badgeOfId: () => null,
  myBadge: null,
  version: 0,
});

// Who's a Pulse Aura member: you (from your profile) and everyone else whose avatar is on screen
// (looked up in small batches and remembered for 10 minutes).
export function AuraProvider({ children }) {
  const { session, profile, refreshProfile, awaitingCode } = useAuth();
  const uid = awaitingCode ? null : session?.user?.id ?? null;
  const [tick, setTick] = useState(0);
  const [settings, setSettings] = useState(GHOST_OFF);
  const [version, setVersion] = useState(0);

  const isAura = !!uid && isActive(profile?.aura_until);

  // Re-check expiry every minute (memberships end on their own).
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60000);
    return () => clearInterval(t);
  }, []);

  // ---------- your ghost-mode switches ----------
  useEffect(() => {
    if (!uid) return setSettings(GHOST_OFF);
    supabase
      .from('aura_settings')
      .select('ghost_receipts, ghost_typing, ghost_online, ghost_moments')
      .eq('user_id', uid)
      .maybeSingle()
      .then(({ data }) => setSettings({ ...GHOST_OFF, ...(data ?? {}) }), () => {});
  }, [uid]);

  const setGhost = useCallback(
    async (patch) => {
      if (!uid) return;
      const next = { ...settings, ...patch };
      setSettings(next);
      const { error } = await supabase
        .from('aura_settings')
        .upsert({ user_id: uid, ...next, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) {
        setSettings(settings);
        throw error;
      }
    },
    [uid, settings]
  );

  // Switches only count while you're a member.
  const ghost = useMemo(
    () => (isAura ? settings : GHOST_OFF),
    [isAura, settings.ghost_receipts, settings.ghost_typing, settings.ghost_online, settings.ghost_moments]
  );

  // Aura-only app themes switch back to the normal Pulse theme when a membership ends.
  const { themeKey, setTheme } = useAppTheme();
  useEffect(() => {
    if (!uid || profile === undefined || isAura) return;
    if (findAppTheme(themeKey).aura) setTheme('pulse');
  }, [uid, profile === undefined, isAura, themeKey]);

  // ---------- Google Play ----------
  useEffect(() => {
    if (!uid) {
      logOutPurchases();
      return;
    }
    initPurchases(uid).then((ok) => {
      if (ok && profile !== undefined) {
        checkStoreMembership(isActive(profile?.aura_until)).then((changed) => changed && refreshProfile());
      }
    });
  }, [uid, profile === undefined]);

  // Invite rewards: if friends joined with your link since last time, collect your free week(s).
  useEffect(() => {
    if (!uid || profile === undefined) return;
    let alive = true;
    loadReferrals()
      .then(async (r) => {
        if (!alive || !hasUnclaimed(r)) return;
        const weeks = await claimReferralWeeks();
        if (!alive || !weeks) return;
        await refreshProfile();
        notify(
          weeks === 1 ? '🎉 1 free week of Pulse Aura!' : `🎉 ${weeks} free weeks of Pulse Aura!`,
          'Your friends joined Pulse with your invite. Enjoy your badge, effects and every Aura perk. Keep inviting for more!'
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [uid, profile === undefined]);

  // Coming back to the app: refresh your membership (it may have renewed or ended).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && uid) refreshProfile();
    });
    return () => sub.remove();
  }, [uid, refreshProfile]);

  // ---------- other people ----------
  const cache = useRef(new Map()); // id -> { until, at }
  const queued = useRef(new Set());
  const timer = useRef(null);

  const flush = useCallback(async () => {
    timer.current = null;
    const ids = [...queued.current];
    queued.current.clear();
    if (!ids.length) return;
    try {
      const { data } = await supabase.from('profiles').select('id, aura_until, aura_badge').in('id', ids);
      const now = Date.now();
      ids.forEach((id) => cache.current.set(id, { until: null, badge: null, at: now }));
      (data ?? []).forEach((r) => cache.current.set(r.id, { until: r.aura_until, badge: r.aura_badge ?? null, at: now }));
      if (ids.some((id) => isActive(cache.current.get(id)?.until))) setVersion((v) => v + 1);
    } catch {
      ids.forEach((id) => cache.current.delete(id));
    }
  }, []);

  const request = useCallback(
    (id) => {
      if (!id || !uid || id === uid || typeof id !== 'string' || id.startsWith('group:')) return;
      const hit = cache.current.get(id);
      if (hit && Date.now() - hit.at < FRESH_MS) return;
      if (queued.current.has(id)) return;
      queued.current.add(id);
      if (!timer.current) timer.current = setTimeout(flush, 80);
    },
    [uid, flush]
  );

  const isAuraId = useCallback(
    (id) => {
      if (!id) return false;
      if (id === uid) return isAura;
      return isActive(cache.current.get(id)?.until);
    },
    [uid, isAura, version, tick]
  );

  // The badge someone picked (only while they're a member).
  const myBadge = isAura ? profile?.aura_badge ?? null : null;
  const badgeOfId = useCallback(
    (id) => {
      if (!id) return null;
      if (id === uid) return myBadge;
      const hit = cache.current.get(id);
      return isActive(hit?.until) ? hit?.badge ?? null : null;
    },
    [uid, myBadge, version, tick]
  );

  useEffect(() => {
    if (!uid) {
      cache.current.clear();
      setVersion((v) => v + 1);
    }
  }, [uid]);

  const value = useMemo(
    () => ({
      isAura,
      auraUntil: profile?.aura_until ?? null,
      ghost,
      ghostSettings: settings,
      setGhost,
      refresh: refreshProfile,
      request,
      isAuraId,
      badgeOfId,
      myBadge,
      version,
    }),
    [isAura, profile?.aura_until, ghost, settings, setGhost, refreshProfile, request, isAuraId, badgeOfId, myBadge, version]
  );

  return <AuraContext.Provider value={value}>{children}</AuraContext.Provider>;
}

export const useAura = () => useContext(AuraContext);

// true if this person is a Pulse Aura member (pass null to skip the lookup).
export function useAuraOf(userId) {
  const { request, isAuraId } = useContext(AuraContext);
  useEffect(() => {
    if (userId) request(userId);
  }, [userId, request]);
  return userId ? isAuraId(userId) : false;
}

// The badge a member picked (null = the normal ✦ gem).
export function useAuraBadgeOf(userId) {
  const { badgeOfId } = useContext(AuraContext);
  return userId ? badgeOfId(userId) : null;
}
