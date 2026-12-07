import { splitSentences } from './text';

/**
 * Sesli okuma için metin hazırlığı: ses motorlarının kötü okuduğu kalıpları
 * konuşma diline çevirir ve metni kısa, cümle sınırında biten parçalara böler.
 */

// Google ağ sesleri ~15 sn'den uzun cümleleri kesiyor; 160 karakter ≈ 10-12 sn
const MAX_SEGMENT = 160;

const TR_UNITS = [
  [/(\d)\s?(?:TL|₺)(?![\p{L}])/gu, '$1 lira'],
  [/(?:₺)\s?(\d[\d.,]*)/gu, '$1 lira'],
  [/\$\s?(\d[\d.,]*)/g, '$1 dolar'],
  [/(\d[\d.,]*)\s?\$/g, '$1 dolar'],
  [/€\s?(\d[\d.,]*)/g, '$1 avro'],
  [/(\d[\d.,]*)\s?€/g, '$1 avro'],
  [/%\s?(\d+(?:[.,]\d+)?)/g, 'yüzde $1'],
  [/(\d+(?:[.,]\d+)?)\s?%/g, 'yüzde $1'],
  [/(\d)\s?km\/s(?![\p{L}])/gu, '$1 kilometre hız'],
  [/(\d)\s?km(?![\p{L}])/gu, '$1 kilometre'],
  [/(\d)\s?kg(?![\p{L}])/gu, '$1 kilogram'],
  [/(\d)\s?bg(?![\p{L}])/gu, '$1 beygir'],
  [/(\d)\s?hp(?![\p{L}])/giu, '$1 beygir'],
  [/(\d)\s?Nm(?![\p{L}])/gu, '$1 newtonmetre'],
  [/(\d)\s?kWh(?![\p{L}])/gu, '$1 kilovatsaat'],
  [/(\d)\s?kW(?![\p{L}])/gu, '$1 kilovat'],
  // Uzatma dakikası ve skorlar: "90+3" -> "90 artı 3", "6-2" -> "6 2"
  [/(\d)\+(\d)/g, '$1 artı $2'],
  [/(?<![\d.,])(\d{1,2})\s?[-–]\s?(\d{1,2})(?![\d.,])/g, '$1 $2'],
  [/\bvb\./gi, 've benzeri'],
  [/\bvs\./gi, 'vesaire'],
  [/\bProf\./g, 'Profesör'],
  [/\bDoç\./g, 'Doçent'],
  [/\bDr\./g, 'Doktor'],
];

/** Ortak temizlik: emoji, madde işaretleri, bağlantılar, etiketler */
function clean(text) {
  return text
    .replace(/https?:\/\/\S+|www\.\S+/g, ' ')
    .replace(/[\p{Extended_Pictographic}️‍]/gu, ' ')
    .replace(/[▪▫•►▶●■□◆◇★☆✓✔→←↑↓|]/g, ' ')
    .replace(/(^|\s)[#@](?=\p{L})/gu, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * BÜYÜK HARFLİ başlıklar harf harf okunmasın. Art arda büyük harfli kelimeler ("SON DAKİKA")
 * bütün halinde, tek başına duran 5+ harfli kelimeler normal yazıma çevrilir; tek başına
 * duran kısa kısaltmalar (ABD, TBMM, NATO) korunur.
 */
function softenCaps(text, locale) {
  const soft = (w) => w[0] + w.slice(1).toLocaleLowerCase(locale);
  return text
    .replace(/(?<!\p{L})\p{Lu}{2,}(?:\s+\p{Lu}{2,})+(?!\p{L})/gu, (run) => run.replace(/\p{Lu}+/gu, soft))
    .replace(/(?<!\p{L})\p{Lu}{5,}(?!\p{L})/gu, soft);
}

export function normalizeForSpeech(text, lang = 'tr-TR') {
  let out = clean(text || '');
  const locale = lang.slice(0, 2);
  out = softenCaps(out, locale);
  if (locale === 'tr') for (const [re, to] of TR_UNITS) out = out.replace(re, to);
  return out.replace(/\s+/g, ' ').trim();
}

/** Uzun cümleyi virgülde (virgül korunarak), gerekirse boşlukta böler */
function splitLong(sentence, max) {
  if (sentence.length <= max) return [sentence];
  const out = [];
  let current = '';
  for (const part of sentence.split(/(?<=[,;:])\s+/)) {
    if (current && (current + ' ' + part).length > max) {
      out.push(current);
      current = '';
    }
    current = current ? `${current} ${part}` : part;
  }
  if (current) out.push(current);
  // Virgülsüz çok uzun parçalar: kelime sınırında böl
  return out.flatMap((p) => {
    if (p.length <= max * 1.4) return [p];
    const words = p.split(' ');
    const pieces = [];
    let buf = '';
    for (const w of words) {
      if (buf && (buf + ' ' + w).length > max) {
        pieces.push(buf);
        buf = '';
      }
      buf = buf ? `${buf} ${w}` : w;
    }
    if (buf) pieces.push(buf);
    return pieces;
  });
}

/**
 * Bloklar (başlık, paragraflar) -> okunacak parçalar: [{ text, block }]
 * Her blok noktalama ile biter: ara başlıklar bir sonraki cümleye yapışık okunmaz.
 */
export function buildSpeechSegments(blocks, lang = 'tr-TR', max = MAX_SEGMENT) {
  const segments = [];
  blocks.forEach((raw, block) => {
    let text = normalizeForSpeech(raw, lang);
    if (!text) return;
    if (!/[.!?…:;]$/.test(text)) text += '.';
    for (const sentence of splitSentences(text)) {
      for (const piece of splitLong(sentence, max)) if (piece.trim()) segments.push({ text: piece.trim(), block });
    }
  });
  return segments;
}

/**
 * Sesleri kaliteye göre puanlar. Doğal/nöral ağ sesleri (Edge "Online (Natural)",
 * Safari "Premium/Enhanced", Android Google) önde; kompakt sistem sesleri sonda.
 */
export function rankVoices(voices, lang = 'tr-TR') {
  const want = lang.toLowerCase();
  const prefix = want.slice(0, 2);
  const score = (v) => {
    const vl = (v.lang || '').toLowerCase().replace('_', '-');
    if (!vl.startsWith(prefix)) return -1;
    let s = vl === want ? 10 : 5;
    if (/natural|neural|online/i.test(v.name)) s += 40;
    if (/premium/i.test(v.name)) s += 30;
    if (/enhanced|gelişmiş|geliştirilmiş/i.test(v.name)) s += 25;
    if (/google/i.test(v.name)) s += 20;
    if (v.localService === false) s += 5;
    if (/compact|eloquence/i.test(v.name)) s -= 10;
    return s;
  };
  return voices
    .map((v) => ({ voice: v, score: score(v) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.voice);
}

/** Doğal ses sayılır mı (kalite ipucu göstermek için) */
export const isHighQualityVoice = (v) => !!v && /natural|neural|online|premium|enhanced|gelişmiş|google/i.test(v.name);

/** Ses listesinde okunur ad: "Microsoft Emel Online (Natural) - Turkish (Turkey)" -> "Emel (doğal)" */
export function voiceLabel(v) {
  if (!v) return '';
  const name = v.name
    .replace(/^Microsoft\s+/i, '')
    .replace(/\s+-\s+.*$/, '')
    .replace(/\s+Online/i, '');
  const quality = /natural|neural/i.test(name) ? 'doğal' : /premium/i.test(name) ? 'premium' : /enhanced|gelişmiş|geliştirilmiş/i.test(name) ? 'gelişmiş' : /compact/i.test(name) ? 'kompakt' : '';
  const base = name.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  return quality ? `${base} (${quality})` : base;
}
