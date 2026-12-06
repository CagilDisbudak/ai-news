import { useCallback, useEffect, useRef, useState } from 'react';
import { splitSentences } from '../utils/text';

const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

/** Uzun metinleri ~220 karakterlik parçalara böler (Chrome uzun cümlelerde okumayı kesiyor). */
function chunkText(text, max = 220) {
  const chunks = [];
  let current = '';
  for (const sentence of splitSentences(text)) {
    if ((current + ' ' + sentence).length > max && current) {
      chunks.push(current.trim());
      current = '';
    }
    if (sentence.length > max) {
      sentence.split(/,\s+/).forEach((part) => chunks.push(part));
    } else {
      current += ` ${sentence}`;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

function pickVoice(lang) {
  const voices = window.speechSynthesis.getVoices();
  const prefix = lang.slice(0, 2).toLowerCase();
  return (
    voices.find((v) => v.lang?.toLowerCase() === lang.toLowerCase() && /natural|neural|premium|enhanced/i.test(v.name)) ||
    voices.find((v) => v.lang?.toLowerCase() === lang.toLowerCase()) ||
    voices.find((v) => v.lang?.toLowerCase().startsWith(prefix)) ||
    null
  );
}

export default function useSpeech() {
  const [state, setState] = useState('idle'); // idle | playing | paused
  const [progress, setProgress] = useState(0);
  const sessionRef = useRef(0);

  const stop = useCallback(() => {
    if (!supported) return;
    sessionRef.current += 1;
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume(); // Chrome: duraklatılmışken iptal edilirse motor duraklı kalıyor
    setState('idle');
    setProgress(0);
  }, []);

  const speak = useCallback((text, lang = 'tr-TR') => {
    if (!supported || !text) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
    const session = ++sessionRef.current;
    const chunks = chunkText(text);
    const voice = pickVoice(lang);

    chunks.forEach((chunk, i) => {
      const u = new SpeechSynthesisUtterance(chunk);
      u.lang = lang;
      if (voice) u.voice = voice;
      u.rate = 1;
      u.onstart = () => session === sessionRef.current && setProgress(i / chunks.length);
      u.onend = () => {
        if (session !== sessionRef.current) return;
        if (i === chunks.length - 1) {
          setState('idle');
          setProgress(0);
        }
      };
      u.onerror = (e) => {
        if (session === sessionRef.current && e.error !== 'interrupted' && e.error !== 'canceled') {
          setState('idle');
        }
      };
      window.speechSynthesis.speak(u);
    });
    setState('playing');
  }, []);

  const pause = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.pause();
    setState('paused');
  }, []);

  const resume = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.resume();
    setState('playing');
  }, []);

  // Sayfadan çıkınca okumayı durdur
  useEffect(() => () => supported && window.speechSynthesis.cancel(), []);

  return { supported, state, progress, speak, pause, resume, stop };
}
