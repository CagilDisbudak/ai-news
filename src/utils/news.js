import { categoryImage, keywordImage, KEYWORD_IMAGES, stockPoolUrls } from '../config/feeds';
import { containsWord, decodeEntities, escapeRegExp, hashString, normalizeTr, stripHtml, truncate } from './text';

/* ------------------------------------------------------------------ */
/* Tarih                                                               */
/* ------------------------------------------------------------------ */

/**
 * rss2json tarihleri "2026-12-06 08:30:00" biçiminde ve UTC olarak döner.
 * Eski kod bunu yerel saat sanıyordu: Türkiye'de tüm haberler 3 saat geride
 * görünüyordu. Burada açıkça UTC olarak yorumlanır.
 */
export function parseFeedDate(value) {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(value).trim());
  if (m) {
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

/* ------------------------------------------------------------------ */
/* Görsel                                                              */
/* ------------------------------------------------------------------ */

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i;

export function isPlaceholderImage(url) {
  if (!url) return true;
  const low = url.toLowerCase();
  if (low.startsWith('data:')) return true;
  // Donanım Haber: yalnızca haber klasöründeki görseller gerçek haber görseli
  if (low.includes('donanimhaber.com')) return !low.includes('/haber/');
  return /placeholder|no-image|noimage|blank\.|spacer|pixel|1x1|logo-dh|avatar|gravatar|feeds\.feedburner|\/emoji\//.test(low);
}

function toHttps(url) {
  if (!url) return url;
  const trimmed = decodeEntities(url.trim());
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  return trimmed.replace(/^http:\/\//i, 'https://');
}

function enclosureImage(enclosure) {
  if (!enclosure || typeof enclosure !== 'object') return null;
  // rss2json alanı `link`; bazı dönüştürücüler `url` kullanır.
  const link = enclosure.link || enclosure.url || enclosure.thumbnail;
  if (!link) return null;
  if (enclosure.type && !String(enclosure.type).startsWith('image')) {
    return enclosure.thumbnail || null;
  }
  return link;
}

function imagesInHtml(html) {
  if (!html) return [];
  const out = [];
  const tagRe = /<img\b[^>]*>/gi;
  let tag;
  while ((tag = tagRe.exec(html))) {
    const attr = (name) => {
      const m = new RegExp(`\\s${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(tag[0]);
      return m ? m[1] : null;
    };
    const src = attr('data-src') || attr('data-lazy-src') || attr('data-original') || attr('src');
    if (src) out.push(src);
  }
  return out;
}

function keywordImageFor(normalizedTitle, category, width, seed) {
  const index = KEYWORD_IMAGES.findIndex(
    (entry) => (!entry.category || entry.category === category) && entry.words.some((w) => containsWord(normalizedTitle, w))
  );
  return index === -1 ? null : { url: keywordImage(KEYWORD_IMAGES[index].id, width, seed), pool: `kw:${index}` };
}

/** Görselsiz haberde stok görsel seçimi için kararlı tohum (bağlantı, yoksa başlık) */
const imageSeed = (raw) => String(raw.link || raw.guid || raw.title || '');

export function extractImage(raw, category, width = 800) {
  const candidates = [enclosureImage(raw.enclosure), raw.thumbnail, ...imagesInHtml(raw.description), ...imagesInHtml(raw.content)]
    .filter(Boolean)
    .map(toHttps);

  const real = candidates.find((url) => !isPlaceholderImage(url) && (IMAGE_EXT.test(url) || !/\.(svg|ico)(\?|$)/i.test(url)));
  if (real) return { url: real, isStock: false };

  const title = normalizeTr(decodeEntities(raw.title || ''));
  const seed = imageSeed(raw);
  // pool: görselin geldiği stok havuzu; mergeAndSort aynı havuzdaki çakışmaları dağıtır
  const keyword = keywordImageFor(title, category, width, seed);
  if (keyword) return { url: keyword.url, isStock: true, pool: keyword.pool };
  return { url: categoryImage(category, width, seed), isStock: true, pool: `cat:${category}` };
}

/* ------------------------------------------------------------------ */
/* Duygu analizi                                                       */
/* ------------------------------------------------------------------ */

// Varsayılan: kelime başı eşleşmesi ("kazandı" -> "kazandılar"). Başka kelimelerin
// öneki olan kısa kökler (kaza -> kazandı, zam -> zaman, sel -> selam) `true` ile
// işaretlenir: bunlar yalnızca tam kelime veya yaygın hal ekleriyle eşleşir.
const POSITIVE = [
  ['rekor', 2], ['yükseldi', 1], ['yükseliş', 1], ['arttı', 1], ['başarı', 2], ['kazandı', 2], ['kazanan', 1],
  ['zafer', 2], ['zirve', 1], ['büyüme', 1], ['müjde', 2], ['onaylandı', 1], ['şampiyon', 2], ['galibiyet', 2],
  ['keşfedildi', 1], ['keşif', 1], ['ödül', 1], ['gol attı', 1], ['madalya', 2], ['indirim', 1], ['iyileşme', 1],
  ['toparlandı', 1], ['olumlu', 1], ['umut', 1], ['kurtarıldı', 2], ['açılış', 1], ['başardı', 2],
];
const NEGATIVE = [
  ['düştü', 1], ['düşüş', 1], ['kayıp', 1], ['kaybetti', 1], ['kaza', 2, true], ['savaş', 2], ['ölüm', 3], ['öldü', 3],
  ['hayatını kaybetti', 3], ['yaralı', 2], ['yaralandı', 2], ['yangın', 2], ['deprem', 2], ['kriz', 2], ['tehlike', 1],
  ['hatası', 1], ['yasak', 1], ['iflas', 2], ['saldırı', 2], ['gözaltı', 2], ['tutuklandı', 2], ['mağlubiyet', 2],
  ['mağlup', 1], ['yenildi', 1], ['skandal', 2], ['sel', 1, true], ['zarar', 1], ['çöktü', 2], ['geriledi', 1],
  ['soruşturma', 1], ['protesto', 1], ['hacklendi', 2], ['zararlı yazılım', 2], ['sızıntı', 1], ['zam', 1, true],
  ['cinayet', 3], ['terör', 3], ['patlama', 2], ['şiddet', 2], ['sakatlandı', 1], ['sakatlık', 1],
];

/**
 * Duygu analizi Türkçe harfleri KORUYAN küçük harf metinde yapılır: arama için
 * kullanılan aksansız normalizasyonda "öldü" -> "oldu", "ölüm" -> "olum(lu)" olur.
 */
const lowerTr = (text) =>
  (text || '').toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

// Sık hal/iyelik ekleri (kısa köklerin tam kelime eşleşmesi için)
const CASE_SUFFIX = '(?:s?[ıiuü]|d[ae]|t[ae]|s?[ıiuü]nd[ae]|s?[ıiuü]n[ae]|l[ae]r[ıi]?|y[ae]|n[ıiuü]n|s[ıiuü]n[ıiuü]n)?';
const termCache = new Map();
function termRegex(word, exact) {
  const key = `${word}|${exact ? 1 : 0}`;
  if (!termCache.has(key)) {
    const w = escapeRegExp(lowerTr(word));
    termCache.set(key, new RegExp(exact ? `(^|\\s)${w}${CASE_SUFFIX}(?=\\s|$)` : `(^|\\s)${w}`, 'u'));
  }
  return termCache.get(key);
}

// `dot`: etiketin önündeki küçük kare (renk tek başına anlam taşımaz, etiket metni her zaman yazılır)
export const SENTIMENT_META = {
  positive: { label: 'Pozitif', dot: 'bg-hl', className: 'text-black border-black dark:text-white dark:border-gray-300' },
  negative: { label: 'Negatif', dot: 'bg-accent-500', className: 'text-black border-black dark:text-white dark:border-gray-300' },
  neutral: { label: 'Nötr', dot: 'bg-gray-400', className: 'text-gray-600 border-gray-300 dark:text-gray-400 dark:border-gray-700' },
};

export function analyzeSentiment(title, body = '') {
  // Başlık iki kat ağırlıklıdır.
  const t = lowerTr(title);
  const b = lowerTr(body.slice(0, 2000));
  let score = 0;
  const apply = (lexicon, sign) => {
    for (const [word, weight, exact] of lexicon) {
      const re = termRegex(word, exact);
      if (re.test(t)) score += sign * weight * 2;
      else if (re.test(b)) score += sign * weight;
    }
  };
  apply(POSITIVE, 1);
  apply(NEGATIVE, -1);
  const key = score >= 2 ? 'positive' : score <= -2 ? 'negative' : 'neutral';
  return { key, score };
}

/* ------------------------------------------------------------------ */
/* Etiketler                                                           */
/* ------------------------------------------------------------------ */

const ENTITIES = [
  'Yapay Zeka', 'ChatGPT', 'OpenAI', 'Gemini', 'Apple', 'iPhone', 'Google', 'Microsoft', 'Nvidia', 'Intel', 'AMD',
  'Samsung', 'Xiaomi', 'Meta', 'Amazon', 'Tesla', 'SpaceX', 'Elon Musk', 'NASA', 'TOGG', 'Bitcoin', 'Ethereum',
  'Dolar', 'Euro', 'Altın', 'Borsa', 'BIST', 'TCMB', 'Merkez Bankası', 'Fed', 'Enflasyon', 'Faiz',
  'Galatasaray', 'Fenerbahçe', 'Beşiktaş', 'Trabzonspor', 'Milli Takım', 'Süper Lig', 'Şampiyonlar Ligi',
  'Arda Güler', 'Kenan Yıldız', 'NBA', 'Formula 1', 'Avrupa Birliği', 'NATO', 'Rusya', 'Ukrayna', 'İsrail', 'Gazze', 'ABD', 'Çin',
];
const ENTITY_INDEX = ENTITIES.map((label) => ({ label, norm: normalizeTr(label) }));

// Genel anlamlı kelimeler (altın madalya, milyon euro, faiz...) yalnızca başlıkta geçerse etiketlenir
const TITLE_ONLY = new Set(['Dolar', 'Euro', 'Altın', 'Borsa', 'Faiz', 'Enflasyon', 'Meta', 'Fed', 'Çin', 'ABD']);

export function extractTags(title, body = '', max = 3) {
  const t = normalizeTr(title).replace(/altin madalya/g, 'madalya');
  const b = normalizeTr(body.slice(0, 3000));
  const scored = [];
  for (const { label, norm } of ENTITY_INDEX) {
    const re = new RegExp(`(^|\\s)${norm.replace(/\s+/g, '\\s+')}(?=\\s|$)`);
    if (re.test(t)) scored.push({ label, score: 2 });
    else if (!TITLE_ONLY.has(label) && re.test(b)) scored.push({ label, score: 1 });
  }
  return scored.sort((a, b2) => b2.score - a.score).slice(0, max).map((s) => s.label);
}

/* ------------------------------------------------------------------ */
/* Clickbait Kalkanı                                                   */
/* ------------------------------------------------------------------ */

const L = '\\p{L}';
const CLICKBAIT_PREFIX = new RegExp(
  `^\\s*(son dakika|sıcak gelişme|flaş(\\s+flaş)?|şok(\\s+şok)?|bomba|dikkat|müjde|olay|flaş haber|acil)\\s*[:!\\-–—|]+\\s*`,
  'iu'
);
const CLICKBAIT_SUFFIX = /\s*[-–—|:,]?\s*(işte\s+(tüm\s+)?(detaylar|ayrıntılar|o\s+\p{L}+|nedeni|sebebi)|tüm\s+detaylar|detaylar\s+haberimizde)\s*[.!…]*\s*$/iu;
const CLICKBAIT_PHRASES = [
  'inanamayacaksınız', 'görenler şaşkına döndü', 'görenler şok oldu', 'sosyal medya yıkıldı', 'sosyal medyayı salladı',
  'herkes bunu konuşuyor', 'gündeme bomba gibi düştü', 'ortalık karıştı', 'nefes kesen', 'akılalmaz', 'akıl almaz',
  'şok eden', 'şok edici', 'bakın ne oldu', 'bakın kim çıktı', 'kimse beklemiyordu', 'olay yaratan',
].map((p) => new RegExp(`(?<!${L})${p}(?!${L})`, 'giu'));

function sentenceCaseIfShouting(text) {
  const letters = text.replace(/[^\p{L}]/gu, '');
  if (letters.length < 8) return text;
  const upper = letters.replace(/[^\p{Lu}]/gu, '').length;
  // Başlığın içindeki büyük harfli kelimeler çoğu zaman kısaltmadır (NVIDIA, TÜBİTAK, TFF): dokunma
  if (upper / letters.length < 0.6) return text;
  const lower = text.toLocaleLowerCase('tr-TR');
  return lower.charAt(0).toLocaleUpperCase('tr-TR') + lower.slice(1);
}

/**
 * JS regex'lerindeki `i` bayrağı Türkçe "İ"yi "i" ile eşleştirmez ("SON DAKİKA").
 * Bu yüzden eşleşme Türkçe küçük harfe çevrilmiş kopyada aranır, kesme işlemi
 * orijinal metinde yapılır (tr-TR küçültme Türkçe harflerde uzunluğu korur).
 */
function removeMatches(text, regex) {
  const lower = text.toLocaleLowerCase('tr-TR');
  if (lower.length !== text.length) return text.replace(regex, '');
  const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(lower))) {
    out += text.slice(last, m.index);
    last = m.index + m[0].length;
    if (m[0].length === 0) re.lastIndex++;
  }
  return out + text.slice(last);
}

export function cleanTitle(title) {
  if (!title) return '';
  let out = title;
  out = removeMatches(out, CLICKBAIT_PREFIX);
  out = removeMatches(out, CLICKBAIT_SUFFIX);
  for (const re of CLICKBAIT_PHRASES) out = removeMatches(out, re);
  out = out
    .replace(/[!]{1,}\?|\?[!]+/g, '?')
    .replace(/!+/g, '.')
    .replace(/\.{2,}(?!\.)/g, '.')
    .replace(/\s+([.,;:?])/g, '$1')
    .replace(/^[\s.,;:\-–—|]+|[\s,;:\-–—|]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  out = sentenceCaseIfShouting(out);
  if (!out) return title;
  return out.charAt(0).toLocaleUpperCase('tr-TR') + out.slice(1);
}

/* ------------------------------------------------------------------ */
/* Dil tespiti                                                         */
/* ------------------------------------------------------------------ */

const TR_WORDS = /(?:^|\s)(ve|bir|bu|için|ile|da|de|olan|olarak|çok|daha|gibi|sonra|kadar|ancak|ama)(?=\s|$)/giu;
const EN_WORDS = /(?:^|\s)(the|and|of|to|in|is|for|with|on|that|this|from|by|are|was|as|at)(?=\s|$)/gi;
const DE_WORDS = /(?:^|\s)(der|die|das|und|ist|nicht|mit|von|für|auf|den|dem|ein|eine|sich|auch|nach|wird|bei|im|zu)(?=\s|$)/giu;

/** Basit dil tespiti: 'tr' | 'en' | 'de' */
export function detectLanguage(text) {
  if (!text) return 'tr';
  const sample = text.slice(0, 1500).toLowerCase();
  const tr = (sample.match(TR_WORDS) || []).length + (sample.match(/[çğış]/g) || []).length * 0.5;
  const en = (sample.match(EN_WORDS) || []).length;
  const de = (sample.match(DE_WORDS) || []).length + (sample.match(/[äß]/g) || []).length * 0.5;
  const best = Math.max(tr, en, de);
  if (best < 3 || best === tr) return 'tr';
  return de > en ? 'de' : 'en';
}

/* ------------------------------------------------------------------ */
/* Video                                                               */
/* ------------------------------------------------------------------ */

const YOUTUBE_RE = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^"'\s]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/;

/** Haberin videosu: YouTube kimliği veya doğrudan video dosyası (mp4/webm/HLS) */
export function extractVideo(raw) {
  if (raw.videoId) return { provider: 'youtube', id: raw.videoId };
  const fromLink = YOUTUBE_RE.exec(raw.link || '');
  if (fromLink) return { provider: 'youtube', id: fromLink[1] };
  const embedded = YOUTUBE_RE.exec(`${raw.content || ''} ${raw.description || ''}`);
  if (embedded) return { provider: 'youtube', id: embedded[1] };
  const enc = raw.enclosure;
  const link = enc?.link || enc?.url;
  if (link && (/^video\//.test(enc.type || '') || /\.(mp4|webm|m3u8)(\?|$)/i.test(link))) {
    return { provider: 'file', url: toHttps(link), type: enc.type || '' };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Normalizasyon                                                       */
/* ------------------------------------------------------------------ */

export function calcReadingTime(text) {
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  return Math.max(1, Math.round(words / 200));
}

// Aynı haberin farklı paylaşım bağlantılarını birleştirmek için atılan takip parametreleri
const TRACKING_PARAM = /^(utm|at_|fbclid$|gclid$|ref$|ref_src$|cmpid$|from$|source$)/i;

/**
 * Tekilleştirme anahtarı. Yalnızca takip parametreleri atılır: anlamlı sorgu parametreleri
 * kalır. (Eskiden tüm sorgu atılıyordu: "youtube.com/watch?v=..." biçimindeki bütün videolar
 * aynı kimliği alıp tek videoya iniyordu.)
 */
export function canonicalLink(link) {
  if (!link) return '';
  const [base, query = ''] = link.replace(/#.*$/, '').split('?');
  const kept = query
    .split('&')
    .filter((pair) => pair && !TRACKING_PARAM.test(pair.split('=')[0]))
    .sort();
  const path = base.replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?/i, '').toLowerCase();
  return kept.length ? `${path}?${kept.join('&')}` : path;
}

// YouTube açıklamalarındaki kanal kalıp metni (abonelik, uygulama linkleri, sosyal medya)
const VIDEO_BOILERPLATE = /(daha fazla bilgi için|abone ol|kanalımıza abone|bizi takip edin|mobil uygulama|subscribe|follow us|https?:\/\/|www\.)/i;
function cleanVideoDescription(text) {
  const cut = text.search(VIDEO_BOILERPLATE);
  return (cut > 20 ? text.slice(0, cut) : cut >= 0 ? '' : text).replace(/[\s:;,-]+$/, '').trim();
}

/** Ham rss2json kaydını uygulamanın kullandığı sade, hesaplanmış nesneye çevirir. */
export function normalizeItem(raw, feed, now = Date.now()) {
  const title = decodeEntities(stripHtml(raw.title || '')).trim();
  const contentHtml = raw.content && raw.content.length > (raw.description || '').length ? raw.content : raw.description || raw.content || '';
  const plainDescription = decodeEntities(stripHtml(raw.description || raw.content || ''));
  const plainBody = decodeEntities(stripHtml(contentHtml));
  const link = toHttps(raw.link || raw.guid || '');
  const key = canonicalLink(link) || `${feed.sourceName}|${title}`;

  let publishedAt = parseFeedDate(raw.pubDate);
  // Saat dilimi hatalı yayın yapan kaynaklar "gelecekte" haber göstermesin
  if (publishedAt && publishedAt > now + 5 * 60 * 1000) publishedAt = now;

  const video = extractVideo(raw);
  const isVideo = video?.provider === 'youtube' && /youtube\.com|youtu\.be/.test(link);
  const descriptionText = isVideo ? cleanVideoDescription(plainDescription) : plainDescription;
  const image =
    video?.provider === 'youtube' ? { url: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`, isStock: false } : extractImage(raw, feed.category);
  const sentiment = analyzeSentiment(title, isVideo ? descriptionText : plainBody);
  const tags = extractTags(title, isVideo ? descriptionText : plainBody);
  const lang = feed.lang && feed.lang !== 'tr' ? feed.lang : detectLanguage(`${title} ${plainBody}`);

  return {
    id: hashString(key),
    title,
    link,
    author: raw.author ? decodeEntities(stripHtml(raw.author)) : '',
    sourceName: feed.sourceName,
    category: feed.category,
    lang,
    publishedAt,
    summary: truncate(descriptionText || (isVideo ? '' : plainBody), 240),
    contentHtml,
    video,
    country: feed.country || null,
    image: image.url,
    isStockImage: image.isStock,
    stockPool: image.pool || null,
    fallbackImage: categoryImage(feed.category, 800, imageSeed(raw)),
    readingTime: calcReadingTime(plainBody),
    wordCount: plainBody ? plainBody.split(/\s+/).length : 0,
    sentiment: sentiment.key,
    tags,
    searchText: normalizeTr(`${title} ${descriptionText} ${feed.sourceName} ${tags.join(' ')}`),
  };
}

/** Aynı bağlantıya veya aynı başlığa sahip kopyaları ayıklar, yeniden eskiye sıralar. */
export function mergeAndSort(items) {
  const seenIds = new Set();
  const seenTitles = new Set();
  const out = [];
  for (const item of items) {
    const titleKey = normalizeTr(item.title).slice(0, 80);
    if (!item.title || seenIds.has(item.id) || seenTitles.has(titleKey)) continue;
    seenIds.add(item.id);
    seenTitles.add(titleKey);
    out.push(item);
  }
  return spreadStockImages(out.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0)));
}

/**
 * Havuzdan gelen stok kapaklar hash'e göre seçildiği için çakışabilir (9 görsel, 15 haber).
 * Sıralı listede, aynı havuzdan daha yeni bir haberin kullandığı stok görsel havuzdaki
 * bir sonraki boş görselle değiştirilir; havuz tükenince baştan başlanır. Kategori
 * havuzları ve anahtar kelime havuzları (ör. "bitcoin") ayrı ayrı dağıtılır.
 */
function spreadStockImages(items) {
  const used = new Map(); // havuz adı -> kullanılan URL'ler
  return items.map((item) => {
    if (!item.isStockImage || !item.stockPool) return item;
    const pool = stockPoolUrls(item.stockPool);
    if (pool.length < 2) return item;
    const at = pool.indexOf(item.image);
    if (at === -1) return item;
    let taken = used.get(item.stockPool);
    if (!taken || taken.size >= pool.length) used.set(item.stockPool, (taken = new Set()));
    let pick = at;
    while (taken.has(pool[pick])) pick = (pick + 1) % pool.length;
    taken.add(pool[pick]);
    return pick === at ? item : { ...item, image: pool[pick], fallbackImage: pool[pick] };
  });
}

/** Haber listesini arama sorgusu ile filtreler (Türkçe/aksan duyarsız, tüm kelimeler eşleşmeli). */
export function searchNews(items, query) {
  const terms = normalizeTr(query).split(' ').filter(Boolean);
  if (terms.length === 0) return items;
  return items.filter((item) => terms.every((term) => item.searchText.includes(term)));
}

/** Benzer haberler: ortak etiket, ortak anlamlı kelime ve aynı kategori puanı. */
export function findRelated(items, article, limit = 4) {
  const words = new Set(normalizeTr(article.title).split(' ').filter((w) => w.length > 3));
  return items
    .filter((it) => it.id !== article.id)
    .map((it) => {
      let score = 0;
      if (it.category === article.category) score += 1;
      score += it.tags.filter((t) => article.tags.includes(t)).length * 3;
      for (const w of normalizeTr(it.title).split(' ')) if (w.length > 3 && words.has(w)) score += 1.5;
      return { it, score };
    })
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score || (b.it.publishedAt || 0) - (a.it.publishedAt || 0))
    .slice(0, limit)
    .map((x) => x.it);
}
