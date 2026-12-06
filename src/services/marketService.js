import { cachedJSON, fetchJSON } from './http';

// Döviz verisi günde bir güncellenir: sık yenilemede tekrar indirilmez
const FIAT_TTL = 30 * 60_000;

export const TROY_OUNCE_GRAMS = 31.1034768;

const isoDate = (d) => d.toISOString().slice(0, 10);

/* ------------------------------------------------------------------ */
/* Anlık fiyatlar                                                      */
/* ------------------------------------------------------------------ */

async function fetchFiat(signal) {
  try {
    const data = await cachedJSON('https://open.er-api.com/v6/latest/USD', { signal, retries: 1, ttl: FIAT_TTL });
    if (data?.rates?.TRY) return data.rates;
  } catch {
    /* yedeğe geç */
  }
  const data = await cachedJSON('https://api.exchangerate-api.com/v4/latest/USD', { signal, ttl: FIAT_TTL });
  if (!data?.rates?.TRY) throw new Error('Kur verisi alınamadı');
  return data.rates;
}

async function fetchCrypto(signal) {
  const data = await fetchJSON(
    'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,tether-gold&vs_currencies=usd&include_24hr_change=true',
    { signal, proxyFallback: true }
  );
  return data || {};
}

async function fetchMetal(symbol, signal) {
  const data = await fetchJSON(`https://api.gold-api.com/price/${symbol}`, { signal, timeout: 8000 });
  return typeof data?.price === 'number' && data.price > 0 ? data.price : null;
}

/** ECB (Frankfurter) son iki iş günü: döviz için günlük değişim hesaplanır. */
async function fetchFiatHistoryShort(signal) {
  const start = new Date();
  start.setDate(start.getDate() - 10);
  const data = await cachedJSON(`https://api.frankfurter.dev/v1/${isoDate(start)}..?from=USD&to=TRY,EUR,GBP,JPY,CHF`, {
    signal,
    ttl: FIAT_TTL,
  });
  const days = Object.keys(data?.rates || {}).sort();
  if (days.length < 2) return null;
  return { prev: data.rates[days[days.length - 2]], last: data.rates[days[days.length - 1]] };
}

/**
 * Tüm piyasa verisini tek nesnede toplar.
 * `rates`: 1 USD karşılığı birim (USD tabanlı). Kripto ve metaller de bu
 * biçime çevrilir (ör. rates.BTC = 1 / BTC_USD), böylece tek formülle
 * her şey birbirine dönüştürülebilir.
 */
export async function fetchMarketSnapshot({ signal } = {}) {
  const [fiat, crypto, gold, silver, fxHist] = await Promise.allSettled([
    fetchFiat(signal),
    fetchCrypto(signal),
    fetchMetal('XAU', signal),
    fetchMetal('XAG', signal),
    fetchFiatHistoryShort(signal),
  ]);

  if (fiat.status !== 'fulfilled') throw fiat.reason;

  const rates = { ...fiat.value };
  const changes = {};
  const c = crypto.status === 'fulfilled' ? crypto.value : {};

  const setAsset = (code, usdPrice, change24h) => {
    if (!usdPrice || usdPrice <= 0) return;
    rates[code] = 1 / usdPrice;
    if (typeof change24h === 'number') changes[code] = change24h;
  };

  setAsset('BTC', c.bitcoin?.usd, c.bitcoin?.usd_24h_change);
  setAsset('ETH', c.ethereum?.usd, c.ethereum?.usd_24h_change);
  setAsset('SOL', c.solana?.usd, c.solana?.usd_24h_change);

  const goldUsd = (gold.status === 'fulfilled' && gold.value) || c['tether-gold']?.usd || null;
  setAsset('XAU', goldUsd, c['tether-gold']?.usd_24h_change);
  if (goldUsd) {
    rates.GAU = TROY_OUNCE_GRAMS / goldUsd; // 1 USD kaç gram altın
    if (changes.XAU != null) changes.GAU = changes.XAU;
  }
  if (silver.status === 'fulfilled' && silver.value) setAsset('XAG', silver.value);

  // Döviz günlük değişimleri (USD karşısında)
  if (fxHist.status === 'fulfilled' && fxHist.value) {
    const { prev, last } = fxHist.value;
    for (const code of Object.keys(last)) {
      if (prev[code]) changes[`FX_${code}`] = ((last[code] - prev[code]) / prev[code]) * 100;
    }
  }

  return { rates, changes, updatedAt: Date.now() };
}

/**
 * Yeni veride eksik kalan varlıklar (ör. CoinGecko hız sınırına takıldıysa)
 * için son bilinen değer korunur; kur bandı boşalıp dolmaz.
 */
export function mergeSnapshots(previous, next) {
  if (!previous) return next;
  return {
    ...next,
    rates: { ...previous.rates, ...next.rates },
    changes: { ...previous.changes, ...next.changes },
  };
}

/* ------------------------------------------------------------------ */
/* Hazır kotasyonlar                                                   */
/* ------------------------------------------------------------------ */

/** "1 birim `base` kaç `quote`" */
export function cross(rates, base, quote) {
  if (!rates?.[base] || !rates?.[quote]) return null;
  return rates[quote] / rates[base];
}

/** İki USD-tabanlı değişimi çapraz kura çevirir. */
function crossChange(chBase, chQuote) {
  // rates[X] = 1 USD kaç X. baseFiyatı(quote cinsinden) = rates[quote] / rates[base]
  // Taraflardan birinin değişimi bilinmiyorsa "0%" göstermek yanıltıcı olur
  if (chBase == null || chQuote == null) return null;
  const b = 1 + chBase / 100;
  const q = 1 + chQuote / 100;
  return (q / b - 1) * 100;
}

/** Varlığın USD fiyatındaki % değişimi -> "1 USD kaç X" değişimine çevrilir. */
const inverse = (pct) => (pct == null ? null : (1 / (1 + pct / 100) - 1) * 100);

export function buildQuotes(snapshot) {
  if (!snapshot) return [];
  const { rates, changes } = snapshot;
  const fx = (code) => changes[`FX_${code}`];
  // USD tabanlı "birim değişimi" (rates[X] değişimi)
  const unitChange = {
    TRY: fx('TRY'),
    EUR: fx('EUR'),
    GBP: fx('GBP'),
    XAU: inverse(changes.XAU),
    GAU: inverse(changes.GAU),
    XAG: inverse(changes.XAG),
    BTC: inverse(changes.BTC),
    ETH: inverse(changes.ETH),
    USD: 0,
  };

  const q = (key, label, base, quote, opts = {}) => {
    const value = cross(rates, base, quote);
    if (value == null) return null;
    return { key, label, base, quote, value, change: crossChange(unitChange[base], unitChange[quote]), ...opts };
  };

  return [
    q('USDTRY', 'USD/TRY', 'USD', 'TRY', { unit: '₺' }),
    q('EURTRY', 'EUR/TRY', 'EUR', 'TRY', { unit: '₺' }),
    q('GBPTRY', 'GBP/TRY', 'GBP', 'TRY', { unit: '₺' }),
    q('GAUTRY', 'GRAM ALTIN', 'GAU', 'TRY', { unit: '₺' }),
    q('XAUUSD', 'ONS ALTIN', 'XAU', 'USD', { unit: '$' }),
    q('XAGUSD', 'GÜMÜŞ', 'XAG', 'USD', { unit: '$' }),
    q('BTCUSD', 'BITCOIN', 'BTC', 'USD', { unit: '$' }),
    q('ETHUSD', 'ETHEREUM', 'ETH', 'USD', { unit: '$' }),
    q('EURUSD', 'EUR/USD', 'EUR', 'USD', { unit: '$' }),
  ].filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* Geçmiş seriler (grafik)                                             */
/* ------------------------------------------------------------------ */

export const CHART_ASSETS = [
  { code: 'TRY', label: 'USD / TRY', kind: 'fx', invert: false },
  { code: 'EUR', label: 'EUR / USD', kind: 'fx', invert: true },
  { code: 'GBP', label: 'GBP / USD', kind: 'fx', invert: true },
  { code: 'JPY', label: 'USD / JPY', kind: 'fx', invert: false },
  { code: 'XAU', label: 'ONS ALTIN / USD', kind: 'coin', coinId: 'tether-gold' },
  { code: 'BTC', label: 'BTC / USD', kind: 'coin', coinId: 'bitcoin' },
  { code: 'ETH', label: 'ETH / USD', kind: 'coin', coinId: 'ethereum' },
];

export const RANGE_DAYS = (range, now = new Date()) => {
  if (range === '1W') return 7;
  if (range === '1M') return 30;
  if (range === '3M') return 90;
  if (range === 'YTD') return Math.max(14, Math.floor((now - new Date(now.getFullYear(), 0, 1)) / 86400000));
  if (range === '3Y') return 1095; // model eğitimi için uzun geçmiş (CoinGecko ücretsiz katmanda 365 günle sınırlı)
  return 365;
};

/**
 * Gerçek geçmiş veri döner: [{ t: ms, value }]. Veri alınamazsa hata fırlatır
 * (eski sürüm sessizce sahte rastgele veri üretiyordu).
 */
export async function fetchHistory(code, range, { signal } = {}) {
  const asset = CHART_ASSETS.find((a) => a.code === code);
  if (!asset) throw new Error('Bilinmeyen varlık');
  const days = RANGE_DAYS(range);

  if (asset.kind === 'coin') {
    const data = await cachedJSON(
      `https://api.coingecko.com/api/v3/coins/${asset.coinId}/market_chart?vs_currency=usd&days=${Math.min(days, 365)}&interval=daily`,
      { signal, ttl: 10 * 60_000, retries: 1, proxyFallback: true }
    );
    if (!Array.isArray(data?.prices) || data.prices.length < 2) throw new Error('Geçmiş veri yok');
    // Aynı güne düşen tekrarları ayıkla (son nokta "şimdi" olabilir)
    const byDay = new Map();
    for (const [t, price] of data.prices) byDay.set(isoDate(new Date(t)), { t, value: price });
    return [...byDay.values()];
  }

  const start = new Date();
  start.setDate(start.getDate() - days);
  const data = await cachedJSON(`https://api.frankfurter.dev/v1/${isoDate(start)}..?from=USD&to=${code}`, {
    signal,
    ttl: 30 * 60_000,
    proxyFallback: true,
  });
  const entries = Object.entries(data?.rates || {}).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length < 2) throw new Error('Geçmiş veri yok');
  return entries.map(([date, value]) => {
    const v = value[code];
    return { t: Date.parse(`${date}T12:00:00Z`), value: asset.invert ? 1 / v : v };
  });
}
