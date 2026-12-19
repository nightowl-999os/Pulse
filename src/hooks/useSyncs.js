import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { mySyncs } from '../lib/api';

// Your syncs, kept up to date live: who you're synced with, requests to you, requests you sent.
export function useSyncs(myId) {
  const [list, setList] = useState(null);
  const channelName = useRef(`syncs:${myId}:${Math.random().toString(36).slice(2)}`).current;

  const reload = useCallback(async () => {
    try {
      setList(await mySyncs());
    } catch {
      setList((l) => l ?? []);
    }
  }, []);

  useEffect(() => {
    if (!myId) return;
    reload();
    const ch = supabase
      .channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'syncs' }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [myId]);

  const byId = useMemo(() => Object.fromEntries((list ?? []).map((s) => [s.user_id, s.status])), [list]);
  const synced = useMemo(() => (list ?? []).filter((s) => s.status === 'synced'), [list]);
  const incoming = useMemo(() => (list ?? []).filter((s) => s.status === 'incoming'), [list]);
  const outgoing = useMemo(() => (list ?? []).filter((s) => s.status === 'outgoing'), [list]);

  return { list, byId, synced, incoming, outgoing, reload, loading: list === null };
}
