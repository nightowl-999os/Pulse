import React, { createContext, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../lib/supabase';
import { touchLastSeen } from '../lib/api';
import { useAuth } from './AuthContext';
import { useAura } from './AuraContext';

const PresenceContext = createContext({ online: new Set() });

// Tracks who has the app open right now, and records "last seen" when you leave.
export function PresenceProvider({ children }) {
  const { session, awaitingCode } = useAuth();
  // Not "online" until fully logged in (after the email code).
  const uid = awaitingCode ? null : session?.user?.id;
  const [online, setOnline] = useState(new Set());
  // Ghost mode (Pulse Aura): you can still see who's online, but you don't show up yourself
  // and your "last seen" stops updating.
  const hidden = !!useAura().ghost.ghost_online;

  useEffect(() => {
    if (!uid) return;
    const channel = supabase.channel('presence:online', { config: { presence: { key: uid } } });

    channel
      .on('presence', { event: 'sync' }, () => setOnline(new Set(Object.keys(channel.presenceState()))))
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && AppState.currentState === 'active' && !hidden) {
          channel.track({ at: Date.now() });
        }
      });

    if (!hidden) touchLastSeen(uid);
    const sub = AppState.addEventListener('change', (state) => {
      if (!hidden) touchLastSeen(uid);
      if (state === 'active' && !hidden) channel.track({ at: Date.now() });
      else channel.untrack();
    });

    return () => {
      sub.remove();
      if (!hidden) touchLastSeen(uid);
      supabase.removeChannel(channel);
      setOnline(new Set());
    };
  }, [uid, hidden]);

  return <PresenceContext.Provider value={{ online }}>{children}</PresenceContext.Provider>;
}

export const usePresence = () => useContext(PresenceContext);
