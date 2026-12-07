/**
 * Canlı veriye bağlı sohbet asistanı (yönlendirici).
 *
 * Statik bir sitede (GitHub Pages) API anahtarı saklanamadığı için LLM yerine
 * niyet + varlık tespiti (takım, lig, oyuncu, tarih, para birimi, şehir) yapılır
 * ve yanıt uygulamanın kendi veri kaynaklarından üretilir: haberler, piyasa,
 * ESPN, Open-Meteo, USGS deprem kataloğu ve Türkçe Vikipedi.
 *
 * `getReply` her zaman { text, links, suggestions, context } döner. `context`
 * bir sonraki soruya `ctx.previous` olarak verilirse takip soruları anlaşılır
 * ("Süper Lig puan durumu" → "peki ya Premier Lig?").
 */
import { categoryLabel, CATEGORY_LABELS } from '../config/feeds';
import {
  fetchKeepers,
  fetchLeaders,
  fetchPreviousStandings,
  fetchRemainingFixtures,
  fetchScoreboard,
  fetchSeasonResults,
  fetchMatchSummary,
  fetchStandings,
  fetchTeamSchedule,
} from '../services/sportsService';
import { fetchHistory } from '../services/marketService';
import { DEFAULT_LOCATION, fetchForecast, fetchWeather, readWeatherCache } from '../services/weatherService';
import { fetchEarthquakes, searchWikipedia } from '../services/knowledgeService';
import { fetchJSON } from '../services/http';
import { findRelated, searchNews } from './news';
import { summarize, trendingTopics, STOPWORDS } from './summarize';
import { timeAgo } from './format';
import { normalizeTr, splitSentences, stripHtml, truncate } from './text';
import { detectDay, detectLeague, detectPlayer, detectTeams, has, hasWord, mentionsKnownTeam, searchTerms, wikiQuery } from './assistantEntities';
import { conversionReply, detectAssets, forecastReply, marketOverview, parseAmount, priceReply } from './assistantMarket';
import {
  derbiesReply,
  headToHeadReply,
  keepersReply,
  leadersReply,
  leagueScoresReply,
  loadPlayerIndex,
  loadTeamIndex,
  playerReply,
  predictionReply,
  seasonReply,
  standingsReply,
  teamMatchesReply,
  teamStandingReply,
} from './assistantSports';

export { detectAssets };
export const QUICK_SUGGESTIONS = ['Gündemin özeti', 'Dolar kaç TL?', 'Bugünkü maçlar', 'Galatasaray kaçıncı sırada?'];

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
  return { text: 'Gündemden son 5 haber:', links: items.map(newsLink), suggestions: ['Gündemin özeti', 'Gündemde ne var?', 'Teknoloji haberleri'], context: { intent: 'latest' } };
}

function categoryNews(news, category) {
  const items = news.filter((i) => i.category === category).slice(0, 4);
  const label = categoryLabel(category);
  if (!items.length) return { text: `${label} kategorisinde şu an haber yok.`, links: [{ label: 'Ana sayfaya git', href: '/' }] };
  return {
    text: `${label} kategorisinden öne çıkanlar:`,
    links: [...items.map(newsLink), { label: `Tüm ${label} haberleri →`, href: `/?kategori=${encodeURIComponent(category)}` }],
    suggestions: ['Gündemin özeti', 'Son haberler'],
    context: { intent: 'category', category },
  };
}

/**
 * Terimlerin hepsiyle arar. Sonuç yoksa yalnızca özel isimlerle (büyük harfle
 * yazılmış kelimeler) tek tek dener: "Trump Putin görüşmesi" → "Trump"; ama
 * "kartal kazandı mı" → "kazandı" geçen rastgele haberler değil.
 */
function findNews(news, terms, rawText = '') {
  if (!terms.length) return { results: [], term: '' };
  const all = searchNews(news, terms.join(' '));
  if (all.length) return { results: all, term: '' };
  const names = (rawText.match(/\p{Lu}[\p{L}]+/gu) || []).map((w) => w.replace(/['’].*$/, '')).filter((w) => w.length >= 3);
  for (const name of names) {
    const t = normalizeTr(name);
    const r = searchNews(news, t.length >= 6 ? t.slice(0, Math.max(5, t.length - 3)) : t);
    if (r.length) return { results: r, term: name };
  }
  return { results: [], term: '' };
}

function searchReply(news, terms, label, rawText = label || '') {
  const { results, term } = findNews(news, terms, rawText);
  const shown = term || label || terms.join(' ');
  if (!results.length) {
    return {
      text: `“${shown}” ile ilgili güncel bir haber bulamadım. Farklı bir anahtar kelime deneyebilirsiniz.`,
      suggestions: ['Son haberler', 'Gündemde ne var?'],
      context: { intent: 'search', terms },
    };
  }
  const top = results.slice(0, 4);
  return {
    text: `“${shown}” için ${results.length} haber buldum${results.length > 4 ? ', en yenileri:' : ':'}`,
    links: [...top.map(newsLink), ...(results.length > 4 ? [{ label: 'Tüm sonuçları gör →', href: `/?q=${encodeURIComponent(shown)}` }] : [])],
    suggestions: ['Gündemin özeti', 'Son haberler'],
    context: { intent: 'search', terms },
  };
}

const firstSentence = (item) => {
  const s = splitSentences(stripHtml(item.summary || ''))[0] || '';
  return s && normalizeTr(s) !== normalizeTr(item.title) ? truncate(s, 150) : '';
};

/** Günün özeti: farklı kategorilerden en yeni başlıklar + birer cümle */
function briefingReply(news) {
  if (!news.length) return latestNews(news);
  const picked = [];
  const seen = new Set();
  for (const item of news) {
    if (seen.has(item.category)) continue;
    seen.add(item.category);
    picked.push(item);
    if (picked.length === 5) break;
  }
  const lines = picked.map((i) => {
    const s = firstSentence(i);
    return `• **${categoryLabel(i.category)}:** ${i.title}${s ? ` — ${s}` : ''}`;
  });
  const topics = trendingTopics(news, 4).map((t) => t.label);
  return {
    text: `Gündemin özeti:\n${lines.join('\n')}${topics.length ? `\n\nÖne çıkan konular: ${topics.join(', ')}` : ''}`,
    links: picked.slice(0, 3).map(newsLink),
    suggestions: topics.slice(0, 2).map((t) => `${t} haberleri`).concat('Dolar kaç TL?'),
    context: { intent: 'briefing' },
  };
}

function trendingReply(news) {
  const topics = trendingTopics(news, 6);
  if (!topics.length) return latestNews(news);
  const lines = topics.map((t) => `• **${t.label}** — ${searchNews(news, t.label).length} haber`);
  return {
    text: `Şu an gündemde öne çıkan konular:\n${lines.join('\n')}`,
    links: topics.slice(0, 3).map((t) => ({ label: `#${t.label} haberleri →`, href: `/?q=${encodeURIComponent(t.label)}` })),
    suggestions: topics.slice(0, 3).map((t) => `${t.label} haberleri`),
    context: { intent: 'trending' },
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
    return { text: `**${article.title}**\n\nÖne çıkan noktalar:\n${points.map((p) => `• ${p}`).join('\n')}`, suggestions: ['Benzer haberler', 'Son haberler'] };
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

const CATEGORY_ALIASES = {
  gündem: ['turkiye gundemi', 'gundem haber', 'turkiye haber'],
  dünya: ['dunya', 'uluslararasi', 'dis haber'],
  ekonomi: ['ekonomi', 'finans haber', 'borsa haber'],
  teknoloji: ['teknoloji', 'tech'],
  donanım: ['donanim', 'hardware'],
  spor: ['spor', 'futbol'],
  bilim: ['bilim', 'uzay', 'nasa'],
  kripto: ['kripto', 'coin'],
  otomotiv: ['otomotiv', 'otomobil', 'araba haber'],
};

function detectCategory(q) {
  for (const [cat, aliases] of Object.entries(CATEGORY_ALIASES)) if (CATEGORY_LABELS[cat] && has(q, aliases)) return cat;
  return null;
}

const CATEGORY_WORDS = new Set(Object.values(CATEGORY_ALIASES).flat().flatMap((a) => normalizeTr(a).split(' ')));

/* ------------------------------------------------------------------ */
/* Hava durumu                                                         */
/* ------------------------------------------------------------------ */

const WEATHER_STOP = new Set(
  `hava havalar havasi durumu durum nasil nasildir bugun yarin yarinki obur gun hafta sonu haftasonu sicaklik kac derece yagmur yagacak yagar
  yagis yagisli mi mu var ne icin su an simdi soguk sicak kar karli firtina ruzgar ruzgarli hava durumu hangi olacak olur gunesli bulutlu
  bu aksam gece sabah oglen sabahki aksamki`
    .split(/\s+/)
    .filter(Boolean),
);

/** Şehir adayı: önce yazıldığı gibi ("Isparta"), sonra eki kırpılmış hali ("Ankarada" → "Ankara") */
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

const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);

async function weatherReply(rawText, q, day, services, prevCity) {
  try {
    let location = null;
    for (const candidate of extractCityCandidates(rawText)) {
      location = await services.geocode(candidate);
      if (location) break;
    }
    if (!location && prevCity) location = prevCity;
    const offset = day && day.offset > 0 ? Math.min(3, day.offset) : 0;
    const base = location || readWeatherCache() || DEFAULT_LOCATION;
    const [now, forecast] = await Promise.all([
      offset === 0 ? (location ? services.weather(location) : readWeatherCache() || services.weather(DEFAULT_LOCATION)) : null,
      services.forecast ? services.forecast({ lat: base.lat, lon: base.lon, city: base.city }).catch(() => null) : null,
    ]);
    const city = now?.city || base.city;
    const ctxLoc = { lat: base.lat, lon: base.lon, city };
    const target = forecast?.days?.[offset];
    // "Yağmur yağacak mı?" / "Kar var mı?" sorusuna doğrudan cevap
    let answer = '';
    if (target && has(q, ['yagmur', 'yagis', 'yagacak', 'islanir', 'semsiye'])) {
      const p = target.rainChance;
      answer = p == null ? '' : p >= 60 ? `Evet, yağış bekleniyor (olasılık %${p}). ` : p >= 30 ? `Yağış ihtimali var (%${p}). ` : `Yağış beklenmiyor (olasılık %${p}). `;
    } else if (target && has(q, ['kar '])) {
      answer = SNOW_CODES.has(target.code) ? 'Evet, kar yağışı bekleniyor. ' : 'Kar yağışı beklenmiyor. ';
    }
    if (offset > 0 && target) {
      const label = day.label === 'yarın' ? 'yarın' : new Date(target.date).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
      return {
        text: `${answer}**${city}** — ${label}:\n• ${target.desc}, en yüksek **${target.max}°**, en düşük ${target.min}°\n• Yağış olasılığı %${target.rainChance ?? '—'} · rüzgâr ${target.wind} km/s`,
        suggestions: ['Bugün hava nasıl?', 'Hafta sonu hava nasıl?', 'Son haberler'],
        context: { intent: 'weather', location: ctxLoc },
      };
    }
    const w = now;
    const today = forecast?.days?.[0];
    const tomorrow = forecast?.days?.[1];
    return {
      text:
        `${answer}**${w.city}** için hava durumu:\n• ${w.desc}, **${w.temp}°C** (hissedilen ${w.feelsLike}°C)\n` +
        `• Bugün en yüksek ${w.max}°, en düşük ${w.min}°${today?.rainChance != null ? ` · yağış olasılığı %${today.rainChance}` : ''}\n• Rüzgâr ${w.wind} km/s · Nem %${w.humidity}` +
        (tomorrow ? `\n• Yarın: ${tomorrow.desc}, ${tomorrow.min}° / ${tomorrow.max}°` : ''),
      suggestions: ['Yarın hava nasıl?', 'Ankara hava durumu', 'Son haberler'],
      context: { intent: 'weather', location: ctxLoc },
    };
  } catch {
    return { text: 'Hava durumu servisine şu an ulaşamıyorum. Lütfen biraz sonra tekrar deneyin.' };
  }
}

async function geocode(city) {
  const data = await fetchJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=tr&format=json`, { timeout: 6000 });
  const r = data?.results?.[0];
  return r ? { lat: r.latitude, lon: r.longitude, city: r.name } : null;
}

/* ------------------------------------------------------------------ */
/* Deprem ve genel bilgi                                               */
/* ------------------------------------------------------------------ */

async function earthquakeReply(news, services) {
  let quakes;
  try {
    quakes = await services.earthquakes();
  } catch {
    return { text: 'Deprem verisine şu an ulaşamıyorum.', links: [{ label: 'AFAD son depremler ↗', href: 'https://deprem.afad.gov.tr/last-earthquakes' }] };
  }
  if (!quakes.length) return { text: 'Türkiye ve çevresinde son günlerde 2,5 ve üzeri büyüklükte deprem kaydı görünmüyor.' };
  const fmtM = (m) => m.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const lines = quakes.slice(0, 6).map((e) => `• **M${fmtM(e.magnitude)}** — ${e.place} · ${timeAgo(e.time)}${e.depth != null ? ` · derinlik ${Math.round(e.depth)} km` : ''}`);
  const dayAgo = Date.now() - 86400000;
  const biggest = quakes.filter((e) => e.time >= dayAgo).sort((a, b) => b.magnitude - a.magnitude)[0];
  const related = searchNews(news, 'deprem').slice(0, 2);
  return {
    text: `Türkiye ve çevresinde son depremler (USGS, M2,5+):\n${lines.join('\n')}${biggest ? `\n\nSon 24 saatin en büyüğü: M${fmtM(biggest.magnitude)}, ${biggest.place}.` : ''}\n\nResmî ve daha küçük depremler için AFAD ve Kandilli kayıtlarına bakın.`,
    links: [...related.map(newsLink), { label: 'AFAD son depremler ↗', href: 'https://deprem.afad.gov.tr/last-earthquakes' }],
    suggestions: ['Deprem haberleri', 'Gündemin özeti'],
    context: { intent: 'earthquakes' },
  };
}

/** "Türkiye'nin başkenti neresi" → { entity: "Türkiye", attrs: ["baskent"] } */
function entityQuestion(rawText) {
  const m = rawText.match(/(\p{Lu}[\p{L}.-]*(?:\s\p{Lu}[\p{L}.-]*)*)['’](?:n?[ıiuü]n|[ıiuü]|n?[ae]|d[ae]|t[ae])\b/u);
  if (!m) return null;
  const entity = m[1];
  const rest = normalizeTr(rawText.replace(m[0], ' '));
  const attrs = searchTerms(rest).map((t) => t.slice(0, 6)).filter((t) => t.length >= 3);
  return attrs.length ? { entity, attrs } : null;
}

async function knowledgeReply(rawText, news, services) {
  const query = wikiQuery(rawText);
  if (!query) return null;
  let page = null;
  let answer = '';
  const eq = entityQuestion(rawText);
  if (eq) {
    // Önce varlığın kendi maddesinde soruyu yanıtlayan cümleyi ara
    const entityPage = await services.wiki(eq.entity).catch(() => null);
    const hit = entityPage && splitSentences(entityPage.extract).find((sent) => eq.attrs.some((a) => normalizeTr(sent).includes(a)));
    if (hit) {
      page = entityPage;
      answer = hit;
    }
  }
  if (!page) {
    try {
      page = await services.wiki(query);
    } catch {
      page = null;
    }
  }
  if (!page) return null;
  const sentences = splitSentences(page.extract);
  const text = answer || truncate(sentences.slice(0, 3).join(' '), 480);
  // Çok genel maddelerde ("Türkiye") ilgili haber listesi gürültü olur
  const matches = searchNews(news, normalizeTr(page.title));
  const related = matches.length <= 8 ? matches.slice(0, 2) : [];
  return {
    text: `**${page.title}**${page.description ? ` (${page.description})` : ''}\n\n${text}`,
    links: [{ label: 'Vikipedi’de devamı ↗', href: page.url }, ...related.map(newsLink)],
    suggestions: [`${page.title} haberleri`, 'Gündemin özeti'],
    context: { intent: 'knowledge', terms: [normalizeTr(page.title)] },
  };
}

/* ------------------------------------------------------------------ */
/* Sohbet                                                              */
/* ------------------------------------------------------------------ */

function greeting() {
  return {
    text: 'Merhaba! Ben **The AI News** asistanıyım. Haberleri özetleyebilir, kurları ve tahmin aralıklarını, maç skorlarını, puan durumunu, hava durumunu ve son depremleri anlatabilirim.',
    suggestions: QUICK_SUGGESTIONS,
  };
}

function featuresHelp() {
  return {
    text:
      'Şunları sorabilirsiniz:\n' +
      '• **Haber**: "gündemin özeti", "Trump hakkında haberler", "ekonomide neler oluyor"\n' +
      '• **Okuduğunuz haber**: "özetle", "benzer haberler"\n' +
      '• **Piyasa**: "dolar kaç TL", "250 euro kaç lira", "altın yıl sonu ne olur", "bitcoin düşer mi"\n' +
      '• **Futbol**: "Fener\'in maçı ne zaman", "Galatasaray son maç kaç kaç", "Beşiktaş kaçıncı", "derbiyi kim kazanır", "Haaland kaç gol attı", "dünkü maçlar"\n' +
      '• **Hava**: "İzmir\'de yarın yağmur var mı"\n' +
      '• **Diğer**: "son depremler", "Türkiye\'nin başkenti neresi"\n\n' +
      'Önceki sorunuzu hatırlarım: "Süper Lig puan durumu" dedikten sonra "peki ya Premier Lig?" diyebilirsiniz.',
    suggestions: QUICK_SUGGESTIONS,
  };
}

function fallback() {
  return {
    text: 'Bunu tam anlayamadım. Bir haber konusu, kur, takım, lig, şehir ya da merak ettiğiniz bir kavram yazabilirsiniz.',
    suggestions: ['Neler yapabilirsin?', ...QUICK_SUGGESTIONS.slice(0, 3)],
  };
}

export function getWelcomeMessage(pathname = '/', currentArticle = null) {
  const base = greeting();
  if (currentArticle) return { ...base, text: `${base.text}\n\nŞu an bir haber okuyorsunuz; isterseniz özetleyebilirim.`, suggestions: ['Bu haberi özetle', 'Benzer haberler', 'Gündemin özeti'] };
  if (pathname === '/finans') return { ...base, suggestions: ['Piyasalar nasıl?', 'Dolar yükselir mi?', 'Gram altın ne kadar?'] };
  if (pathname.startsWith('/spor')) return { ...base, suggestions: ['Bugünkü maçlar', 'Süper Lig puan durumu', 'Galatasaray sıradaki maç'] };
  return base;
}

/* ------------------------------------------------------------------ */
/* Spor yönlendirme                                                    */
/* ------------------------------------------------------------------ */

const MATCH_RE = /(^|\s)(mac(i|in|a|ta|tan|da|dan|lar|lari|larda|larin|larini|ini|inda|ina|imiz)?|derbi(yi|nin|de|si)?|karsilasma(si|yi)?)(\s|$)/;
const WORDS = {
  goals: ['gol kral', 'golcu', 'en cok gol', 'gol siralama', 'gol listesi', 'gol kralligi'],
  assists: ['asist kral', 'en cok asist', 'asist siralama', 'asist listesi'],
  keepers: ['kaleci', 'en cok kurtaris', 'gol yemeyen'],
  season: ['sampiyon kim', 'kim sampiyon', 'sampiyon olur', 'sampiyonluk', 'sezon sonu', 'kume duser', 'kim duser', 'kume dusme', 'sezon tahmin', 'avrupa kupalarina kim'],
  table: ['puan durumu', 'puan tablosu', 'lig tablosu', 'tablo'],
  standing: ['siralama', 'kacinci', 'kac puan', 'puani', 'puan farki', 'lider', 'zirve', 'kacta'],
  predict: ['kim kazanir', 'kim kazanacak', 'kazanir mi', 'kazanabilir mi', 'kazanma ihtimal', 'kazanma sans', 'kazanma olasil', 'tahmin', 'favori', 'yener mi', 'yenebilir mi', 'kaybeder mi', 'berabere biter', 'ihtimali ne'],
  last: ['son mac', 'gecen mac', 'onceki mac', 'kac kac', 'skor', 'sonuc', 'nasil bitti', 'bitti mi', 'kazandi', 'kaybetti', 'yendi', 'yenildi', 'berabere kaldi', 'attilar', 'gol atti mi', 'nasil gecti', 'oynadi'],
  next: ['ne zaman', 'saat kac', 'hangi gun', 'siradaki', 'sonraki', 'gelecek mac', 'oynayacak', 'oynayacagi', 'fikstur', 'bir sonraki', 'kiminle', 'kimle oynu', 'rakibi'],
  playerStat: ['kac gol', 'gol atti', 'gol sayisi', 'golu var', 'asist', 'istatistik', 'kac mac', 'performans', 'sezonu nasil', 'nasil oynuyor', 'formu'],
  pronoun: ['onun', 'bunun', 'o takim', 'bu takim', 'takimin', 'ayni takim'],
};
const sportsWords = (q) => ({
  goals: has(q, WORDS.goals),
  assists: has(q, WORDS.assists),
  keepers: has(q, WORDS.keepers),
  season: has(q, WORDS.season),
  table: has(q, WORDS.table),
  standing: has(q, WORDS.standing) || hasWord(q, ['sirada', 'sirasi', 'sirasinda']),
  predict: has(q, WORDS.predict),
  last: has(q, WORDS.last),
  next: has(q, WORDS.next),
  match: MATCH_RE.test(q),
  playerStat: has(q, WORDS.playerStat),
});

async function sportsRoute(rawText, q, ctx, services) {
  const w = sportsWords(q);
  const league = detectLeague(q);
  const day = detectDay(q);
  const wordCount = q.split(' ').length;
  const prev = ctx.previous;
  const sporty = Boolean(prev?.teamIds?.length && has(q, WORDS.pronoun)) || league || w.goals || w.assists || w.keepers || w.season || w.table || w.standing || w.predict || w.match || w.last || w.next || w.playerStat || mentionsKnownTeam(q);

  let teams = [];
  let index = null;
  if (sporty || /spor(\s|$)/.test(q) || (wordCount <= 3 && /\p{Lu}/u.test(rawText))) {
    index = await loadTeamIndex(services).catch(() => null);
    teams = detectTeams(q, index, { sporty: Boolean(sporty) });
  }
  // "onun puanı kaç" → önceki sorudaki takım
  const teamIntent = w.standing || w.last || w.next || w.predict || w.match;
  if (!teams.length && index && prev?.teamIds?.length && teamIntent && (has(q, WORDS.pronoun) || FOLLOW_PREFIX.test(q))) {
    teams = prev.teamIds.map((id) => index.teams.find((t) => t.teamId === String(id))).filter(Boolean);
  }
  const team = teams[0];
  const leagueFor = () => league || team?.leagueId || 'tur.1';

  if (w.goals && !w.playerStat) return leadersReply(leagueFor(), 'goals', services);
  if (w.assists && !has(q, ['kac asist'])) return leadersReply(leagueFor(), 'assists', services);
  if (w.keepers) return keepersReply(leagueFor(), services);

  if (w.playerStat || (!teams.length && !league && wordCount <= 3 && /\p{Lu}/u.test(rawText))) {
    const players = await loadPlayerIndex(services).catch(() => null);
    const player = detectPlayer(q, players);
    if (player) return playerReply(player, services);
  }
  if (w.season) return seasonReply(leagueFor(), services);
  if (!teams.length && /(^|\s)derbi/.test(q)) return derbiesReply(services, { predict: w.predict });
  if (w.predict && teams.length) return predictionReply(teams.slice(0, 2), services);
  if (teams.length >= 2 && (w.match || w.last || w.next || wordCount <= 5)) return headToHeadReply(teams[0], teams[1], services);
  if (team) {
    if (w.table) return standingsReply(team.leagueId, services);
    if (w.next && !w.last) return teamMatchesReply(team, 'next', services);
    if (w.standing && !w.last) return teamStandingReply(team, services);
    if (w.last && !w.next) return teamMatchesReply(team, 'last', services);
    if (w.next) return teamMatchesReply(team, 'auto', services);
    if (w.match || day || wordCount <= 3) return teamMatchesReply(team, day && day.offset < 0 ? 'last' : day && day.offset > 0 ? 'next' : 'auto', services);
  }
  if (w.table || (w.standing && (league || has(q, ['lig'])))) return standingsReply(leagueFor(), services);
  if (!teams.length && (w.match || ((w.last || w.next) && (league || day)) || (league && day))) return leagueScoresReply(league, day, services);
  if (league && wordCount <= 3) return standingsReply(league, services);
  if (w.playerStat && /\p{Lu}/u.test(rawText)) {
    // Oyuncu listelerde yok: adı haberlerde ara
    const name = rawText.match(/\p{Lu}[\p{L}'’.-]+(?:\s\p{Lu}[\p{L}'’.-]+)*/u)?.[0]?.replace(/['’].*$/, '');
    if (name) {
      const hits = searchReply(ctx.news || [], searchTerms(normalizeTr(name)), name);
      return { ...hits, text: `${name} bu sezon ana liglerin gol/asist listelerinde görünmüyor.\n${hits.links?.length ? hits.text : 'Hakkında güncel haber de bulamadım.'}` };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Takip soruları                                                      */
/* ------------------------------------------------------------------ */

function dayFromContext(d) {
  if (!d || d.offset == null) return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() + d.offset);
  return { start, days: d.days || 1, label: d.label, offset: d.offset };
}

const FOLLOW_PREFIX = /^(peki|ya|ve|bir de|bide|ayrica|o zaman|onun icin|ayni sekilde)(\s|$)/;
const LEAGUE_INTENTS = new Set(['standings', 'leagueScores', 'goalLeaders', 'assistLeaders', 'keepers', 'season']);
const TEAM_INTENTS = new Set(['teamMatches', 'teamStanding', 'prediction', 'headToHead']);

async function followUp(rawText, q, prev, ctx, services) {
  const stripped = q.replace(FOLLOW_PREFIX, '').trim() || q;
  const { market, news = [] } = ctx;
  if (LEAGUE_INTENTS.has(prev.intent)) {
    const league = detectLeague(stripped);
    const day = detectDay(stripped);
    if (!league && !(prev.intent === 'leagueScores' && day)) return null;
    const id = league || prev.leagueId || 'tur.1';
    switch (prev.intent) {
      case 'standings':
        return standingsReply(id, services);
      case 'leagueScores':
        return leagueScoresReply(league || prev.leagueId || null, day || dayFromContext(prev.day), services);
      case 'goalLeaders':
        return leadersReply(id, 'goals', services);
      case 'assistLeaders':
        return leadersReply(id, 'assists', services);
      case 'keepers':
        return keepersReply(id, services);
      default:
        return seasonReply(id, services);
    }
  }
  if (TEAM_INTENTS.has(prev.intent) || prev.intent === 'player') {
    const index = await loadTeamIndex(services).catch(() => null);
    // Önekli takip ("ya kartal?") futbol bağlamıdır; öneksiz kısa sorguda lakaplar ("Kartal'da yangın") sayılmaz
    const teams = detectTeams(stripped, index, { sporty: FOLLOW_PREFIX.test(q) || Object.values(sportsWords(q)).some(Boolean) });
    if (teams.length) {
      if (teams.length >= 2) return prev.intent === 'prediction' ? predictionReply(teams.slice(0, 2), services) : headToHeadReply(teams[0], teams[1], services);
      if (prev.intent === 'teamStanding') return teamStandingReply(teams[0], services);
      if (prev.intent === 'prediction') return predictionReply(teams.slice(0, 2), services);
      if (prev.intent === 'headToHead' && teams.length >= 2) return headToHeadReply(teams[0], teams[1], services);
      return teamMatchesReply(teams[0], prev.mode || 'auto', services);
    }
    if (prev.intent === 'player') {
      const player = detectPlayer(stripped, await loadPlayerIndex(services).catch(() => null));
      if (player) return playerReply(player, services);
    }
    return null;
  }
  if (['price', 'forecast', 'conversion'].includes(prev.intent)) {
    const assets = detectAssets(rawText).filter((a) => a !== 'TRY');
    if (!assets.length) return null;
    if (prev.intent === 'forecast') return forecastReply(assets[0], stripped, services);
    if (prev.intent === 'conversion') return conversionReply(parseAmount(rawText) ?? prev.amount, assets[0], prev.to === assets[0] ? 'TRY' : prev.to, market);
    return priceReply(assets, market);
  }
  if (prev.intent === 'weather') {
    const day = detectDay(stripped);
    const raw = rawText.replace(/^\s*(peki|ya|ve|bir de)\s+/i, '');
    if (!day) {
      // Yalnızca gerçekten bir şehir adıysa takip sorusu say ("Ankara?" evet, "enflasyon kaç" hayır)
      const [candidate] = extractCityCandidates(raw);
      const loc = candidate ? await services.geocode(candidate).catch(() => null) : null;
      if (!loc) return null;
    }
    return weatherReply(raw, stripped, day, services, prev.location);
  }
  if (['search', 'knowledge', 'category'].includes(prev.intent) && FOLLOW_PREFIX.test(q)) {
    const terms = searchTerms(stripped);
    if (!terms.length) return null;
    const raw = rawText.replace(/^\s*(peki|ya|ve|bir de|bide|ayrıca)\s+/i, '');
    return searchReply(news, terms, wikiQuery(raw) || undefined, raw);
  }
  return null;
}

/** Sorguda kendi başına bir niyet var mı? (Varsa takip sorusu sayılmaz) */
function hasOwnIntent(q, rawText) {
  const w = sportsWords(q);
  return (
    Object.values(w).some(Boolean) ||
    has(q, ['haber', 'hava', 'deprem', 'puan', 'ozet', 'gundem', 'nedir', 'kimdir', 'neresi', 'kac tl', 'ne kadar', 'yukselir', 'duser', 'tahmin']) ||
    (detectAssets(rawText).length > 0 && parseAmount(rawText) != null)
  );
}

/* ------------------------------------------------------------------ */
/* Ana fonksiyon                                                       */
/* ------------------------------------------------------------------ */

const DEFAULT_SERVICES = {
  scoreboard: (league, date) => fetchScoreboard(league, date),
  standings: (league) => fetchStandings(league),
  leaders: (league) => fetchLeaders(league),
  keepers: (league) => fetchKeepers(league, { limit: 8 }),
  fixtures: (league) => fetchRemainingFixtures(league),
  results: (league) => fetchSeasonResults(league),
  previousStandings: (league) => fetchPreviousStandings(league),
  teamSchedule: (teamId) => fetchTeamSchedule(teamId),
  matchSummary: (leagueId, eventId) => fetchMatchSummary(leagueId, eventId),
  history: (code, range) => fetchHistory(code, range),
  weather: (loc) => fetchWeather(loc),
  forecast: (loc) => fetchForecast(loc),
  earthquakes: () => fetchEarthquakes(),
  wiki: (query) => searchWikipedia(query),
  geocode,
};

const QUESTION_WORDS = ['nedir', 'kimdir', 'kim', 'neresi', 'nerede', 'nerededir', 'ne demek', 'anlami', 'kac yasinda', 'ne zaman kuruldu', 'baskenti', 'nufusu', 'kurucusu', 'icat', 'nasil calisir', 'hangi ulke', 'ne ise yarar'];

export async function getReply(rawText, ctx = {}) {
  const { news = [], loading = false, currentArticle = null, market = null, bookmarks = [], previous = null } = ctx;
  const services = { ...DEFAULT_SERVICES, ...(ctx.services || {}) };
  const q = normalizeTr(rawText);
  if (!q) return fallback();
  const wordCount = q.split(' ').length;

  // Sohbet kalıpları ("tsk" argosu yalnızca tek başına teşekkürdür)
  if (has(q, ['tesekkur']) || hasWord(q, ['sagol', 'sag ol', 'eyvallah', 'thanks', 'sagolun', 'mersi']) || /^(tsk|tskler|tsk ederim|tsm)$/.test(q)) {
    return { text: 'Rica ederim! Başka bir konuda yardımcı olabilirim.', suggestions: QUICK_SUGGESTIONS };
  }
  if (has(q, ['nasilsin', 'naber', 'ne haber', 'iyi misin', 'nasil gidiyor'])) {
    return { text: 'İyiyim, teşekkürler! Gündemi, piyasaları ve maçları takip ediyorum. Ne öğrenmek istersiniz?', suggestions: QUICK_SUGGESTIONS };
  }
  if (hasWord(q, ['merhaba', 'selam', 'slm', 'hey', 'gunaydin', 'iyi aksamlar', 'iyi gunler', 'hi', 'hello', 'selamlar']) && wordCount <= 3) return greeting();
  if (has(q, ['neler yapabilir', 'ne yapabilir', 'nasil kullan', 'ne sorabilirim']) || hasWord(q, ['ozellik', 'ozellikler', 'komut', 'komutlar']) || (hasWord(q, ['yardim', 'yardim et', 'help']) && wordCount <= 3)) {
    return featuresHelp();
  }
  if (has(q, ['kimsin', 'sen kim', 'bu site', 'the ai news', 'adin ne'])) {
    return {
      text: 'The AI News; 19 kaynaktan haber toplayan, Almanca ve İngilizce haberleri Türkçeye çeviren, canlı piyasa ve futbol verisi sunan bir haber portalı. Ben de sitenin asistanıyım: soruları sitenin canlı verileriyle yanıtlıyorum.',
      suggestions: ['Neler yapabilirsin?', 'Gündemin özeti'],
    };
  }

  // Okunan haber bağlamı
  if (currentArticle && has(q, ['ozet', 'bu haber', 'ne anlatiyor', 'kisaca', 'acikla', 'tldr'])) return articleSummary(currentArticle);
  if (currentArticle && has(q, ['benzer', 'ilgili haber', 'buna benzer', 'baska haber'])) return similarReply(news, currentArticle);

  // Takip sorusu: "peki ya Premier Lig?", "ya euro?", "Ankara?"
  if (previous?.intent && (FOLLOW_PREFIX.test(q) || (wordCount <= 3 && !hasOwnIntent(q, rawText)))) {
    const r = await followUp(rawText, q, previous, ctx, services);
    if (r) return r;
  }

  const explicitNews = has(q, ['haber', 'hakkinda', 'ile ilgili', 'gelisme', 'manset', 'son dakika']);
  const category = detectCategory(q);
  const day = detectDay(q);

  const briefing = has(q, ['gunun ozeti', 'gundem ozeti', 'gundemin ozeti', 'ozetle', 'ozet gec', 'bugun ne oldu', 'bugun neler oldu', 'neler oldu', 'ne oldu bugun', 'haber ozeti', 'kisaca gundem', 'ozet']);
  // Açık haber isteği: "Trump hakkında haberler", "Fenerbahçe haberleri"
  if (explicitNews) {
    const terms = searchTerms(q).filter((t) => !CATEGORY_WORDS.has(t));
    if (terms.length) return searchReply(news, terms, wikiQuery(rawText) || undefined, rawText);
    if (category) return categoryNews(news, category);
    if (briefing) return briefingReply(news);
    return latestNews(news);
  }

  if (has(q, ['deprem', 'zelzele', 'sarsinti', 'sallandi'])) return earthquakeReply(news, services);

  if (has(q, ['hava durumu', 'hava nasil', 'havalar', 'sicaklik', 'yagmur', 'yagis', 'derece', 'semsiye', 'kar yag']) || hasWord(q, ['hava', 'havasi'])) {
    return weatherReply(rawText, q, day, services);
  }

  // Piyasa
  const assets = detectAssets(rawText);
  const nonTry = assets.filter((a) => a !== 'TRY');
  const amount = parseAmount(rawText);
  const forecastWords = has(q, ['yukselir', 'yukselecek', 'yukselis', 'duser', 'dusecek', 'dusus', 'artar', 'artacak', 'azalir', 'tahmin', 'beklenti', 'ne olur', 'ne olacak', 'kac olur', 'olur mu', 'almali', 'alinir mi', 'alayim mi', 'satmali', 'yatirim', 'ileride', 'gelecek']);
  if (nonTry.length && forecastWords && amount == null) return forecastReply(nonTry[0], q, services);
  if (assets.length && amount != null) {
    const from = assets[0];
    const to = assets[1] || (from === 'TRY' ? 'USD' : 'TRY');
    return conversionReply(amount, from, to, market);
  }
  if (has(q, ['piyasa', 'kurlar', 'borsa nasil', 'doviz', 'kur ne'])) return marketOverview(market);
  if (nonTry.length) return priceReply(nonTry, market);

  // Spor
  const sports = await sportsRoute(rawText, q, { ...ctx, news }, services);
  if (sports) return sports;

  if (loading && !news.length) return { text: 'Haberler hâlâ yükleniyor, birkaç saniye sonra tekrar sorabilirsiniz.' };

  // Genel haber niyetleri
  if (has(q, ['kaydet', 'kayitli', 'kaydettigim', 'favori'])) {
    if (!bookmarks.length) return { text: 'Henüz kaydettiğiniz haber yok. Kartlardaki yer imi simgesiyle kaydedebilirsiniz.' };
    return { text: `Kaydettiğiniz son ${Math.min(4, bookmarks.length)} haber:`, links: [...bookmarks.slice(0, 4).map(newsLink), { label: 'Tüm kaydedilenler →', href: '/kaydedilenler' }] };
  }
  if (briefing) return briefingReply(news);
  if (has(q, ['gundemde ne', 'gundem ne', 'trend', 'gundemdeki', 'en cok konusulan', 'populer', 'gundem nedir'])) return trendingReply(news);
  if (has(q, ['kac haber', 'istatistik', 'dagilim', 'kac tane', 'toplam haber'])) return statsReply(news);
  if (category && (wordCount <= 3 || has(q, ['neler oluyor', 'ne var', 'son durum', 'ne oldu', 'gelisme', 'gundem']))) return categoryNews(news, category);
  if (has(q, ['son haber', 'neler oluyor', 'en son', 'guncel', 'ne var ne yok']) || hasWord(q, ['gundem', 'haberler'])) return latestNews(news);

  // Genel bilgi sorusu → Vikipedi (bulunamazsa haber araması)
  const terms = searchTerms(q);
  const isQuestion = has(q, QUESTION_WORDS) || /\?\s*$/.test(rawText);
  if (isQuestion) {
    const k = await knowledgeReply(rawText, news, services);
    if (k) return k;
  }
  if (terms.length) {
    const label = wikiQuery(rawText) || undefined;
    const { results } = findNews(news, terms, rawText);
    if (results.length) return searchReply(news, terms, label, rawText);
    // Soru değilse yalnızca kısa kavram aramalarında Vikipedi'ye bak ("enflasyon", "kuantum bilgisayar")
    if (!isQuestion && wordCount <= 2) {
      const k = await knowledgeReply(rawText, news, services);
      if (k) return k;
    }
    return searchReply(news, terms, label, rawText);
  }
  return fallback();
}
