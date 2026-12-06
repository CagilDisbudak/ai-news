/**
 * Okuma modu: haberin tamamını kaynağından getirir.
 * Sayfa HTML'i okuyucu vekil (Jina) ile alınır, Mozilla Readability (Firefox
 * Okuma Modu'nun algoritması) ile asıl makale metni, görselleri ve gömülü
 * videoları ayıklanır, DOMPurify ile temizlenir.
 */
import { READER_PROXY } from './http';
import { sanitizeArticleHtml } from '../utils/sanitize';
import { hashString } from '../utils/text';

const CACHE_PREFIX = 'ai-news:article:';
const YOUTUBE_RE = /(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=)|youtu\.be\/)([\w-]{11})/;

const unescapeUrl = (u) => u.replace(/\\u0026/g, '&').replace(/&amp;/g, '&').replace(/\\\//g, '/');

/** Sayfadaki videoları bulur: og:video, gömülü YouTube, HLS (m3u8) ve MP4 akışları */
export function extractVideos(rawHtml, doc) {
  const videos = [];
  const seen = new Set();
  const add = (v) => {
    const key = v.id || v.src;
    if (!key || seen.has(key)) return;
    seen.add(key);
    videos.push(v);
  };

  const og = doc.querySelector('meta[property="og:video:secure_url"], meta[property="og:video:url"], meta[property="og:video"]')?.getAttribute('content');
  if (og) {
    const yt = YOUTUBE_RE.exec(og);
    if (yt) add({ provider: 'youtube', id: yt[1] });
    else if (/\.(m3u8|mp4|webm)(\?|$)/i.test(og)) add({ provider: 'file', src: og, hls: /\.m3u8/i.test(og) });
  }
  for (const frame of doc.querySelectorAll('iframe[src], iframe[data-src]')) {
    const yt = YOUTUBE_RE.exec(frame.getAttribute('src') || frame.getAttribute('data-src') || '');
    if (yt) add({ provider: 'youtube', id: yt[1] });
  }
  // Oynatıcılar akış adresini çoğu zaman script/veri özniteliğinde tutar: ilk eşleşme haberin kendi videosudur
  const hls = rawHtml.match(/https?:\/\/[^"'\s<>]+?\.m3u8[^"'\s<>\\]*/i);
  if (hls) add({ provider: 'file', src: unescapeUrl(hls[0]), hls: true });
  const mp4 = rawHtml.match(/https?:\/\/[^"'\s<>]+?\.mp4(?:\?[^"'\s<>\\]*)?/i);
  if (mp4 && !/ads?[./_-]|doubleclick|googlesyndication/i.test(mp4[0])) add({ provider: 'file', src: unescapeUrl(mp4[0]), hls: false });
  return videos.slice(0, 2);
}

export async function fetchFullArticle(url, { signal } = {}) {
  const key = CACHE_PREFIX + hashString(url);
  try {
    const cached = sessionStorage.getItem(key);
    if (cached) return JSON.parse(cached);
  } catch {
    /* yoksay */
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  signal?.addEventListener('abort', () => controller.abort(), { once: true });
  let rawHtml;
  try {
    const res = await fetch(READER_PROXY + url, { headers: { 'X-Return-Format': 'html' }, signal: controller.signal });
    if (!res.ok) throw new Error(res.status === 429 ? 'Okuma modu şu an yoğun, lütfen bir dakika sonra tekrar deneyin.' : `Kaynak sayfa alınamadı (HTTP ${res.status})`);
    rawHtml = await res.text();
  } finally {
    clearTimeout(timer);
  }

  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  // Göreli bağlantı ve görsel adresleri kaynağa göre çözülsün
  const base = doc.createElement('base');
  base.href = url;
  doc.head?.prepend(base);
  const videos = extractVideos(rawHtml, doc);

  const { Readability } = await import('@mozilla/readability');
  const article = new Readability(doc, { charThreshold: 400 }).parse();
  if (!article?.content || (article.textContent || '').trim().length < 200) {
    throw new Error('Bu sayfada okunabilir bir makale metni bulunamadı.');
  }

  const result = {
    html: sanitizeArticleHtml(article.content, { keepImages: true }),
    text: (article.textContent || '').replace(/\s+/g, ' ').trim(),
    byline: article.byline || '',
    siteName: article.siteName || '',
    videos,
  };
  try {
    sessionStorage.setItem(key, JSON.stringify(result));
  } catch {
    /* kota dolu */
  }
  return result;
}
