import { FEEDS, MAX_ITEMS_PER_FEED } from '../config/feeds';
import { parseFeedXml } from './feedParser';
import { mergeAndSort, normalizeItem } from '../utils/news';
import { readJSON, writeJSON } from '../utils/storage';
import { fetchJSON, fetchViaProxy } from './http';

const RSS2JSON = 'https://api.rss2json.com/v1/api.json?rss_url=';
// Haber işleme mantığı (etiket, duygu, görsel) değiştiğinde artırın: eski önbellek yok sayılır
const NORMALIZER_VERSION = 6;
const CACHE_KEY = `ai-news:news-cache:v${NORMALIZER_VERSION}`;
export const NEWS_FRESH_MS = 8 * 60 * 1000; // bu süreden yeni önbellek tekrar indirilmez
const CACHE_MAX_AGE = 3 * 24 * 60 * 60 * 1000;

async function viaRss2json(feed, signal) {
  const data = await fetchJSON(RSS2JSON + encodeURIComponent(feed.url), { signal, timeout: 12000 });
  if (data?.status !== 'ok' || !Array.isArray(data.items) || data.items.length === 0) {
    throw new Error(data?.message || 'Kaynak okunamadı');
  }
  return data.items;
}

/** Yedek yol: ham XML'i okuyucu vekil ile al, tarayıcıda ayrıştır */
async function viaRawXml(feed, signal) {
  const xml = await fetchViaProxy(feed.url, { signal, timeout: 25000 });
  const items = parseFeedXml(xml);
  if (!items.length) throw new Error('Feed boş');
  return items;
}

async function fetchFeed(feed, signal) {
  let rawItems;
  try {
    rawItems = await viaRss2json(feed, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    // rss2json yeni feed'lerde hız sınırı uyguluyor veya feed'i indiremeyebiliyor
    rawItems = await viaRawXml(feed, signal);
  }
  const now = Date.now();
  return rawItems.slice(0, MAX_ITEMS_PER_FEED).map((raw) => normalizeItem(raw, feed, now));
}

/**
 * Tüm kaynakları paralel çeker. Bir kaynak hata verirse, önceki önbellekte o
 * kaynağa ait haberler korunur; böylece tek bir bozuk feed sayfayı boşaltmaz.
 */
export async function fetchAllNews({ signal, previous = [] } = {}) {
  const results = await Promise.allSettled(FEEDS.map((feed) => fetchFeed(feed, signal)));
  const items = [];
  const failed = [];

  results.forEach((result, index) => {
    const feed = FEEDS[index];
    if (result.status === 'fulfilled' && result.value.length > 0) {
      items.push(...result.value);
    } else {
      failed.push(feed.sourceName);
      items.push(...previous.filter((item) => item.sourceName === feed.sourceName));
    }
  });

  if (signal?.aborted) throw new DOMException('İptal edildi', 'AbortError');
  return { items: mergeAndSort(items), failed, fetchedAt: Date.now() };
}

export function readNewsCache() {
  const cache = readJSON(CACHE_KEY);
  if (!cache || !Array.isArray(cache.items) || Date.now() - cache.fetchedAt > CACHE_MAX_AGE) return null;
  return cache;
}

export function writeNewsCache({ items, fetchedAt }) {
  if (writeJSON(CACHE_KEY, { items, fetchedAt })) return;
  // Kota dolduysa içerik HTML'i olmadan dene
  writeJSON(CACHE_KEY, { items: items.map((it) => ({ ...it, contentHtml: '' })), fetchedAt });
}
