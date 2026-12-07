const ENTITY_MAP = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&lt;': '<',
  '&gt;': '>',
  '&hellip;': '…',
  '&rsquo;': '’',
  '&lsquo;': '‘',
  '&rdquo;': '”',
  '&ldquo;': '“',
  '&ndash;': '–',
  '&mdash;': '—',
};

/** HTML varlıklarını (&amp; &#8217; …) çözer. DOM kullanmaz, güvenlidir. */
export function decodeEntities(text) {
  if (!text) return '';
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&[a-z]+;/gi, (entity) => ENTITY_MAP[entity.toLowerCase()] ?? entity);
}

const BLOCK_BOUNDARY = /(<\/(?:p|div|li|h[1-6]|blockquote|tr|td|th|figcaption|section|article)>|<br\s*\/?>)/gi;

/**
 * HTML'den düz metin üretir.
 * Eski sürüm `div.innerHTML = html` kullanıyordu: bu, `<img onerror>` gibi
 * saldırı kodlarını çalıştırabilir. DOMParser ile üretilen belge "inert"tir:
 * script çalıştırmaz, görsel yüklemez.
 */

export function stripHtml(html) {
  if (!html) return '';
  // Paragraflar birleşip "tuttu.Karar" gibi yapışmasın
  html = String(html).replace(BLOCK_BOUNDARY, '$1 ');
  let text;
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style, noscript, iframe').forEach((el) => el.remove());
    text = doc.body?.textContent || '';
  } else {
    text = decodeEntities(html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' '));
  }
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Türkçe-duyarlı arama normalizasyonu: küçük harf + aksan kaldırma.
 * "İstanbul", "ISTANBUL" ve "istanbul" aynı sonucu verir.
 */
export function normalizeTr(text) {
  if (!text) return '';
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Aksansız yazılmış yaygın Türkçe çekim ekleri ("oyunlar", "işlemcisi", "telefonda")
const WORD_SUFFIX =
  '(?:[iu]|y[iu]|[iu]n|[iu]n[iu]n|n[iu]n|s[iu]|s[iu]n[iu]n|[ae]|y[ae]|n[ae]|d[ae]|t[ae]|nd[ae]|d[ae]n|t[ae]n|nd[ae]n|l[ae]r|l[ae]r[iu]|l[ae]r[iu]n|l[ae]r[iu]nd[ae]|yl[ae]|l[ae]|d[ae]ki|ki)?';

/**
 * Normalleştirilmiş metinde kelime eşleşmesi.
 * 3 harf ve altı kelimeler tam eşleşir ("ai" -> "aile" değil, "ram" -> "Ramazan" değil);
 * uzun kelimeler yalnızca Türkçe eklerle eşleşir ("oyun" -> "oyunlar" evet, "oyuncu" hayır).
 */
export function containsWord(normalizedText, word) {
  const w = normalizeTr(word);
  if (!w) return false;
  const suffix = w.length <= 3 ? '' : WORD_SUFFIX;
  return new RegExp(`(^|\\s)${escapeRegExp(w)}${suffix}(?=\\s|$)`).test(normalizedText);
}

/** Kısa, kararlı bir hash (FNV-1a). Haber ID'leri için kullanılır. */
export function hashString(input) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function truncate(text, max) {
  if (!text || text.length <= max) return text || '';
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > max * 0.6 ? lastSpace : max).trim()}…`;
}

/** Cümlelere böler; kısaltmalar ve ondalık sayılarda bölmez. */
export function splitSentences(text) {
  if (!text) return [];
  const protectedText = text
    .replace(/(\d)\.(\d)/g, '$1<DOT>$2')
    .replace(/\b(Dr|Prof|Doç|Av|St|Mr|Mrs|Ms|vs|vb|Inc|Ltd|No|Jr|Sr|Ar|Gör)\./gi, '$1<DOT>')
    // Sıra sayıları: "1. Lig", "2. Dünya Savaşı" cümle sonu değildir
    .replace(/\b(\d{1,2})\.(\s+)(?=(?:Lig|Dünya|Bölge|Ordu|Kolordu|Cumhurbaşkanı|Sınıf))/gu, '$1<DOT>$2');
  return protectedText
    .split(/(?<=[.!?…])\s+(?=[A-ZÇĞİÖŞÜ0-9"“'‘])/u)
    .map((s) => s.replace(/<DOT>/g, '.').trim())
    .filter(Boolean);
}
