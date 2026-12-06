/**
 * Çeviri servisi.
 *
 * Birincil: Google Translate'in tarayıcı istemcisi uç noktası (anahtarsız, CORS açık).
 * Tek POST isteğinde onlarca metin çevrilir, kaynak dil otomatik tespit edilir.
 * Yedek: MyMemory (kısa metinler, günlük kota).
 *
 * Çeviriler hem bellekte hem localStorage'da önbelleğe alınır; aynı başlık
 * ikinci kez çevrilmez.
 */
import { hashString, splitSentences } from '../utils/text';
import { readJSON, writeJSON } from '../utils/storage';
import { fetchJSON } from './http';

const GOOGLE = 'https://translate.googleapis.com/translate_a/t?client=gtx&dt=t';
const CACHE_KEY = 'ai-news:translations:v1';
const CACHE_LIMIT = 1500;
const MAX_REQUEST_CHARS = 4500; // tek istekteki toplam karakter
const MAX_REQUEST_ITEMS = 60;
const MAX_PIECE = 1800; // tek metin parçası (uzunsa cümle sınırından bölünür)

/* ------------------------------------------------------------------ */
/* Önbellek                                                            */
/* ------------------------------------------------------------------ */

let cache = null;
let saveTimer = null;
function getCache() {
  if (!cache) cache = new Map(Object.entries(readJSON(CACHE_KEY, {}) || {}));
  return cache;
}
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const entries = [...getCache().entries()].slice(-CACHE_LIMIT);
    cache = new Map(entries);
    writeJSON(CACHE_KEY, Object.fromEntries(entries));
  }, 400);
}
const cacheKey = (text, from, to) => `${from}>${to}:${hashString(text)}:${text.length}`;

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

/** Uzun metni cümle sınırlarından MAX_PIECE karakterlik parçalara böler */
export function splitForTranslation(text, max = MAX_PIECE) {
  if (text.length <= max) return [text];
  const pieces = [];
  let current = '';
  for (const sentence of splitSentences(text)) {
    if (sentence.length > max) {
      if (current) pieces.push(current.trim());
      current = '';
      for (let i = 0; i < sentence.length; i += max) pieces.push(sentence.slice(i, i + max));
      continue;
    }
    if ((current + ' ' + sentence).length > max && current) {
      pieces.push(current.trim());
      current = '';
    }
    current += ` ${sentence}`;
  }
  if (current.trim()) pieces.push(current.trim());
  return pieces;
}

/** Google yanıtı: ["..."] (dil belirtilmişse) veya [["...", "de"]] (auto) */
function readGoogleResponse(data, count) {
  const list = Array.isArray(data) ? data : [data];
  const out = list.map((el) => (typeof el === 'string' ? el : Array.isArray(el) ? el[0] : String(el ?? '')));
  if (out.length !== count) throw new Error('Beklenmeyen çeviri yanıtı');
  return out;
}

async function googleBatch(texts, from, to, signal) {
  const body = new URLSearchParams();
  texts.forEach((t) => body.append('q', t));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    // application/x-www-form-urlencoded "basit istek" sayılır: CORS ön kontrolü gerekmez
    const res = await fetch(`${GOOGLE}&sl=${from}&tl=${to}`, { method: 'POST', body, signal: controller.signal });
    if (!res.ok) throw new Error(`Çeviri HTTP ${res.status}`);
    return readGoogleResponse(await res.json(), texts.length);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function myMemory(text, from, to, signal) {
  const pair = `${from === 'auto' ? 'en' : from}|${to}`;
  const pieces = splitForTranslation(text, 450);
  const out = [];
  for (const piece of pieces) {
    const data = await fetchJSON(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(piece)}&langpair=${pair}`, { signal, timeout: 15000 });
    const translated = data?.responseData?.translatedText;
    if (data?.quotaFinished || /MYMEMORY WARNING/i.test(translated || '') || !translated) {
      throw new Error('Çeviri servislerine şu an ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.');
    }
    out.push(translated);
  }
  return out.join(' ');
}

/* ------------------------------------------------------------------ */
/* Genel API                                                           */
/* ------------------------------------------------------------------ */

/**
 * Metin listesini çevirir (sıra korunur). Boş metinler aynen döner.
 * @param {string[]} texts
 * @param {{ from?: string, to?: string, signal?: AbortSignal }} options
 */
export async function translateTexts(texts, { from = 'auto', to = 'tr', signal } = {}) {
  const store = getCache();
  const results = new Array(texts.length);
  // Her metni parçalara ayır; önbellekte olmayan parçaları topla
  const plan = texts.map((text, i) => {
    const clean = (text || '').trim();
    if (!clean) {
      results[i] = text || '';
      return null;
    }
    const hit = store.get(cacheKey(clean, from, to));
    if (hit != null) {
      results[i] = hit;
      return null;
    }
    return { i, clean, pieces: splitForTranslation(clean) };
  });

  const pending = plan.filter(Boolean);
  const allPieces = [...new Set(pending.flatMap((p) => p.pieces))];
  const translatedPiece = new Map();

  // İstekleri karakter ve adet sınırına göre grupla
  const batches = [];
  let batch = [];
  let size = 0;
  for (const piece of allPieces) {
    if (batch.length && (size + piece.length > MAX_REQUEST_CHARS || batch.length >= MAX_REQUEST_ITEMS)) {
      batches.push(batch);
      batch = [];
      size = 0;
    }
    batch.push(piece);
    size += piece.length;
  }
  if (batch.length) batches.push(batch);

  for (const group of batches) {
    let out;
    try {
      out = await googleBatch(group, from, to, signal);
    } catch (err) {
      if (signal?.aborted) throw err;
      // Yedek: kısa metinler için MyMemory (uzun içerikte kota hızla biter)
      out = [];
      for (const piece of group) out.push(await myMemory(piece, from, to, signal));
    }
    group.forEach((piece, k) => translatedPiece.set(piece, out[k]));
  }

  for (const p of pending) {
    const value = p.pieces.map((piece) => translatedPiece.get(piece) ?? piece).join(' ');
    results[p.i] = value;
    store.set(cacheKey(p.clean, from, to), value);
  }
  if (pending.length) persist();
  return results;
}

export async function translateText(text, options) {
  const [out] = await translateTexts([text], options);
  return out;
}

/**
 * HTML içeriği yapısını koruyarak çevirir: paragraf, başlık, liste ve alıntıların
 * metni çevrilir; görseller, videolar ve gömülü içerikler yerinde kalır.
 */
export async function translateHtml(html, options) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, 'text/html');
  const root = doc.getElementById('root');
  const selector = 'p, h1, h2, h3, h4, h5, h6, li, blockquote, figcaption, td, th';

  // Etiketsiz metinleri (RSS özetleri çoğu zaman düz metindir) paragrafa sar: yoksa çevrilmeden kalırdı
  const INLINE = /^(A|B|STRONG|EM|I|U|SPAN|BR|SUP|SUB|CODE)$/;
  let run = null;
  for (const node of [...root.childNodes]) {
    const isInline = node.nodeType === 3 || (node.nodeType === 1 && INLINE.test(node.nodeName));
    if (isInline) {
      if (!run) {
        run = doc.createElement('p');
        root.insertBefore(run, node);
      }
      run.appendChild(node);
    } else {
      run = null;
    }
  }
  root.querySelectorAll('p').forEach((pEl) => {
    if (!pEl.textContent.trim() && !pEl.querySelector('img, video, iframe')) pEl.remove();
  });

  const blocks = [...root.querySelectorAll(selector)].filter((el) => !el.querySelector(selector) && el.textContent.trim());
  if (!blocks.length) return html;

  const translated = await translateTexts(
    blocks.map((el) => el.textContent.replace(/\s+/g, ' ').trim()),
    options
  );
  blocks.forEach((el, i) => {
    // Blok içindeki görsel/video gibi medya öğelerini koru, metni değiştir
    const media = [...el.querySelectorAll('img, video, iframe, picture')];
    el.textContent = translated[i];
    media.forEach((m) => el.appendChild(m));
  });
  return root.innerHTML;
}
