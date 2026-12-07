import { escapeRegExp, normalizeTr, splitSentences } from './text';

// Türkçe + İngilizce durak kelimeleri (anlam taşımayan sık kelimeler)
export const STOPWORDS = new Set(
  `ve veya bugun dun yarin ile ama fakat ancak ki de da mi mu mı mü bu şu o bir iki üç için gibi kadar daha en çok az her hiç
  olan olarak oldu olduğu olduğunu olacak olan olur olsa olmak olması ise ya yani hem ne neden nasıl niye
  sonra önce şimdi artık yine bile diye dedi dediği ifade etti açıkladı belirtti göre karşı üzerine
  ben sen biz siz onlar bunu şunu onu bunun onun bunlar şunlar kendi tüm bütün bazı birçok çeşitli
  yer yıl gün saat ay hafta son yeni ilk büyük küçük var yok değil
  the a an and or but of to in on at for with from by is are was were be been being this that these those
  it its as into about over after before than then there their they them he she his her we our you your
  has have had will would can could should may might not no yes also more most such
  january february march april may june july august september october november december apod
  ocak subat mart nisan mayis haziran temmuz agustos eylul ekim kasim aralik`
    .split(/\s+/)
    .map((w) => normalizeTr(w))
    .filter(Boolean)
);

// Normalleştirilmiş (aksansız) Türkçe çekim ekleri, uzundan kısaya
const SUFFIXES = [
  'larindan', 'lerinden', 'larinin', 'lerinin', 'larina', 'lerine', 'larini', 'lerini', 'larinda', 'lerinde',
  'sinin', 'sinda', 'sinde', 'sini', 'sina', 'sine', 'larin', 'lerin', 'lari', 'leri', 'daki', 'deki',
  'lar', 'ler', 'nin', 'nun', 'dan', 'den', 'tan', 'ten', 'nda', 'nde', 'yla', 'yle', 'ini', 'ina', 'ine',
  'in', 'un', 'ya', 'ye', 'da', 'de', 'ta', 'te', 'si', 'su', 'i', 'u', 'a', 'e',
];

/** Kaba Türkçe kök bulucu: faiz / faizi / faizini -> "faiz" */
export function stemTr(word) {
  for (const suffix of SUFFIXES) {
    if (word.length - suffix.length >= 3 && word.endsWith(suffix)) {
      return word.slice(0, -suffix.length).slice(0, 7);
    }
  }
  return word.slice(0, 7);
}

function tokenize(sentence) {
  return normalizeTr(sentence)
    .split(' ')
    .filter((w) => w.length > 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w))
    .map(stemTr);
}

/**
 * Çıkarımsal özetleme (TextRank benzeri, hafif):
 * - Her cümle kelime frekansıyla puanlanır
 * - Başlıkla örtüşen ve metnin başındaki cümlelere bonus verilir
 * - Birbirine çok benzeyen cümleler elenir
 * En iyi `count` cümle, metindeki sırasıyla döner.
 */
// "AJANSSPOR-HABER ...", "ANKARA (AA) - ..." gibi ajans künyelerini cümle başından atar
const DATELINE = /^(?:[\p{Lu}]{2,}(?:[-\s/][\p{Lu}]{2,})*(?:\s*\([^)]{1,12}\))?\s*[-–—]\s+|[\p{Lu}]{3,}-[\p{Lu}]{3,}\s+)/u;
const stripDateline = (s) => {
  const cleaned = s.replace(DATELINE, '');
  return cleaned.length >= 30 ? cleaned.charAt(0).toLocaleUpperCase('tr-TR') + cleaned.slice(1) : s;
};

export function summarize(text, { title = '', count = 3, minLength = 40, maxLength = 320 } = {}) {
  const sentences = splitSentences(text)
    .map(stripDateline)
    .filter((s) => s.length >= minLength && s.length <= maxLength * 2);
  if (sentences.length === 0) return [];
  if (sentences.length <= count) return sentences;

  const tokenized = sentences.map(tokenize);
  const freq = new Map();
  for (const tokens of tokenized) {
    for (const t of new Set(tokens)) freq.set(t, (freq.get(t) || 0) + 1);
  }
  const maxFreq = Math.max(...freq.values(), 1);
  const titleTokens = new Set(tokenize(title));

  const scored = sentences.map((sentence, index) => {
    const tokens = tokenized[index];
    if (tokens.length === 0) return { sentence, index, score: 0, tokens };
    let score = 0;
    for (const t of tokens) score += (freq.get(t) || 0) / maxFreq;
    score /= Math.sqrt(tokens.length);
    const overlap = tokens.filter((t) => titleTokens.has(t)).length;
    score += overlap * 0.35;
    score += index === 0 ? 0.6 : index === 1 ? 0.15 : 0;
    if (/\d/.test(sentence)) score += 0.1; // somut bilgi (sayı, tarih) içeren cümleler
    return { sentence, index, score, tokens };
  });

  const picked = [];
  for (const candidate of [...scored].sort((a, b) => b.score - a.score)) {
    if (picked.length >= count) break;
    const set = new Set(candidate.tokens);
    const tooSimilar = picked.some((p) => {
      const inter = p.tokens.filter((t) => set.has(t)).length;
      return inter / Math.max(1, Math.min(p.tokens.length, set.size)) > 0.6;
    });
    if (!tooSimilar) picked.push(candidate);
  }

  return picked
    .sort((a, b) => a.index - b.index)
    .map((p) => (p.sentence.length > maxLength ? `${p.sentence.slice(0, maxLength).trim()}…` : p.sentence));
}

/**
 * Gündemdeki konular: başlıklarda en çok geçen anlamlı kelime ve ikili ifadeler.
 * Özel isimler (büyük harfle başlayan) ekstra puan alır.
 */
const PHRASES = ['Yapay Zeka', 'Süper Lig', 'Şampiyonlar Ligi', 'Avrupa Ligi', 'Merkez Bankası', 'Milli Takım', 'Beyaz Saray', 'Elektrikli Araç'].map(
  (label) => ({ label, key: normalizeTr(label), re: new RegExp(label.replace(/\s+/g, '\\s+'), 'iu') })
);

export function trendingTopics(items, limit = 8) {
  const counts = new Map();
  const display = new Map();

  const add = (key, label, weight) => {
    counts.set(key, (counts.get(key) || 0) + weight);
    if (!display.has(key)) display.set(key, label);
  };

  for (const item of items) {
    const seen = new Set();
    // Kaynağın kendi adı ve alan adları konu değildir ("… | OTOPARK.com" -> "OTOPARK", "com")
    let title = item.title.replace(/\b[\p{L}\d-]+\.(?:com|net|org|tv)(?:\.tr)?\b/giu, ' | ');
    if (item.sourceName) title = title.replace(new RegExp(escapeRegExp(item.sourceName), 'gi'), ' | ');
    // Küçük harfle yazılsa da tek kavram olan ifadeler
    for (const phrase of PHRASES) {
      if (phrase.re.test(title)) {
        add(phrase.key, phrase.label, 2.5);
        seen.add(phrase.key);
        title = title.replace(phrase.re, ' | ');
      }
    }
    const segments = title.replace(/[“”"‘’'`]/g, "'").split(/\s*[,.:;!?()[\]{}|–—-]+\s*/);
    for (const segment of segments) {
    const rawWords = segment
      .split(/\s+/)
      .map((w) => w.replace(/'.*$/, '')) // Türkçe ek: "Galatasaray'ın" -> "Galatasaray"
      .filter(Boolean);

    for (let i = 0; i < rawWords.length; i++) {
      const word = rawWords[i];
      const key = normalizeTr(word);
      if (key.length < 3 || STOPWORDS.has(key) || /^\d+$/.test(key)) continue;
      const isProper = /^\p{Lu}/u.test(word) && i > 0;
      if (!seen.has(key)) {
        add(key, word, isProper ? 1.5 : 0.6);
        seen.add(key);
      }
      const next = rawWords[i + 1];
      if (next && /^\p{Lu}/u.test(word) && /^\p{Lu}/u.test(next)) {
        const nk = normalizeTr(next);
        if (nk.length >= 3 && !STOPWORDS.has(nk)) {
          const bigramKey = `${key} ${nk}`;
          if (!seen.has(bigramKey)) {
            add(bigramKey, `${word} ${next}`, 2.2);
            seen.add(bigramKey);
          }
        }
      }
    }
    }
  }

  const ranked = [...counts.entries()].filter(([, c]) => c >= 2.5).sort((a, b) => b[1] - a[1]);
  const result = [];
  for (const [key] of ranked) {
    // "Arda Güler" seçildiyse tek başına "Güler"i tekrar gösterme
    if (result.some((r) => r.key.includes(key) || key.includes(r.key))) continue;
    result.push({ key, label: display.get(key), score: counts.get(key) });
    if (result.length >= limit) break;
  }
  return result;
}
