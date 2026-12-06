/**
 * Kural tabanlı, canlı veriye bağlı sohbet asistanı.
 * Statik bir sitede (GitHub Pages) API anahtarı saklanamayacağı için LLM yerine
 * niyet tespiti + uygulamanın kendi veri kaynakları (haberler, piyasa, ESPN,
 * Open-Meteo) kullanılır. `getReply` asenkrondur ve her zaman
 * { text, links, suggestions } döner.
 */
import { categoryLabel, CATEGORY_LABELS } from '../config/feeds';
import { cross } from '../services/marketService';
import {
  fetchKeepers, fetchLeaders, fetchPreviousStandings, fetchRemainingFixtures, fetchScoreboard, fetchSeasonResults, fetchStandings, LEAGUES, totalLeagueGames,
} from '../services/sportsService';
import { goldenBootOdds, simulateSeason, simulateSeasonWithModel } from './seasonSimulator';
import { blendPriors, fitRatings, priorsFromStandings } from './ratingModel';
import { DEFAULT_LOCATION, fetchWeather, readWeatherCache } from '../services/weatherService';
import { fetchJSON } from '../services/http';
import { findRelated, searchNews } from './news';
import { summarize, trendingTopics, STOPWORDS } from './summarize';
import { formatNumber, formatPercent, parseLocaleNumber, timeAgo } from './format';
import { normalizeTr, stripHtml } from './text';

export const QUICK_SUGGESTIONS = ['Son haberler', 'Dolar kaç TL?', 'Süper Lig puan durumu', 'Gündemde ne var?'];

/* ------------------------------------------------------------------ */
/* Eşleştirme yardımcıları                                             */
/* ------------------------------------------------------------------ */

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Kelime başında eşleşir (Türkçe ekler için): has('haberleri goster', ['haber']) -> true */
function has(q, phrases) {
  return phrases.some((p) => new RegExp(`(^|\\s)${escape(normalizeTr(p))}`).test(q));
}

/** Tam kelime eşleşmesi */
function hasWord(q, words) {
  return words.some((w) => new RegExp(`(^|\\s)${escape(normalizeTr(w))}(\\s|$)`).test(q));
}

/* ------------------------------------------------------------------ */
/* Haber yanıtları                                                     */
/* ------------------------------------------------------------------ */

function newsLink(item) {
  return {
    label: item.title,
    href: `/haber/${item.id}`,
    meta: `${item.sourceName} · ${categoryLabel(item.category)} · ${timeAgo(item.publishedAt)}`,
    image: item.image,
  };
}

function latestNews(news) {
  const items = news.slice(0, 5);
  if (!items.length) return { text: 'Şu an listelenecek haber bulunamadı. Lütfen biraz sonra tekrar deneyin.' };
  return { text: 'Gündemden son 5 haber:', links: items.map(newsLink), suggestions: ['Gündemde ne var?', 'Teknoloji haberleri', 'Dolar kaç TL?'] };
}

function categoryNews(news, category) {
  const items = news.filter((i) => i.category === category).slice(0, 4);
  const label = categoryLabel(category);
  if (!items.length) {
    return { text: `${label} kategorisinde şu an haber yok.`, links: [{ label: 'Ana sayfaya git', href: '/' }] };
  }
  return {
    text: `${label} kategorisinden öne çıkanlar:`,
    links: [...items.map(newsLink), { label: `Tüm ${label} haberleri →`, href: `/?kategori=${encodeURIComponent(category)}` }],
  };
}

function searchReply(news, term) {
  const results = searchNews(news, term).slice(0, 4);
  if (!results.length) {
    return {
      text: `“${term}” ile ilgili güncel bir haber bulamadım. Farklı bir anahtar kelime deneyebilirsiniz.`,
      suggestions: ['Son haberler', 'Gündemde ne var?'],
    };
  }
  return {
    text: `“${term}” için ${results.length} haber buldum:`,
    links: [...results.map(newsLink), { label: 'Tüm sonuçları gör →', href: `/?q=${encodeURIComponent(term)}` }],
  };
}

function trendingReply(news) {
  const topics = trendingTopics(news, 6);
  if (!topics.length) return latestNews(news);
  const lines = topics.map((t) => {
    const count = searchNews(news, t.label).length;
    return `• **${t.label}** — ${count} haber`;
  });
  return {
    text: `Şu an gündemde öne çıkan konular:\n${lines.join('\n')}`,
    links: topics.slice(0, 3).map((t) => ({ label: `#${t.label} haberleri →`, href: `/?q=${encodeURIComponent(t.label)}` })),
    suggestions: topics.slice(0, 3).map((t) => `${t.label} haberleri`),
  };
}

function statsReply(news) {
  if (!news.length) return { text: 'Henüz yüklenmiş haber yok.' };
  const counts = {};
  const sentiments = { positive: 0, negative: 0, neutral: 0 };
  const sources = new Set();
  for (const item of news) {
    counts[item.category] = (counts[item.category] || 0) + 1;
    sentiments[item.sentiment] = (sentiments[item.sentiment] || 0) + 1;
    sources.add(item.sourceName);
  }
  const lines = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([cat, n]) => `• ${categoryLabel(cat)}: ${n}`)
    .join('\n');
  const pct = (n) => Math.round((n / news.length) * 100);
  return {
    text:
      `Şu an **${news.length} haber** yüklü (${sources.size} kaynak).\n\nKategoriler:\n${lines}\n\n` +
      `Duygu dağılımı: %${pct(sentiments.positive)} pozitif · %${pct(sentiments.neutral)} nötr · %${pct(sentiments.negative)} negatif`,
    links: [{ label: 'Tüm haberlere git →', href: '/' }],
  };
}

function articleSummary(article) {
  const text = stripHtml(article.contentHtml || '') || article.summary || '';
  const points = summarize(text, { title: article.title, count: 3 });
  if (points.length >= 2) {
    return {
      text: `**${article.title}**\n\nÖne çıkan noktalar:\n${points.map((p) => `• ${p}`).join('\n')}`,
      suggestions: ['Benzer haberler', 'Son haberler'],
    };
  }
  return {
    text: `**${article.title}**\n\n${article.summary || 'Bu haber için kısa açıklama bulunamadı.'}\n\nKaynak: ${article.sourceName}`,
    suggestions: ['Benzer haberler', 'Son haberler'],
  };
}

function similarReply(news, article) {
  const related = findRelated(news, article, 4);
  if (!related.length) return categoryNews(news, article.category);
  return { text: 'Bu haberle ilgili olabilecek diğer haberler:', links: related.map(newsLink) };
}

/* ------------------------------------------------------------------ */
/* Piyasa                                                              */
/* ------------------------------------------------------------------ */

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

const ASSET_NAMES = {
  USD: 'Dolar', EUR: 'Euro', GBP: 'Sterlin', CHF: 'İsviçre Frangı', JPY: 'Japon Yeni', TRY: 'TL',
  GAU: 'Gram altın', XAU: 'Ons altın', XAG: 'Ons gümüş', BTC: 'Bitcoin', ETH: 'Ethereum',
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
        // Aynı bölgeyi tekrar eşleştirmemek için maskele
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

function parseAmount(rawText) {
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

function marketUnavailable() {
  return { text: 'Piyasa verilerine şu an ulaşamıyorum. Birkaç saniye sonra tekrar deneyin.', links: [{ label: 'Finans Merkezi →', href: '/finans' }] };
}

function conversionReply(amount, from, to, market) {
  const rate = cross(market?.rates, from, to);
  if (rate == null) return marketUnavailable();
  const result = amount * rate;
  return {
    text: `**${formatNumber(amount, { maxDigits: 2, minDigits: 0 })} ${ASSET_NAMES[from] || from}** ≈ **${formatNumber(result, {
      maxDigits: result >= 100 ? 2 : 6,
    })} ${ASSET_NAMES[to] || to}**\n\nKur: 1 ${from} = ${formatNumber(rate, { maxDigits: rate >= 1 ? 4 : 8 })} ${to}`,
    links: [{ label: 'Dönüştürücüyü aç →', href: '/finans' }],
    suggestions: ['Euro kaç TL?', 'Gram altın ne kadar?', 'Bitcoin kaç dolar?'],
  };
}

const QUOTE_FOR = { USD: 'USDTRY', EUR: 'EURTRY', GBP: 'GBPTRY', GAU: 'GAUTRY', XAU: 'XAUUSD', XAG: 'XAGUSD', BTC: 'BTCUSD', ETH: 'ETHUSD' };

function quoteLine(q) {
  const digits = q.value >= 1000 ? 0 : q.value >= 100 ? 2 : 4;
  const value = `${q.unit === '$' ? '$' : ''}${formatNumber(q.value, { maxDigits: digits, minDigits: Math.min(2, digits) })}${q.unit === '₺' ? ' ₺' : ''}`;
  const change = q.change == null ? '' : ` (${formatPercent(q.change)} ${q.change >= 0 ? '▲' : '▼'})`;
  return `• **${q.label}**: ${value}${change}`;
}

function priceReply(codes, market) {
  if (!market?.quoteMap || !Object.keys(market.quoteMap).length) return marketUnavailable();
  const lines = codes
    .map((c) => market.quoteMap[QUOTE_FOR[c]])
    .filter(Boolean)
    .map(quoteLine);
  if (!lines.length) return marketOverview(market);

  // Kripto için TL karşılığı da
  const extra = codes
    .filter((c) => c === 'BTC' || c === 'ETH')
    .map((c) => {
      const tl = cross(market.rates, c, 'TRY');
      return tl ? `• ${ASSET_NAMES[c]} ≈ ${formatNumber(tl, { maxDigits: 0 })} ₺` : null;
    })
    .filter(Boolean);

  return {
    text: `Güncel piyasa verisi:\n${[...lines, ...extra].join('\n')}\n\nDöviz değişimleri günlük, kripto 24 saatliktir.`,
    links: [{ label: 'Finans Merkezi →', href: '/finans' }],
    suggestions: ['100 dolar kaç TL?', 'Piyasalar nasıl?', 'Ekonomi haberleri'],
  };
}

function marketOverview(market) {
  if (!market?.quotes?.length) return marketUnavailable();
  return {
    text: `Piyasalarda son durum:\n${market.quotes.slice(0, 8).map(quoteLine).join('\n')}\n\nNot: Yatırım tavsiyesi değildir.`,
    links: [{ label: 'Grafikler ve analiz →', href: '/finans' }],
    suggestions: ['Gram altın ne kadar?', '1000 euro kaç TL?', 'Kripto haberleri'],
  };
}

/* ------------------------------------------------------------------ */
/* Hava durumu                                                         */
/* ------------------------------------------------------------------ */

const WEATHER_STOP = new Set(
  ['hava', 'havalar', 'durumu', 'durum', 'nasil', 'bugun', 'yarin', 'sicaklik', 'kac', 'derece', 'yagmur', 'yagacak', 'mi', 'mu', 'var', 'ne', 'icin', 'su', 'an', 'simdi', 'soguk', 'sicak', 'kar', 'hava durumu', 'hangi']
);

/** Şehir adayı: önce yazıldığı gibi ("Isparta", "Niğde"), sonra eki kırpılmış hali ("Ankarada" -> "Ankara"). */
function extractCityCandidates(rawText) {
  const words = rawText
    .split(/[\s,?!.]+/)
    .map((w) => w.replace(/['’].*$/, ''))
    .filter(Boolean);
  for (const w of words) {
    const n = normalizeTr(w);
    if (n.length >= 3 && !WEATHER_STOP.has(n) && !STOPWORDS.has(n) && !/\d/.test(n)) {
      const stripped = w.replace(/(daki|deki|da|de|ta|te)$/i, (m) => (w.length - m.length >= 3 ? '' : m));
      return stripped !== w ? [w, stripped] : [w];
    }
  }
  return [];
}

async function weatherReply(rawText, services) {
  try {
    let location = null;
    for (const candidate of extractCityCandidates(rawText)) {
      location = await services.geocode(candidate);
      if (location) break;
    }
    const w = location ? await services.weather(location) : readWeatherCache() || (await services.weather(DEFAULT_LOCATION));
    return {
      text:
        `**${w.city}** için hava durumu:\n• ${w.desc}, **${w.temp}°C** (hissedilen ${w.feelsLike}°C)\n` +
        `• Bugün en yüksek ${w.max}°, en düşük ${w.min}°\n• Rüzgâr ${w.wind} km/s · Nem %${w.humidity}`,
      suggestions: ['İzmir hava durumu', 'Ankara hava durumu', 'Son haberler'],
    };
  } catch {
    return { text: 'Hava durumu servisine şu an ulaşamıyorum. Lütfen biraz sonra tekrar deneyin.' };
  }
}

async function geocode(city) {
  const data = await fetchJSON(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=tr&format=json`,
    { timeout: 6000 }
  );
  const r = data?.results?.[0];
  return r ? { lat: r.latitude, lon: r.longitude, city: r.name } : null;
}

/* ------------------------------------------------------------------ */
/* Spor                                                                */
/* ------------------------------------------------------------------ */

const LEAGUE_ALIASES = [
  ['uefa.champions', ['sampiyonlar ligi', 'champions league', 'sampiyonlar']],
  ['uefa.europa.conf', ['konferans ligi', 'konferans']],
  ['uefa.europa', ['avrupa ligi', 'europa']],
  ['eng.1', ['premier', 'ingiltere', 'ingiliz']],
  ['esp.1', ['la liga', 'laliga', 'ispanya']],
  ['ger.1', ['bundesliga', 'almanya']],
  ['ita.1', ['serie a', 'italya']],
  ['fra.1', ['ligue 1', 'fransa']],
  ['tur.1', ['super lig', 'superlig', 'turkiye']],
];

const TEAM_ALIASES = {
  galatasaray: ['galatasaray', 'gs', 'cimbom'],
  fenerbahce: ['fenerbahce', 'fb', 'fener'],
  besiktas: ['besiktas', 'bjk', 'kartal'],
  trabzonspor: ['trabzonspor', 'trabzon', 'ts'],
};

function detectLeague(q) {
  for (const [id, aliases] of LEAGUE_ALIASES) if (has(q, aliases)) return id;
  return null;
}

function detectTeam(q) {
  for (const [team, aliases] of Object.entries(TEAM_ALIASES)) if (hasWord(q, aliases) || has(q, [aliases[0]])) return team;
  return null;
}

function matchLine(m) {
  const time = new Date(m.date).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  if (m.state === 'pre') return `• ${time} — ${m.home.name} - ${m.away.name}`;
  const status = m.state === 'in' ? `🔴 ${m.clock || 'Canlı'}` : m.statusLabel || 'MS';
  return `• ${m.home.name} **${m.home.score}-${m.away.score}** ${m.away.name} (${status})`;
}

async function scoresReply(q, services) {
  const leagueId = detectLeague(q) || 'tur.1';
  const league = LEAGUES.find((l) => l.id === leagueId);
  const team = detectTeam(q);
  try {
    let events = await services.scoreboard(leagueId, new Date());
    if (team) {
      events = events.filter((e) => normalizeTr(`${e.home.fullName} ${e.away.fullName}`).includes(team));
      if (!events.length) {
        // Önümüzdeki günlerde maçı var mı?
        for (let d = 1; d <= 6 && !events.length; d++) {
          const date = new Date();
          date.setDate(date.getDate() + d);
          events = (await services.scoreboard(leagueId, date)).filter((e) => normalizeTr(`${e.home.fullName} ${e.away.fullName}`).includes(team));
        }
        if (events.length) {
          const m = events[0];
          const when = new Date(m.date).toLocaleString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
          return {
            text: `Bugün maç yok. Sıradaki maç: **${m.home.name} - ${m.away.name}**, ${when}.`,
            links: [{ label: 'Spor Merkezi →', href: '/spor' }],
            suggestions: ['Süper Lig puan durumu', 'Spor haberleri'],
          };
        }
      }
    }
    if (!events.length) {
      return {
        text: `Bugün ${league.name} kapsamında maç görünmüyor.`,
        links: [{ label: 'Diğer günlere göz at →', href: `/spor${leagueId === 'tur.1' ? '' : `?lig=${leagueId}`}` }],
        suggestions: [`${league.name} puan durumu`, 'Şampiyonlar Ligi maçları', 'Spor haberleri'],
      };
    }
    const live = events.filter((e) => e.state === 'in').length;
    return {
      text: `${league.flag} **${league.name}** — bugün${live ? ` (${live} canlı maç)` : ''}:\n${events.slice(0, 8).map(matchLine).join('\n')}`,
      links: [{ label: 'Canlı skorlar ve AI tahmin →', href: `/spor${leagueId === 'tur.1' ? '' : `?lig=${leagueId}`}` }],
      suggestions: [`${league.name} puan durumu`, 'Spor haberleri'],
    };
  } catch {
    return { text: 'Skor servisine şu an ulaşamıyorum.', links: [{ label: 'Spor Merkezi →', href: '/spor' }] };
  }
}

const pctText = (p) => (p > 0 && p < 0.005 ? '<%1' : p > 0.995 ? '>%99' : `%${Math.round(p * 100)}`);
const leagueLink = (leagueId, tab) => `/spor?${new URLSearchParams({ ...(leagueId === 'tur.1' ? {} : { lig: leagueId }), ...(tab ? { sekme: tab } : {}) })}`;

async function leadersReply(q, services, kind) {
  const leagueId = detectLeague(q) || 'tur.1';
  const league = LEAGUES.find((l) => l.id === leagueId);
  try {
    const [{ goals, assists }, standings] = await Promise.all([services.leaders(leagueId), services.standings(leagueId).catch(() => ({ rows: [] }))]);
    const key = kind === 'assists' ? 'assists' : 'goals';
    const list = [...(key === 'goals' ? goals : assists)].sort((a, b) => b[key] - a[key] || a.appearances - b.appearances);
    if (!list.length) throw new Error('boş');
    const total = totalLeagueGames(leagueId, standings.rows.length);
    const info = (id) => {
      const r = standings.rows.find((x) => String(x.teamId) === String(id));
      return r ? { played: r.played, remaining: Math.max(0, total - r.played) } : null;
    };
    const odds = standings.rows.length ? goldenBootOdds(list, info, { key, sims: 3000 }) : {};
    const unit = key === 'goals' ? 'gol' : 'asist';
    const lines = list.slice(0, 5).map((p, i) => `${i + 1}. **${p.name}** (${p.team.name}) — ${p[key]} ${unit}, ${p.appearances} maç${odds[p.id] ? ` · krallık ${pctText(odds[p.id])}` : ''}`);
    return {
      text: `${league.flag} **${league.name}** ${key === 'goals' ? 'gol' : 'asist'} krallığı:\n${lines.join('\n')}`,
      links: list.slice(0, 3).map((p) => ({ label: `${p.name} istatistikleri →`, href: `/spor/oyuncu/${leagueId}/${p.id}` })),
      suggestions: [key === 'goals' ? `${league.name} asist krallığı` : `${league.name} gol krallığı`, `${league.name} şampiyon kim olur?`, 'En iyi kaleciler'],
    };
  } catch {
    return { text: 'Oyuncu istatistiklerine şu an ulaşamıyorum.', links: [{ label: 'Spor Merkezi →', href: '/spor' }] };
  }
}

async function keepersReply(q, services) {
  const leagueId = detectLeague(q) || 'tur.1';
  const league = LEAGUES.find((l) => l.id === leagueId);
  try {
    const keepers = (await services.keepers(leagueId)).sort((a, b) => b.saves - a.saves).slice(0, 5);
    if (!keepers.length) throw new Error('boş');
    const lines = keepers.map(
      (k, i) => `${i + 1}. **${k.name}** — ${k.saves} kurtarış, ${k.cleanSheets} maçta gol yemedi${k.savePct != null ? `, kurtarış oranı %${Math.round(k.savePct * 100)}` : ''}`
    );
    return {
      text: `${league.flag} **${league.name}** kaleci istatistikleri:\n${lines.join('\n')}`,
      links: [{ label: 'Tüm oyuncu istatistikleri →', href: leagueLink(leagueId, 'oyuncular') }],
      suggestions: [`${league.name} gol krallığı`, `${league.name} puan durumu`],
    };
  } catch {
    return { text: 'Kaleci istatistiklerine şu an ulaşamıyorum.', links: [{ label: 'Spor Merkezi →', href: '/spor' }] };
  }
}

async function seasonReply(q, services) {
  const leagueId = detectLeague(q) || 'tur.1';
  const league = LEAGUES.find((l) => l.id === leagueId);
  try {
    const [{ rows }, fixtures] = await Promise.all([services.standings(leagueId), services.fixtures(leagueId)]);
    if (!rows.length) throw new Error('boş');
    // Maç bazlı takım modeli (varsa); yoksa puan durumu modeli
    let ratings = null;
    if (services.results) {
      try {
        const [results, prev] = await Promise.all([services.results(leagueId), services.previousStandings ? services.previousStandings(leagueId).catch(() => [[], []]) : [[], []]]);
        if (results?.length) {
          const priors = blendPriors(priorsFromStandings(prev?.[0] || []), priorsFromStandings(prev?.[1] || []));
          ratings = fitRatings(results, { priors, teamIds: rows.map((r) => r.teamId) });
        }
      } catch {
        ratings = null;
      }
    }
    const totalGames = totalLeagueGames(leagueId, rows.length);
    const sim = ratings
      ? simulateSeasonWithModel({ rows, fixtures, ratings, totalGames, sims: 2000 })
      : simulateSeason({ rows, fixtures, totalGames, sims: 2000 });
    const title = [...sim.teams].sort((a, b) => b.title - a.title).slice(0, 3);
    const lines = title.map((t) => `• **${t.name}** — şampiyonluk ${pctText(t.title)} (tahmini ${Math.round(t.expPoints)} puan)`);
    let text = `${league.flag} **${league.name}** sezon sonu tahmini (${sim.sims.toLocaleString('tr-TR')} simülasyon):\n${lines.join('\n')}`;
    if (league.domestic) {
      const releg = [...sim.teams].sort((a, b) => b.relegation - a.relegation).slice(0, 3);
      text += `\n\nKüme düşme riski en yüksek: ${releg.map((t) => `${t.name} ${pctText(t.relegation)}`).join(', ')}`;
    }
    return {
      text,
      links: [{ label: 'Tüm tahmin tablosu →', href: leagueLink(leagueId, 'tahmin') }],
      suggestions: [`${league.name} gol krallığı`, `${league.name} puan durumu`, 'Premier Lig şampiyon kim olur?'],
    };
  } catch {
    return { text: 'Sezon tahmini için verilere şu an ulaşamıyorum.', links: [{ label: 'Spor Merkezi →', href: '/spor' }] };
  }
}

async function standingsReply(q, services) {
  const leagueId = detectLeague(q) || 'tur.1';
  const league = LEAGUES.find((l) => l.id === leagueId);
  try {
    const { rows } = await services.standings(leagueId);
    if (!rows.length) throw new Error('boş');
    const lines = rows.slice(0, 6).map((r) => `${r.rank}. **${r.name}** — ${r.points} puan (${r.played} maç, ${r.gd > 0 ? '+' : ''}${r.gd})`);
    return {
      text: `${league.flag} **${league.name}** puan durumu (ilk 6):\n${lines.join('\n')}`,
      links: [{ label: 'Tüm tablo →', href: `/spor${leagueId === 'tur.1' ? '' : `?lig=${leagueId}`}` }],
      suggestions: [`${league.name} maçları`, 'Premier Lig puan durumu'],
    };
  } catch {
    return { text: `${league.name} puan durumuna şu an ulaşamıyorum.`, links: [{ label: 'Spor Merkezi →', href: '/spor' }] };
  }
}

/* ------------------------------------------------------------------ */
/* Yardım                                                              */
/* ------------------------------------------------------------------ */

function greeting() {
  return {
    text: 'Merhaba! Ben **The AI News** asistanıyım. Haber arayabilir, özet alabilir; canlı kurları, hava durumunu ve maç skorlarını sorabilirsiniz.',
    suggestions: QUICK_SUGGESTIONS,
  };
}

function featuresHelp() {
  return {
    text:
      'Neler yapabilirim?\n' +
      '• **Haber**: "son haberler", "teknoloji haberleri", "Bitcoin hakkında"\n' +
      '• **Özet**: bir haberdeyken "özetle" veya "benzer haberler"\n' +
      '• **Piyasa**: "dolar kaç TL", "250 euro kaç lira", "gram altın"\n' +
      '• **Spor**: "Süper Lig puan durumu", "Galatasaray maçı ne zaman", "gol krallığı", "şampiyon kim olur?"\n' +
      '• **Hava**: "Ankara hava durumu"\n\n' +
      'Sitede ayrıca Clickbait Kalkanı, Sakin Mod, sesli dinleme, çeviri ve haber kaydetme özellikleri var.',
    suggestions: QUICK_SUGGESTIONS,
  };
}

function fallback() {
  return {
    text: 'Bunu tam anlayamadım. Haber konusu, kur, hava durumu veya maç skoru sorabilirsiniz.',
    suggestions: ['Neler yapabilirsin?', ...QUICK_SUGGESTIONS.slice(0, 3)],
  };
}

export function getWelcomeMessage(pathname = '/', currentArticle = null) {
  const base = greeting();
  if (currentArticle) {
    return { ...base, text: `${base.text}\n\nŞu an bir haber okuyorsunuz; isterseniz özetleyebilirim.`, suggestions: ['Bu haberi özetle', 'Benzer haberler', 'Son haberler'] };
  }
  if (pathname === '/finans') return { ...base, suggestions: ['Piyasalar nasıl?', '100 dolar kaç TL?', 'Gram altın ne kadar?'] };
  if (pathname === '/spor') return { ...base, suggestions: ['Süper Lig puan durumu', 'Bugünkü maçlar', 'Şampiyonlar Ligi maçları'] };
  return base;
}

function extractSearchTerm(q) {
  const patterns = [/(.+?)\s+hakkinda/, /(.+?)\s+ile ilgili/, /haber(?:i|leri)?\s+ara\s+(.+)/, /^ara\s+(.+)/, /(.+?)\s+haber/, /(.+?)\s+nedir/, /(.+?)\s+ne oldu/];
  const skip = new Set(['son', 'gundem', 'bugun', 'bu', 'yeni', 'guncel', 'tum', 'butun', 'en son']);
  for (const re of patterns) {
    const m = q.match(re);
    const term = m?.[1]?.trim();
    if (term && term.length >= 2 && !skip.has(term)) return term;
  }
  return null;
}

const DEFAULT_SERVICES = {
  scoreboard: (league, date) => fetchScoreboard(league, date),
  standings: (league) => fetchStandings(league),
  leaders: (league) => fetchLeaders(league),
  keepers: (league) => fetchKeepers(league, { limit: 8 }),
  fixtures: (league) => fetchRemainingFixtures(league),
  results: (league) => fetchSeasonResults(league),
  previousStandings: (league) => fetchPreviousStandings(league),
  weather: (loc) => fetchWeather(loc),
  geocode,
};

/* ------------------------------------------------------------------ */
/* Ana fonksiyon                                                       */
/* ------------------------------------------------------------------ */

export async function getReply(rawText, ctx = {}) {
  const { news = [], loading = false, currentArticle = null, market = null, bookmarks = [] } = ctx;
  const services = { ...DEFAULT_SERVICES, ...(ctx.services || {}) };
  const q = normalizeTr(rawText);
  if (!q) return fallback();

  // "tsk" argosu yalnızca tek başına teşekkürdür ("TSK operasyonu" değil)
  if (has(q, ['tesekkur']) || hasWord(q, ['sagol', 'sag ol', 'eyvallah', 'thanks', 'sagolun']) || /^(tsk|tskler|tsk ederim|tsm)$/.test(q)) {
    return { text: 'Rica ederim! Başka bir konuda yardımcı olabilirim.', suggestions: QUICK_SUGGESTIONS };
  }
  if (hasWord(q, ['merhaba', 'selam', 'slm', 'hey', 'gunaydin', 'iyi aksamlar', 'hi', 'hello']) && q.split(' ').length <= 3) {
    return greeting();
  }
  const wordCount = q.split(' ').length;
  if (
    has(q, ['neler yapabilir', 'ne yapabilir', 'nasil kullan']) ||
    hasWord(q, ['ozellik', 'ozellikler', 'ozelliklerin', 'komut', 'komutlar']) ||
    (hasWord(q, ['yardim', 'yardim et', 'yardimci ol']) && wordCount <= 3)
  ) {
    return featuresHelp();
  }

  // Okunan haber bağlamı
  if (currentArticle && has(q, ['ozet', 'bu haber', 'ne anlatiyor', 'kisaca', 'acikla', 'tldr'])) return articleSummary(currentArticle);
  if (currentArticle && has(q, ['benzer', 'ilgili haber', 'buna benzer', 'baska haber'])) return similarReply(news, currentArticle);

  // Hava durumu ve spor, para birimi tespitinden ÖNCE: "sıfırın altında" altın fiyatı sorusu değildir
  if (has(q, ['hava durumu', 'hava nasil', 'sicaklik', 'yagmur', 'derece']) || hasWord(q, ['hava'])) {
    return weatherReply(rawText, services);
  }
  if (has(q, ['gol kral', 'golcu', 'en cok gol', 'gol siralama'])) return leadersReply(q, services, 'goals');
  if (has(q, ['asist kral', 'en cok asist', 'asist siralama'])) return leadersReply(q, services, 'assists');
  if (has(q, ['kaleci', 'en cok kurtaris', 'kurtaris'])) return keepersReply(q, services);
  if (has(q, ['sampiyon kim', 'kim sampiyon', 'sampiyon olur', 'sampiyonluk ihtimal', 'sampiyonluk sans', 'sezon sonu', 'kume duser', 'kim duser', 'kume dusme'])) {
    return seasonReply(q, services);
  }
  const asksStandings =
    has(q, ['puan durumu', 'puan tablosu', 'lig tablosu']) ||
    // "sıralama/lider/zirve" yalnızca lig bağlamında: "NATO zirvesi" puan durumu sorusu değildir
    (has(q, ['siralama', 'lider', 'zirve']) && (detectLeague(q) || has(q, ['lig', 'takim'])));
  if (asksStandings) return standingsReply(q, services);
  const asksMatch = has(q, ['skor', 'canli skor', 'canli mac', 'fikstur', 'maclar']) || hasWord(q, ['mac', 'maci', 'macin', 'macta', 'maclari']);
  if (asksMatch && !has(q, ['haber'])) return scoresReply(q, services);
  if (detectTeam(q) && !has(q, ['haber'])) return scoresReply(q, services);

  // Piyasa: dönüştürme ve fiyat
  const assets = detectAssets(rawText);
  const amount = parseAmount(rawText);
  if (assets.length && amount != null && !has(q, ['haber'])) {
    const from = assets[0];
    const to = assets[1] || (from === 'TRY' ? 'USD' : 'TRY');
    return conversionReply(amount, from, to, market);
  }
  if (has(q, ['piyasa', 'kurlar', 'borsa nasil', 'doviz'])) {
    if (has(q, ['haber'])) return categoryNews(news, 'ekonomi');
    return marketOverview(market);
  }
  if (assets.length && !(assets.length === 1 && assets[0] === 'TRY') && !has(q, ['haber'])) {
    return priceReply(assets.filter((a) => a !== 'TRY'), market);
  }

  if (loading && !news.length) return { text: 'Haberler hâlâ yükleniyor, birkaç saniye sonra tekrar sorabilirsiniz.' };

  if (has(q, ['kaydet', 'kayitli', 'kaydettigim', 'favori'])) {
    if (!bookmarks.length) return { text: 'Henüz kaydettiğiniz haber yok. Kartlardaki yer imi simgesiyle kaydedebilirsiniz.' };
    return { text: `Kaydettiğiniz son ${Math.min(4, bookmarks.length)} haber:`, links: [...bookmarks.slice(0, 4).map(newsLink), { label: 'Tüm kaydedilenler →', href: '/kaydedilenler' }] };
  }
  if (has(q, ['gundemde ne', 'gundem ne', 'trend', 'gundemdeki', 'en cok konusulan', 'populer'])) return trendingReply(news);
  if (has(q, ['kac haber', 'istatistik', 'dagilim', 'kac tane', 'toplam haber'])) return statsReply(news);
  if (has(q, ['son haber', 'son dakika', 'manset', 'en son', 'guncel', 'neler oluyor', 'ne oldu bugun']) || hasWord(q, ['gundem', 'haberler'])) {
    return latestNews(news);
  }

  // Kategori
  const categoryAliases = {
    gündem: ['turkiye', 'gundem'],
    dünya: ['dunya', 'uluslararasi', 'bbc'],
    ekonomi: ['ekonomi', 'finans haber', 'bloomberg'],
    teknoloji: ['teknoloji', 'tech', 'yapay zeka haber'],
    donanım: ['donanim', 'hardware'],
    spor: ['spor', 'futbol'],
    bilim: ['bilim', 'uzay', 'nasa'],
    kripto: ['kripto', 'coin'],
  };
  for (const [cat, aliases] of Object.entries(categoryAliases)) {
    if (CATEGORY_LABELS[cat] && has(q, aliases)) return categoryNews(news, cat);
  }

  if (has(q, ['kimsin', 'sen kim', 'bu site', 'the ai news'])) {
    return {
      text: 'The AI News; NTV, BBC Türkçe, Bloomberg HT, Webrazzi, NASA ve daha birçok kaynaktan haber toplayan, yapay zeka destekli editoryal bir haber portalı. Ben de sitenin asistanıyım.',
      suggestions: ['Neler yapabilirsin?', 'Son haberler'],
    };
  }

  // Serbest arama
  const term = extractSearchTerm(q);
  if (term) return searchReply(news, term);

  const words = q.split(' ').filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  if (words.length) {
    const phraseHits = searchNews(news, words.join(' '));
    if (phraseHits.length) return searchReply(news, words.join(' '));
    for (const w of words) {
      if (searchNews(news, w).length) return searchReply(news, w);
    }
  }

  return fallback();
}
