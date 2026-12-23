import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useView } from '../context/ViewContext';
import { supabase } from '../lib/supabase';
import type { QuickLog } from '../types/quick-log';

const pendingKey = (userId: string) => `quick-log-pending-${userId}`;

function readPending(userId: string | undefined): QuickLog[] {
  if (!userId) return [];
  try {
    return JSON.parse(localStorage.getItem(pendingKey(userId)) ?? '[]');
  } catch {
    return [];
  }
}

function writePending(userId: string, logs: QuickLog[]) {
  try {
    localStorage.setItem(pendingKey(userId), JSON.stringify(logs));
  } catch {
    // Storage blocked: the log still saves if the connection holds
  }
}

/**
 * Quick logs. A new one is kept on the device first and sent straight away, then again whenever
 * the page comes back, so switching to the broker app mid-save can't lose it.
 */
export function useQuickLogs() {
  const { user } = useAuth();
  const { readOnly } = useView();
  const userId = readOnly ? undefined : user?.id;
  const [saved, setSaved] = useState<QuickLog[]>([]);
  const [pending, setPending] = useState<QuickLog[]>(() => readPending(userId));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const pendingRef = useRef(pending);
  const sending = useRef(false);

  const changePending = useCallback((next: QuickLog[]) => {
    if (!userId) return;
    pendingRef.current = next;
    setPending(next);
    writePending(userId, next);
  }, [userId]);

  const flush = useCallback(async () => {
    if (!userId || sending.current) return;
    sending.current = true;
    try {
      while (pendingRef.current.length > 0) {
        const log = pendingRef.current[0];
        const { id, ...data } = log;
        const { error: failed } = await supabase.from('quick_logs')
          .upsert({ id, user_id: userId, data }, { onConflict: 'id', ignoreDuplicates: true });
        if (failed) { setError(failed.message); return; }
        setError(null);
        setSaved(prev => [log, ...prev.filter(l => l.id !== id)]);
        changePending(pendingRef.current.filter(l => l.id !== id));
      }
    } finally {
      sending.current = false;
    }
  }, [userId, changePending]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    supabase.from('quick_logs').select('id, data').eq('user_id', userId)
      .order('locked_at', { ascending: false }).limit(200)
      .then(({ data, error: failed }) => {
        if (cancelled) return;
        setLoading(false);
        if (failed) { setError(failed.message); return; }
        const rows = data.map(r => ({ ...(r.data as Omit<QuickLog, 'id'>), id: r.id as string }));
        // A log sent while this was loading is already in the list
        setSaved(prev => [...prev.filter(l => !rows.some(r => r.id === l.id)), ...rows]);
      });
    const retry = () => { if (document.visibilityState === 'visible') void flush(); };
    retry();
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      cancelled = true;
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [userId, flush]);

  const add = useCallback((log: QuickLog) => {
    changePending([...pendingRef.current, log]);
    void flush();
  }, [changePending, flush]);

  /** Finish or discard a log. The picks themselves are never changed. */
  const close = useCallback(async (log: QuickLog, outcome: { tradeId: string } | { discarded: true }) => {
    const { id, ...data } = { ...log, ...outcome };
    setSaved(prev => prev.map(l => (l.id === id ? { ...l, ...outcome } : l)));
    const { error: failed } = await supabase.from('quick_logs').update({ data }).eq('id', id);
    if (failed) {
      setSaved(prev => prev.map(l => (l.id === id ? log : l)));
      toast.error(`Quick log not updated: ${failed.message}`);
    }
  }, []);

  /** Saved logs still waiting to be turned into a trade, newest first. */
  const open = useMemo(() => saved.filter(l => !l.tradeId && !l.discarded).sort((a, b) => b.at.localeCompare(a.at)), [saved]);

  return { open, pending, error, loading, add, close };
}
