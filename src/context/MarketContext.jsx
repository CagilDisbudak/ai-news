/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildQuotes, fetchMarketSnapshot, mergeSnapshots } from '../services/marketService';
import { readJSON, writeJSON } from '../utils/storage';

const MarketContext = createContext(null);
const CACHE_KEY = 'ai-news:market:v2';
const REFRESH_MS = 2 * 60 * 1000;

export function MarketProvider({ children }) {
  const [snapshot, setSnapshot] = useState(() => readJSON(CACHE_KEY));
  const [status, setStatus] = useState(() => (readJSON(CACHE_KEY) ? 'ready' : 'loading'));
  const [refreshing, setRefreshing] = useState(false);
  const inflight = useRef(null);
  const updatedAtRef = useRef(snapshot?.updatedAt || 0);

  const refresh = useCallback(() => {
    if (inflight.current) return inflight.current;
    setRefreshing(true);
    const run = fetchMarketSnapshot()
      .then((snap) => {
        setSnapshot((prev) => {
          const merged = mergeSnapshots(prev, snap);
          writeJSON(CACHE_KEY, merged);
          return merged;
        });
        updatedAtRef.current = snap.updatedAt;
        setStatus('ready');
      })
      .catch(() => setStatus((s) => (s === 'ready' ? 'ready' : 'error')))
      .finally(() => {
        setRefreshing(false);
        inflight.current = null;
      });
    inflight.current = run;
    return run;
  }, []);

  useEffect(() => {
    if (Date.now() - updatedAtRef.current > 60_000) refresh();
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  const quotes = useMemo(() => buildQuotes(snapshot), [snapshot]);
  const quoteMap = useMemo(() => Object.fromEntries(quotes.map((q) => [q.key, q])), [quotes]);

  const value = useMemo(
    () => ({ snapshot, rates: snapshot?.rates || null, quotes, quoteMap, status, refreshing, refresh }),
    [snapshot, quotes, quoteMap, status, refreshing, refresh]
  );

  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
}

export function useMarket() {
  const ctx = useContext(MarketContext);
  if (!ctx) throw new Error('useMarket, MarketProvider içinde kullanılmalı');
  return ctx;
}
