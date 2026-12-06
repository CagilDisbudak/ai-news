/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { readJSON, writeJSON } from '../utils/storage';

const PreferencesContext = createContext(null);

const KEYS = {
  shield: 'clickbait-shield',
  theme: 'theme',
  bookmarks: 'ai-news:bookmarks:v1',
  read: 'ai-news:read:v1',
  fontScale: 'ai-news:font-scale',
  autoTranslate: 'ai-news:auto-translate',
};

const MAX_BOOKMARKS = 100;
const MAX_READ = 600;
export const FONT_SCALES = [0.9, 1, 1.12, 1.25];

function readString(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeString(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* yoksay */
  }
}

function getInitialTheme() {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) return 'dark';
  return 'light';
}

export function PreferencesProvider({ children }) {
  const [theme, setTheme] = useState(getInitialTheme);
  const [shield, setShield] = useState(() => readString(KEYS.shield, 'inactive') === 'active');
  const [autoTranslate, setAutoTranslate] = useState(() => readString(KEYS.autoTranslate, 'on') !== 'off');
  const [bookmarks, setBookmarks] = useState(() => readJSON(KEYS.bookmarks, []));
  const [readIds, setReadIds] = useState(() => new Set(readJSON(KEYS.read, [])));
  const [fontScale, setFontScale] = useState(() => {
    const v = Number(readString(KEYS.fontScale, '1'));
    return FONT_SCALES.includes(v) ? v : 1;
  });

  // Tema: <html class="dark"> + meta theme-color senkronu
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      m.setAttribute('content', theme === 'dark' ? '#121212' : '#ffffff');
    });
  }, [theme]);

  // Kullanıcı tercih belirtmediyse sistem temasını izle
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return undefined;
    const onChange = (e) => {
      if (!readString(KEYS.theme, null)) setTheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark';
      writeString(KEYS.theme, next);
      return next;
    });
  }, []);

  const toggleShield = useCallback(() => {
    setShield((s) => {
      writeString(KEYS.shield, s ? 'inactive' : 'active');
      return !s;
    });
  }, []);

  const toggleAutoTranslate = useCallback(() => {
    setAutoTranslate((v) => {
      writeString(KEYS.autoTranslate, v ? 'off' : 'on');
      return !v;
    });
  }, []);

  const isBookmarked = useCallback((id) => bookmarks.some((b) => b.id === id), [bookmarks]);

  const toggleBookmark = useCallback((item) => {
    setBookmarks((list) => {
      const exists = list.some((b) => b.id === item.id);
      // Kaydedilen haber, akıştan düştükten sonra da okunabilsin diye tüm kopyası saklanır
      const next = exists
        ? list.filter((b) => b.id !== item.id)
        : [{ ...item, savedAt: Date.now() }, ...list].slice(0, MAX_BOOKMARKS);
      if (!writeJSON(KEYS.bookmarks, next)) {
        writeJSON(KEYS.bookmarks, next.map((b) => ({ ...b, contentHtml: '' })));
      }
      return next;
    });
  }, []);

  const clearBookmarks = useCallback(() => {
    setBookmarks([]);
    writeJSON(KEYS.bookmarks, []);
  }, []);

  const markRead = useCallback((id) => {
    setReadIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      const arr = [...next].slice(-MAX_READ);
      writeJSON(KEYS.read, arr);
      return new Set(arr);
    });
  }, []);

  const changeFontScale = useCallback((delta) => {
    setFontScale((current) => {
      const idx = FONT_SCALES.indexOf(current);
      const next = FONT_SCALES[Math.min(FONT_SCALES.length - 1, Math.max(0, idx + delta))];
      writeString(KEYS.fontScale, String(next));
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      theme,
      toggleTheme,
      shield,
      toggleShield,
      autoTranslate,
      toggleAutoTranslate,
      bookmarks,
      isBookmarked,
      toggleBookmark,
      clearBookmarks,
      readIds,
      markRead,
      fontScale,
      changeFontScale,
    }),
    [theme, toggleTheme, shield, toggleShield, autoTranslate, toggleAutoTranslate, bookmarks, isBookmarked, toggleBookmark, clearBookmarks, readIds, markRead, fontScale, changeFontScale]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences, PreferencesProvider içinde kullanılmalı');
  return ctx;
}
