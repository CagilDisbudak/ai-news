/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNews } from './NewsContext';
import { usePreferences } from './PreferencesContext';
import { translateTexts } from '../services/translateService';
import { analyzeSentiment, extractTags } from '../utils/news';

const TranslationContext = createContext({ map: {}, enabled: false });
const CHUNK = 30; // tek istekte çevrilecek haber sayısı (başlık + özet)

/**
 * Yabancı dildeki haberlerin başlık ve özetlerini arka planda Türkçeye çevirir.
 * Çeviri bitince duygu analizi ve etiketler Türkçe metinden yeniden hesaplanır
 * (sözlükler Türkçe olduğu için orijinal metinde hepsi "nötr" çıkardı).
 */
export function TranslationProvider({ children }) {
  const { items } = useNews();
  const { bookmarks, autoTranslate } = usePreferences();
  const [map, setMap] = useState({});
  const requested = useRef(new Set());

  useEffect(() => {
    if (!autoTranslate) return;
    const pool = [...items, ...bookmarks].filter((i) => i.lang && i.lang !== 'tr' && !requested.current.has(i.id));
    if (!pool.length) return;
    pool.forEach((i) => requested.current.add(i.id));

    (async () => {
      for (let start = 0; start < pool.length; start += CHUNK) {
        const chunk = pool.slice(start, start + CHUNK);
        try {
          const out = await translateTexts(chunk.flatMap((i) => [i.title, i.summary || '']), { from: 'auto', to: 'tr' });
          const patch = {};
          chunk.forEach((item, k) => {
            const title = out[2 * k];
            const summary = out[2 * k + 1];
            patch[item.id] = {
              title,
              summary,
              sentiment: analyzeSentiment(title, summary).key,
              tags: extractTags(title, summary),
              from: item.lang,
            };
          });
          setMap((m) => ({ ...m, ...patch }));
        } catch {
          // Başarısız olanlar bir sonraki yenilemede tekrar denensin
          chunk.forEach((i) => requested.current.delete(i.id));
        }
      }
    })();
  }, [items, bookmarks, autoTranslate]);

  const value = useMemo(() => ({ map, enabled: autoTranslate }), [map, autoTranslate]);
  return <TranslationContext.Provider value={value}>{children}</TranslationContext.Provider>;
}

/** Haberin Türkçe çevirisi (otomatik çeviri kapalıysa veya henüz hazır değilse null) */
export function useItemTranslation(item) {
  const { map, enabled } = useContext(TranslationContext);
  return enabled && item ? map[item.id] || null : null;
}

export function useTranslationMap() {
  const { map, enabled } = useContext(TranslationContext);
  return enabled ? map : {};
}
