import { useCallback, useEffect, useRef, useState } from 'react';
import { buildSpeechSegments, isHighQualityVoice, rankVoices } from '../utils/speechText';
import { readJSON, writeJSON } from '../utils/storage';

const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
const PREFS_KEY = 'ai-news:speech';
export const SPEECH_RATES = [0.9, 1, 1.15, 1.3, 1.5];

/**
 * Sesli okuma. Parçalar tek tek sırayla okunur (hepsi birden kuyruğa atılmaz):
 * - duraklat/devam, ileri/geri atla ve hız değişimi her tarayıcıda güvenilir çalışır
 *   (Chrome'un speechSynthesis.pause'u Google seslerinde ve Android'de bozuk),
 * - ilerleme cümle cümle güncellenir.
 * Sesler sayfa açılınca yüklenir: iOS Safari okumanın tıklamayla aynı anda başlamasını ister.
 */
export default function useSpeech() {
  const [state, setState] = useState('idle'); // idle | playing | paused
  const [index, setIndex] = useState(0);
  const [total, setTotal] = useState(0);
  const [voices, setVoices] = useState([]);
  const [prefs, setPrefs] = useState(() => ({ rate: 1, voices: {}, ...(readJSON(PREFS_KEY) || {}) }));
  const [lang, setLang] = useState('tr-TR');

  const queueRef = useRef([]);
  const indexRef = useRef(0);
  const sessionRef = useRef(0);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const langRef = useRef(lang);
  langRef.current = lang;
  const voicesRef = useRef(voices);
  voicesRef.current = voices;

  useEffect(() => {
    if (!supported) return undefined;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', load);
  }, []);

  const savePrefs = useCallback((next) => {
    setPrefs(next);
    writeJSON(PREFS_KEY, next);
  }, []);

  const voiceFor = useCallback((l) => {
    const ranked = rankVoices(voicesRef.current, l);
    const chosen = prefsRef.current.voices?.[l.slice(0, 2)];
    return ranked.find((v) => v.voiceURI === chosen) || ranked[0] || null;
  }, []);

  const finish = useCallback(() => {
    setState('idle');
    setIndex(0);
    indexRef.current = 0;
  }, []);

  const playFrom = useCallback(
    (i, { immediate = false } = {}) => {
      const queue = queueRef.current;
      const session = ++sessionRef.current;
      window.speechSynthesis.cancel();
      if (i >= queue.length) {
        finish();
        return;
      }
      const at = Math.max(0, i);
      indexRef.current = at;
      setIndex(at);
      setState('playing');
      const u = new SpeechSynthesisUtterance(queue[at].text);
      const l = langRef.current;
      u.lang = l;
      const voice = voiceFor(l);
      try {
        if (voice) u.voice = voice;
      } catch {
        /* geçersiz ses nesnesi: dil koduyla varsayılan sese düş */
      }
      u.rate = prefsRef.current.rate || 1;
      u.onend = () => {
        if (session === sessionRef.current) playFrom(at + 1);
      };
      u.onerror = (e) => {
        if (session !== sessionRef.current || e.error === 'interrupted' || e.error === 'canceled') return;
        // Tek parçadaki hata (ör. ağ sesi zaman aşımı) tüm okumayı bitirmesin
        playFrom(at + 1);
      };
      // İlk okuma tıklamayla aynı görevde başlamalı (iOS Safari aksi halde sessiz kalır).
      // Sonrakiler: Chrome cancel()'dan hemen sonraki speak()'i bazen yutuyor; bir tik bekle.
      if (immediate) window.speechSynthesis.speak(u);
      else setTimeout(() => session === sessionRef.current && window.speechSynthesis.speak(u), 0);
    },
    [finish, voiceFor]
  );

  /** blocks: okunacak metin blokları (başlık, paragraflar) */
  const speak = useCallback(
    (blocks, l = 'tr-TR') => {
      if (!supported) return;
      const list = Array.isArray(blocks) ? blocks : [blocks];
      queueRef.current = buildSpeechSegments(list, l);
      setTotal(queueRef.current.length);
      setLang(l);
      langRef.current = l;
      window.speechSynthesis.resume(); // Chrome: önceki duraklatma motoru kilitli bırakmış olabilir
      playFrom(0, { immediate: true });
    },
    [playFrom]
  );

  const stop = useCallback(() => {
    if (!supported) return;
    sessionRef.current += 1;
    window.speechSynthesis.cancel();
    finish();
  }, [finish]);

  // Duraklatma = mevcut cümleyi iptal edip yerini hatırlamak; devam o cümlenin başından
  const pause = useCallback(() => {
    if (!supported) return;
    sessionRef.current += 1;
    window.speechSynthesis.cancel();
    setState('paused');
  }, []);
  const resume = useCallback(() => supported && playFrom(indexRef.current), [playFrom]);
  const next = useCallback(() => supported && playFrom(indexRef.current + 1), [playFrom]);
  const prev = useCallback(() => supported && playFrom(Math.max(0, indexRef.current - 1)), [playFrom]);

  const setRate = useCallback(
    (rate) => {
      savePrefs({ ...prefsRef.current, rate });
      prefsRef.current = { ...prefsRef.current, rate };
      if (state === 'playing') playFrom(indexRef.current);
    },
    [savePrefs, playFrom, state]
  );

  const setVoice = useCallback(
    (voiceURI) => {
      const key = langRef.current.slice(0, 2);
      const nextPrefs = { ...prefsRef.current, voices: { ...prefsRef.current.voices, [key]: voiceURI } };
      savePrefs(nextPrefs);
      prefsRef.current = nextPrefs;
      if (state === 'playing') playFrom(indexRef.current);
    },
    [savePrefs, playFrom, state]
  );

  // Sayfadan çıkınca okumayı durdur
  useEffect(
    () => () => {
      if (!supported) return;
      sessionRef.current += 1;
      window.speechSynthesis.cancel();
    },
    []
  );

  const available = rankVoices(voices, lang);
  const currentVoice = voiceFor(lang);

  return {
    supported,
    state,
    index,
    total,
    progress: total ? index / total : 0,
    segment: queueRef.current[index] || null,
    rate: prefs.rate || 1,
    voices: available,
    voice: currentVoice,
    lowQualityVoice: state !== 'idle' && !isHighQualityVoice(currentVoice),
    speak,
    pause,
    resume,
    stop,
    next,
    prev,
    setRate,
    setVoice,
  };
}
