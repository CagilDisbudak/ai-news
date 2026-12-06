/**
 * Sohbet asistanının piyasa yanıtları: anlık kur, çeviri, genel görünüm ve
 * Finans sayfasındaki Monte Carlo modeliyle ileriye dönük olasılık aralığı.
 */
import { cross } from '../services/marketService';
import { monteCarloForecast, stepsForDays } from './forecast';
import { formatNumber, formatPercent, parseLocaleNumber } from './format';
import { has, hasWord } from './assistantEntities';
import { normalizeTr } from './text';

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Uzun ifadeler önce: "gram altın" tek başına "altın"dan önce yakalanmalı
const ASSET_ALIASES = [
  ['GAU', ['gram altin', 'gr altin', 'gram']],
  ['XAU', ['ons altin', 'ons']],
  ['XAG', ['gumus', 'silver']],
  ['GAU', ['altin', 'gold']],
  ['USD', ['dolar', 'usd', 'dollar']],
  ['EUR', ['euro', 'avro', 'eur']],
  ['GBP', ['sterlin', 'pound', 'gbp']],
  ['CHF', ['isvicre frangi', 'frank', 'chf']],
  ['JPY', ['yen', 'jpy']],
  ['BTC', ['bitcoin', 'btc']],
  ['ETH', ['ethereum', 'eth', 'ether']],
  ['TRY', ['tl', 'lira', 'try', 'turk lirasi']],
];

const ASSET_SUFFIX = '(?:[iu]|y[iu]|[iu]n|n[iu]n|[ae]|y[ae]|d[ae]|t[ae]|d[ae]n|t[ae]n|l[iu]k|l[ae]r|s[iu]|yl[ae]|l[ae]|c[iu])?';
const EXACT_ALIASES = new Set(['yen', 'ons', 'eth', 'ether', 'try', 'tl', 'eur', 'usd', 'gbp', 'chf', 'jpy', 'btc', 'gram', 'frank', 'pound']);

export const ASSET_NAMES = {
  USD: 'Dolar',
  EUR: 'Euro',
  GBP: 'Sterlin',
  CHF: 'İsviçre Frangı',
  JPY: 'Japon Yeni',
  TRY: 'TL',
  GAU: 'Gram altın',
  XAU: 'Ons altın',
  XAG: 'Ons gümüş',
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
};

export function detectAssets(rawText) {
  let q = ` ${normalizeTr(rawText.replace(/\$/g, ' dolar ').replace(/€/g, ' euro ').replace(/₺/g, ' tl ').replace(/£/g, ' sterlin '))} `;
  const found = [];
  for (const [code, aliases] of ASSET_ALIASES) {
    for (const alias of aliases) {
      // Kısa/çok anlamlı takma adlar tam kelime olmalı ("yen" -> "yeni"); diğerleri yalnızca
      // Türkçe çekim ekleriyle eşleşir ("doların", "altına" evet; "Altınordu", "Europa" hayır)
      const suffix = EXACT_ALIASES.has(alias) ? '' : ASSET_SUFFIX;
      const re = new RegExp(`\\s${escape(alias)}${suffix}(?=\\s)`);
      const m = re.exec(q);
      if (m) {
        found.push({ code, index: m.index });
        q = q.slice(0, m.index) + ' '.repeat(m[0].length) + q.slice(m.index + m[0].length);
        break;
      }
    }
  }
  const seen = new Set();
  return found
    .sort((a, b) => a.index - b.index)
    .map((f) => f.code)
    .filter((c) => (seen.has(c) ? false : seen.add(c)));
}

export function parseAmount(rawText) {
  // Çarpan yalnızca ayrı kelimeyse: "5 bin" evet, "5 kilo" hayır
  const m = rawText.match(/(\d[\d.,]*\d|\d)\s*(bin|milyon|k)?(?![a-zçğıöşü])/i);
  if (!m) return null;
  let n = parseLocaleNumber(m[1]);
  if (n == null) return null;
  const mult = (m[2] || '').toLowerCase();
  if (mult === 'bin' || mult === 'k') n *= 1000;
  if (mult === 'milyon') n *= 1_000_000;
  return Number.isFinite(n) ? n : null;
}

export function marketUnavailable() {
  return { text: 'Piyasa verilerine şu an ulaşamıyorum. Birkaç saniye sonra tekrar deneyin.', links: [{ label: 'Finans Merkezi →', href: '/finans' }] };
}

export function conversionReply(amount, from, to, market) {
  const rate = cross(market?.rates, from, to);
  if (rate == null) return marketUnavailable();
  const result = amount * rate;
  return {
    text: `**${formatNumber(amount, { maxDigits: 2, minDigits: 0 })} ${ASSET_NAMES[from] || from}** ≈ **${formatNumber(result, {
      maxDigits: result >= 100 ? 2 : 6,
    })} ${ASSET_NAMES[to] || to}**\n\nKur: 1 ${from} = ${formatNumber(rate, { maxDigits: rate >= 1 ? 4 : 8 })} ${to}`,
    links: [{ label: 'Dönüştürücüyü aç →', href: '/finans' }],
    suggestions: ['Euro kaç TL?', 'Gram altın ne kadar?', 'Dolar yükselir mi?'],
    context: { intent: 'conversion', amount, from, to },
  };
}

const QUOTE_FOR = { USD: 'USDTRY', EUR: 'EURTRY', GBP: 'GBPTRY', GAU: 'GAUTRY', XAU: 'XAUUSD', XAG: 'XAGUSD', BTC: 'BTCUSD', ETH: 'ETHUSD' };

function quoteLine(q) {
  const digits = q.value >= 1000 ? 0 : q.value >= 100 ? 2 : 4;
  const value = `${q.unit === '$' ? '$' : ''}${formatNumber(q.value, { maxDigits: digits, minDigits: Math.min(2, digits) })}${q.unit === '₺' ? ' ₺' : ''}`;
  const change = q.change == null ? '' : ` (${formatPercent(q.change)} ${q.change >= 0 ? '▲' : '▼'})`;
  return `• **${q.label}**: ${value}${change}`;
}

export function marketOverview(market) {
  if (!market?.quotes?.length) return marketUnavailable();
  return {
    text: `Piyasalarda son durum:\n${market.quotes.slice(0, 8).map(quoteLine).join('\n')}\n\nNot: Yatırım tavsiyesi değildir.`,
    links: [{ label: 'Grafikler ve analiz →', href: '/finans' }],
    suggestions: ['Dolar yükselir mi?', '1000 euro kaç TL?', 'Kripto haberleri'],
    context: { intent: 'overview' },
  };
}

export function priceReply(codes, market) {
  if (!market?.quoteMap || !Object.keys(market.quoteMap).length) return marketUnavailable();
  const lines = codes
    .map((c) => market.quoteMap[QUOTE_FOR[c]])
    .filter(Boolean)
    .map(quoteLine);
  if (!lines.length) return marketOverview(market);
  const extra = codes
    .filter((c) => c === 'BTC' || c === 'ETH')
    .map((c) => {
      const tl = cross(market.rates, c, 'TRY');
      return tl ? `• ${ASSET_NAMES[c]} ≈ ${formatNumber(tl, { maxDigits: 0 })} ₺` : null;
    })
    .filter(Boolean);
  const first = ASSET_NAMES[codes[0]] || codes[0];
  return {
    text: `Güncel piyasa verisi:\n${[...lines, ...extra].join('\n')}\n\nDöviz değişimleri günlük, kripto 24 saatliktir.`,
    links: [{ label: 'Finans Merkezi →', href: '/finans' }],
    suggestions: [`${first} yükselir mi?`, `100 ${first.toLowerCase()} kaç TL?`, 'Piyasalar nasıl?'],
    context: { intent: 'price', assets: codes },
  };
}

/* ------------------------------------------------------------------ */
/* İleriye dönük olasılık aralığı                                      */
/* ------------------------------------------------------------------ */

const TROY_OUNCE_GRAMS = 31.1034768;
const dayKey = (t) => new Date(t).toISOString().slice(0, 10);

/** İki seriyi aynı günlerde birleştirir: f(a, b) */
function combine(a, b, f) {
  const mb = new Map(b.map((p) => [dayKey(p.t), p.value]));
  return a.filter((p) => mb.has(dayKey(p.t))).map((p) => ({ t: p.t, value: f(p.value, mb.get(dayKey(p.t))) }));
}

const FORECAST_SERIES = {
  USD: { label: 'Dolar/TL', unit: '₺', kind: 'fx', load: (h) => h('TRY', '3Y') },
  EUR: { label: 'Euro/TL', unit: '₺', kind: 'fx', load: async (h) => combine(await h('EUR', '1Y'), await h('TRY', '1Y'), (eu, tr) => eu * tr) },
  GBP: { label: 'Sterlin/TL', unit: '₺', kind: 'fx', load: async (h) => combine(await h('GBP', '1Y'), await h('TRY', '1Y'), (gb, tr) => gb * tr) },
  GAU: { label: 'Gram altın', unit: '₺', kind: 'fx', load: async (h) => combine(await h('XAU', '1Y'), await h('TRY', '1Y'), (xau, tr) => (xau * tr) / TROY_OUNCE_GRAMS) },
  XAU: { label: 'Ons altın', unit: '$', kind: 'coin', load: (h) => h('XAU', '1Y') },
  BTC: { label: 'Bitcoin', unit: '$', kind: 'coin', load: (h) => h('BTC', '1Y') },
  ETH: { label: 'Ethereum', unit: '$', kind: 'coin', load: (h) => h('ETH', '1Y') },
};

/** "yarın", "gelecek hafta", "ay sonu", "3 ay", "yıl sonu" → gün sayısı (varsayılan 30) */
export function horizonDays(q, now = new Date()) {
  const n = q.match(/(\d+)\s*(gun|hafta|ay|yil)/);
  if (n) return Number(n[1]) * { gun: 1, hafta: 7, ay: 30, yil: 365 }[n[2]];
  if (hasWord(q, ['yarin', 'yarina'])) return 1;
  if (has(q, ['yil sonu', 'yilsonu', 'sene sonu', 'yilbasi'])) return Math.max(7, Math.ceil((new Date(now.getFullYear(), 11, 31) - now) / 86400000));
  if (has(q, ['ay sonu', 'ayin sonu'])) return Math.max(3, Math.ceil((new Date(now.getFullYear(), now.getMonth() + 1, 0) - now) / 86400000));
  if (has(q, ['hafta', 'haftaya'])) return 7;
  if (has(q, ['yil', 'sene'])) return 365;
  return 30;
}

const money = (v, unit) => (unit === '$' ? `$${formatNumber(v, { maxDigits: v >= 1000 ? 0 : 2, minDigits: v >= 1000 ? 0 : 2 })}` : `${formatNumber(v, { maxDigits: 2, minDigits: 2 })} ₺`);
const horizonText = (d) => (d === 1 ? 'yarın' : d === 7 ? '1 hafta' : d % 30 === 0 && d < 365 ? `${d / 30} ay` : d === 365 ? '1 yıl' : `${d} gün`);

export async function forecastReply(code, q, services) {
  const spec = FORECAST_SERIES[code];
  if (!spec) {
    return { text: `${ASSET_NAMES[code] || code} için tahmin modelim yok; dolar, euro, sterlin, altın, Bitcoin ve Ethereum için olasılık aralığı verebilirim.`, suggestions: ['Dolar yükselir mi?', 'Altın ne olur?'] };
  }
  const days = horizonDays(q);
  let fc;
  try {
    const values = (await spec.load((c, r) => services.history(c, r))).map((p) => p.value).filter(Number.isFinite);
    fc = monteCarloForecast(values, stepsForDays(days, spec.kind), { sims: 3000 });
    if (!fc) throw new Error('yetersiz veri');
  } catch {
    return { text: `${spec.label} için geçmiş veriye şu an ulaşamıyorum; tahmin aralığı hesaplanamadı.`, links: [{ label: 'Finans Merkezi →', href: '/finans' }] };
  }
  const change = (fc.median / fc.last - 1) * 100;
  const advice = has(q, ['almali', 'alinir', 'alayim', 'satmali', 'satayim', 'yatirim', 'mantikli']) ? 'Kişisel yatırım tavsiyesi veremem; ama modelin istatistiksel görünümü şöyle:\n' : '';
  const lean = fc.probUp >= 0.6 ? 'yukarı yönlü bir eğilim' : fc.probUp <= 0.4 ? 'aşağı yönlü bir eğilim' : 'belirgin bir yön yok';
  return {
    text:
      `${advice}**${spec.label}** — ${horizonText(days)} sonrası için model aralığı:\n` +
      `• Şu an: **${money(fc.last, spec.unit)}**\n` +
      `• Medyan beklenti: **${money(fc.median, spec.unit)}** (${change >= 0 ? '+' : ''}${change.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}%)\n` +
      `• %80 olasılık aralığı: ${money(fc.p10, spec.unit)} – ${money(fc.p90, spec.unit)}\n` +
      `• Yükselme olasılığı: **${fc.probUp > 0.99 ? '>%99' : fc.probUp < 0.01 ? '<%1' : `%${Math.round(fc.probUp * 100)}`}** (${lean})\n\n` +
      'Bu aralık geçmiş fiyat hareketlerinin oynaklığından Monte Carlo simülasyonuyla üretilir; haberleri ve politika kararlarını bilmez. Yatırım tavsiyesi değildir.',
    links: [{ label: 'Grafik ve ayrıntılı tahmin →', href: '/finans' }],
    suggestions: [days === 30 ? `${ASSET_NAMES[code]} yıl sonu ne olur?` : `${ASSET_NAMES[code]} 1 ay sonra ne olur?`, `${ASSET_NAMES[code]} ne kadar?`, 'Ekonomi haberleri'],
    context: { intent: 'forecast', assets: [code], days },
  };
}
