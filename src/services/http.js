/**
 * Okuyucu vekil (Jina Reader): tarayıcıdan doğrudan erişilemeyen kaynakları
 * (reklam engelleyici, ağ filtresi, CORS'suz hata yanıtları) sunucu tarafında
 * çekip CORS başlığıyla döndürür. Ücretsiz katmanda dakikada ~20 istek sınırı
 * olduğu için yalnızca doğrudan istek başarısız olduğunda kullanılır.
 */
export const READER_PROXY = 'https://r.jina.ai/';
const BLOCKED_KEY = 'ai-news:proxied-hosts';

function readBlockedHosts() {
  try {
    return new Set(JSON.parse(globalThis.sessionStorage?.getItem(BLOCKED_KEY) || '[]'));
  } catch {
    return new Set();
  }
}
const proxiedHosts = readBlockedHosts();
function markProxied(host) {
  if (proxiedHosts.has(host)) return;
  proxiedHosts.add(host);
  try {
    globalThis.sessionStorage?.setItem(BLOCKED_KEY, JSON.stringify([...proxiedHosts]));
  } catch {
    /* yoksay */
  }
}

/** Bu alan adı oturumda engelli görüldü mü (istekler vekilden mi gidiyor)? */
export const isProxied = (host) => proxiedHosts.has(host);

/** Zaman aşımı ve dış sinyalle iptal edilebilen tek bir fetch */
async function timedFetch(url, { timeout, signal, headers }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('Zaman aşımı', 'TimeoutError')), timeout);
  const onAbort = () => controller.abort(signal.reason);
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetch(url, { signal: controller.signal, headers });
    if (!res.ok) {
      const error = new Error(res.status === 429 ? 'Servis yoğun (429), biraz sonra tekrar deneyin' : `HTTP ${res.status}`);
      error.status = res.status;
      throw error;
    }
    return res;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/*
 * Vekil istek kuyruğu: ücretsiz katman dakikada ~20 istek kabul ediyor. Aynı anda
 * en fazla 3 istek gönderilir, istekler arasında kısa aralık bırakılır; 429
 * (hız sınırı) gelirse Retry-After kadar (yoksa artan sürelerle) beklenip tekrar denenir.
 */
const PROXY_CONCURRENCY = 3;
const PROXY_SPACING_MS = 350;
let proxyActive = 0;
let proxyLastStart = 0;
const proxyWaiters = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function acquireProxySlot() {
  while (proxyActive >= PROXY_CONCURRENCY) await new Promise((r) => proxyWaiters.push(r));
  proxyActive++;
  const wait = proxyLastStart + PROXY_SPACING_MS - Date.now();
  proxyLastStart = Math.max(Date.now(), proxyLastStart + PROXY_SPACING_MS);
  if (wait > 0) await sleep(wait);
}
function releaseProxySlot() {
  proxyActive--;
  proxyWaiters.shift()?.();
}

/** Kaynağı okuyucu vekil üzerinden ham metin olarak çeker */
export async function fetchViaProxy(url, { timeout = 25000, signal, retries = 3 } = {}) {
  for (let attempt = 0; ; attempt++) {
    await acquireProxySlot();
    try {
      const res = await timedFetch(READER_PROXY + url, { timeout, signal, headers: { 'X-Return-Format': 'text' } });
      return await res.text();
    } catch (err) {
      if (err?.status !== 429 || attempt >= retries || signal?.aborted) throw err;
      // Hız sınırı: bekle ve tekrar dene (2,5 sn, 5 sn, 10 sn)
      await sleep(2500 * 2 ** attempt);
    } finally {
      releaseProxySlot();
    }
  }
}

// Ağ/CORS hatası (TypeError), engelleme veya hız sınırı: vekil denemeye değer
const shouldUseProxy = (err) => err instanceof TypeError || [403, 429, 451, 503].includes(err?.status);

/**
 * fetch + zaman aşımı + JSON. Dışarıdan gelen AbortSignal ile de iptal edilebilir.
 * `proxyFallback: true` ise doğrudan istek engellendiğinde okuyucu vekile geçer;
 * bir alan adı engelli görünürse oturum boyunca doğrudan vekil kullanılır.
 */
export async function fetchJSON(url, { timeout = 12000, signal, retries = 0, proxyFallback = false } = {}) {
  const host = (() => {
    try {
      return new URL(url).host;
    } catch {
      return '';
    }
  })();

  if (proxyFallback && proxiedHosts.has(host)) {
    return JSON.parse(await fetchViaProxy(url, { signal, timeout: timeout + 10000 }));
  }

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await timedFetch(url, { timeout, signal });
      return await res.json();
    } catch (err) {
      lastError = err;
      if (signal?.aborted) throw err;
      // Engellenmiş istekte tekrar denemek zaman kaybı: hemen vekile geç
      if (proxyFallback && shouldUseProxy(err)) break;
      if (attempt < retries) await new Promise((r) => setTimeout(r, (err?.status === 429 ? 2500 : 600) * (attempt + 1)));
    }
  }

  if (proxyFallback && shouldUseProxy(lastError) && !signal?.aborted) {
    const data = JSON.parse(await fetchViaProxy(url, { signal, timeout: timeout + 10000 }));
    // Hız sınırı geçicidir; yalnızca gerçek engellemede alan adını işaretle
    if (lastError?.status !== 429) markProxied(host);
    return data;
  }
  throw lastError;
}

/** Paylaşılan bir isteği, onu iptal etmeden, yalnızca bu çağıran için iptal edilebilir yapar. */
function withAbort(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason ?? new DOMException('İptal edildi', 'AbortError'));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new DOMException('İptal edildi', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

/**
 * Aynı anda gelen aynı istekleri tek istekte birleştirir ve kısa süre önbelleğe alır.
 * Paylaşılan istek, çağıranların sinyaliyle iptal EDİLMEZ: biri vazgeçerse
 * (ör. hızlı lig değişimi) diğerleri yine sonucu alır.
 */
const memo = new Map();
export function cachedJSON(url, { ttl = 60_000, signal, ...options } = {}) {
  const hit = memo.get(url);
  if (hit && Date.now() - hit.at < ttl) return withAbort(hit.promise, signal);
  const promise = fetchJSON(url, options);
  const entry = { at: Date.now(), promise };
  memo.set(url, entry);
  promise.catch(() => {
    if (memo.get(url) === entry) memo.delete(url);
  });
  return withAbort(promise, signal);
}
