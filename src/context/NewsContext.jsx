/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { fetchAllNews, NEWS_FRESH_MS, readNewsCache, writeNewsCache } from '../services/newsService';

const NewsContext = createContext(null);
const AUTO_REFRESH_MS = 10 * 60 * 1000;

function initialState() {
  const cache = readNewsCache();
  return {
    items: cache?.items || [],
    fetchedAt: cache?.fetchedAt || null,
    status: cache ? 'ready' : 'loading', // loading | ready | error
    error: null,
    failed: [],
    refreshing: false,
    pending: null, // arka planda gelen yeni haberler (kullanıcı okurken sayfa kaymasın)
  };
}

export function NewsProvider({ children }) {
  const [state, setState] = useState(initialState);
  const itemsRef = useRef(state.items);
  const fetchedAtRef = useRef(state.fetchedAt);
  const inflightRef = useRef(null);

  useEffect(() => {
    itemsRef.current = state.items;
    fetchedAtRef.current = state.fetchedAt;
  }, [state.items, state.fetchedAt]);

  const load = useCallback((mode = 'manual') => {
    if (inflightRef.current) return inflightRef.current;
    setState((s) => ({ ...s, refreshing: true }));

    const run = (async () => {
      try {
        const result = await fetchAllNews({ previous: itemsRef.current });
        if (result.items.length === 0) throw new Error('Hiç haber alınamadı');
        writeNewsCache(result);
        const userIsReading = typeof window !== 'undefined' && window.scrollY > 400;

        setState((s) => {
          const prevIds = new Set(s.items.map((i) => i.id));
          const newCount = s.items.length ? result.items.filter((i) => !prevIds.has(i.id)).length : 0;
          if (mode === 'background' && newCount > 0 && userIsReading) {
            return { ...s, refreshing: false, failed: result.failed, pending: { ...result, newCount } };
          }
          return {
            ...s,
            items: result.items,
            fetchedAt: result.fetchedAt,
            failed: result.failed,
            status: 'ready',
            error: null,
            refreshing: false,
            pending: null,
          };
        });
      } catch {
        setState((s) => ({
          ...s,
          refreshing: false,
          status: s.items.length ? 'ready' : 'error',
          error: s.items.length
            ? null
            : 'Haber kaynaklarına şu an ulaşılamıyor. İnternet bağlantınızı kontrol edip tekrar deneyin.',
        }));
      } finally {
        inflightRef.current = null;
      }
    })();

    inflightRef.current = run;
    return run;
  }, []);

  // İlk yükleme: önbellek yoksa ya da bayatsa indir
  useEffect(() => {
    const age = fetchedAtRef.current ? Date.now() - fetchedAtRef.current : Infinity;
    if (age > NEWS_FRESH_MS) load(itemsRef.current.length ? 'background' : 'initial');
  }, [load]);

  // Otomatik yenileme: sekme görünürken 10 dakikada bir, sekmeye dönünce bayatsa hemen
  useEffect(() => {
    const isStale = () => !fetchedAtRef.current || Date.now() - fetchedAtRef.current > NEWS_FRESH_MS;
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') load('background');
    }, AUTO_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && isStale()) load('background');
    };
    const onOnline = () => load('background');
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [load]);

  const applyPending = useCallback(() => {
    setState((s) =>
      s.pending ? { ...s, items: s.pending.items, fetchedAt: s.pending.fetchedAt, pending: null } : s
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const byId = useMemo(() => new Map(state.items.map((item) => [item.id, item])), [state.items]);

  const value = useMemo(
    () => ({
      ...state,
      loading: state.status === 'loading',
      byId,
      refresh: () => load('manual'),
      applyPending,
    }),
    [state, byId, load, applyPending]
  );

  return <NewsContext.Provider value={value}>{children}</NewsContext.Provider>;
}

export function useNews() {
  const ctx = useContext(NewsContext);
  if (!ctx) throw new Error('useNews, NewsProvider içinde kullanılmalı');
  return ctx;
}
