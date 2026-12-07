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

export function summarize(text, { title = '', count = 3, minLength = 40, maxLength = 320, exclude = [] } = {}) {
  // Hariç tutulanlar ("ne oldu?" cümlesi) ve onların farklı yazılmış tekrarları
  const skip = exclude.filter(Boolean).map((s) => new Set(tokenize(s.replace(/…$/, ''))));
  const repeats = (s) => {
    const tokens = new Set(tokenize(s));
    return skip.some((x) => {
      const inter = [...tokens].filter((t) => x.has(t)).length;
      return inter / Math.max(1, Math.min(tokens.size, x.size)) > 0.6;
    });
  };
  const all = splitSentences(text)
    .map(stripDateline)
    .filter((s) => s.length >= minLength && s.length <= maxLength * 2)
    .filter((s) => !repeats(s));
  const teaserTitle = analyzeHeadline(title).teaser;
  // Dolgu ("abone olmayı unutmayın", "işte detaylar") ve soru cümleleri ("Peki ne kadar?") haber taşımaz
  // Az madde, dolgu maddeden iyidir
  const sentences = all.filter((s) => !isFiller(s));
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
    // Clickbait başlığın merak cümlesini ("...hakemi belli oldu") tekrar eden cümle bilgi taşımaz
    if (teaserTitle && TEASER.test(normalizeTr(sentence))) score -= 0.7;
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

/* ------------------------------------------------------------------ */
/* "Ne oldu?": başlığın sakladığı bilgiyi metinden bulma                */
/* ------------------------------------------------------------------ */

// Başlığın okura sorduğu soru (normalleştirilmiş metinde aranır)
const HEADLINE_ASKS = [
  ['amount', /\b(ne kadar|kac|kac lira|fiyati|fiyatlari|ucreti|ucretleri|maas|maasi|maaslari|zam|zammi|zam orani|ikramiye|ikramiyesi|faiz|faizi|enflasyon|aidat|prim|bedeli|tutari|rakam|rakamlar)\b/],
  ['who', /\b(kim|kimdir|kimin|kime|o isim|hangi isim|unlu isim|yildiz isim|hangi oyuncu|hangi takim|hangi marka|yeni hocasi|yeni teknik direktor|hakemi|hakemleri|hocasi|teknik direktoru|rakibi|rakipleri|kadrosu|11 i|ilk 11|kazanani|kazananlar|sampiyonu|baskani|adayi|yeni transferi)\b/],
  ['why', /\b(neden|nicin|niye|sebebi|nedeni|sebep)\b/],
  ['when', /\b(ne zaman|hangi gun|hangi tarih|tarihi|saat kacta)\b/],
  ['where', /\b(nerede|nereye|nereden|hangi il|hangi sehir|hangi ulke|hangi ilce)\b/],
];
// Merak boşluğu bırakan kalıplar: "bakın", "işte o", "belli oldu", "herkes şaşırdı"
const TEASER = /\b(iste|bakin|o isim|o detay|o ozellik|belli oldu|aciklandi|ortaya cikti|merak edilen|merakla beklenen|herkes|sasirtti|sasirtan|sasirdi|sok|gercek ortaya|perde aralandi|sir|ifsa|inanamayacaksiniz|gorenler|kimse beklemiyordu|bomba|var mi|mi geliyor|yok artik|olay|ortalik karisti|bir anda|flas|olay yaratan|dikkat ceken|inanilmaz|sok eden|tepki ceken|herkesi)\b/;

/** Başlık bir şeyi saklıyor mu, saklıyorsa ne soruyor? */
export function analyzeHeadline(title = '') {
  const n = normalizeTr(title);
  const ask = HEADLINE_ASKS.find(([, re]) => re.test(n))?.[0] || null;
  const question = /\?\s*[!.…]*\s*$/.test(title) || /\?\s+\p{Lu}/u.test(title);
  const asksDirectly = /\b(ne kadar|kac|kim|kimdir|neden|nicin|ne zaman|nerede|var mi|mi)\b/.test(n);
  // Ünlem: Türk spor/magazin sitelerinde merak başlığının en yaygın işareti
  const exclaims = /!/.test(title);
  return { teaser: question || exclaims || TEASER.test(n) || asksDirectly, ask };
}

const FILLER_START = /^(peki|acaba|iste|bakin|merhaba|herkese merhaba|arkadaslar|sevgili|degerli okur|ayrintilar|detaylar|haberin detaylari|devami|giris tarihi|son guncelleme|guncelleme tarihi|yayin tarihi|yayinlanma tarihi|okuma suresi|kaynak|foto|fotograf|editor|haber merkezi)\b/;
const FILLER_ANY = /(detaylar haber|haberin devami|haberimizin devami|iste detaylar|iste o |merak edilen soru|merak ediliyor|merak konusu|merakla bekle|abone ol|takip et|tiklay|yorumlara|sizler icin|sizin icin derledik|gundem oldu|sosyal medyada (gundem|viral|ilgi)|kisa surede (viral|cok sayida)|begenmeyi|izlenme rekoru|kanalimiza|videomuzda|bu videoda|haberimizde|yaniti haber)/;

/** Haber bilgisi taşımayan cümle: soru, selamlama, "detaylar haberimizde" */
function isFiller(sentence) {
  if (/\?\s*["”’]?$/.test(sentence)) return true;
  // Gömülü tweet/Instagram metni: bağlantı, etiket, emoji
  if (/https?:\/\/|(^|\s)[#@][\p{L}\d_]|\p{Extended_Pictographic}/u.test(sentence)) return true;
  const n = normalizeTr(sentence);
  return FILLER_START.test(n) || FILLER_ANY.test(n);
}

const OUTCOME = /\b(acikla\w*|belirle\w*|kazan\w*|kaybet\w*|yuksel\w*|dustu|dusus\w*|geriledi|artt\w*|artis\w*|azal\w*|imzala\w*|onayla\w*|karar\w*|tutukla\w*|gozalti\w*|istifa\w*|hayatini kaybet\w*|oldu(ru|gu)?\w*|yaralan\w*|anlas\w*|ayril\w*|atan\w*|secil\w*|rekor\w*|zam\w*|indirim\w*|satisa\w*|tanit\w*|duyur\w*|yasakla\w*|ceza\w*|mahkum\w*|beraat\w*|transfer\w*|sabit tut\w*|indirdi|getirildi|kaldir\w*|basla\w*|sona er\w*|iptal\w*|ertele\w*|olacak|yapilacak|yapilmayacak|edildi|verildi|yapildi|alindi|cikti|geliyor|gelecek|bildirdi|yonetecek|duduk calacak|gorev yapacak|forma giyecek|oynayacak|katilacak|basliyor|baslayacak)\b/;
const AMOUNT = /\d[\d.,]*\s*(?:%|TL|₺|lira|dolar|euro|avro|milyon|milyar|bin|yıl|ay|gün|kilometre|km|adet|kişi)|(?:%|yüzde|₺|\$|€)\s*\d/iu;
const WHEN = /\b(pazartesi|sali|carsamba|persembe|cuma|cumartesi|pazar|ocak|subat|mart|nisan|mayis|haziran|temmuz|agustos|eylul|ekim|kasim|aralik|yarin|bugun|bu aksam|hafta sonu|gelecek hafta|saat \d+)\b/;
const WHY = /\b(nedeniyle|yuzunden|cunku|dolayi|sebebiyle|gerekcesiyle|nedeni|sebebi|kaynakli|sonucunda|amaciyla)\b/;
const WHERE = /\b\w+(ilinde|ilcesinde|kentinde|sehrinde|ulkesinde|mahallesinde|bolgesinde)\b/;
const INTERROGATIVE = /\b(ne kadar|nedir|neden|nicin|nasil|kac|kimdir|ne zaman|hangi)\b/;
const FULL_NAME = /[\p{Lu}][\p{Ll}’']+\s+[\p{Lu}][\p{Ll}’']+/gu;
const INSTITUTION = /(lig|kupa|federasyon|bakanlig|universite|takim|stad|arena|sampiyon|avrupa|premier|super|milli|kulub|hafta|sezon|baskanlig|meclis|banka|borsa|grubu|elemeler)/;

/** Başlıkta geçmeyen yeni bir kişi/kurum adı ("Marco Rossi", "Joao Pinheiro") var mı? */
function hasNewName(sentence, titleTokens) {
  for (const m of sentence.slice(1).matchAll(FULL_NAME)) {
    if (INSTITUTION.test(normalizeTr(m[0]))) continue;
    if (tokenize(m[0]).some((t) => titleTokens.has(t))) continue;
    return true;
  }
  return false;
}

/**
 * Clickbait önü ("Merakla beklenen karar çıktı: ...") cevabı iki noktadan sonra veriyorsa
 * öndeki merak cümleciğini atar.
 */
function dropTeaserClause(sentence, titleTokens) {
  const at = sentence.indexOf(': ');
  if (at < 12 || sentence.length - at < 40) return sentence;
  const head = sentence.slice(0, at);
  const nHead = normalizeTr(head);
  const headTokens = tokenize(head);
  const echoesTitle = headTokens.length > 0 && headTokens.filter((t) => titleTokens.has(t)).length / headTokens.length >= 0.5;
  if (!(TEASER.test(nHead) || FILLER_ANY.test(nHead) || /yanit buldu|cevap buldu|netlik kazandi|beklenen|merak/.test(nHead) || echoesTitle)) return sentence;
  const rest = sentence.slice(at + 2).trim();
  return rest.charAt(0).toLocaleUpperCase('tr-TR') + rest.slice(1);
}

/**
 * Haberin "ne oldu?" cümlesi: başlığın sorduğu soruyu (ne kadar / kim / neden / ne zaman)
 * en somut biçimde cevaplayan cümle. Clickbait girişleri ("Peki ne kadar?", "İşte detaylar")
 * ve başlığı tekrar eden merak cümleleri elenir; sayı, isim ve sonuç fiili taşıyan cümle öne çıkar.
 * Bulamazsa null döner.
 */
export function headlineAnswer(text, { title = '', maxLength = 300 } = {}) {
  const sentences = splitSentences(text)
    .map(stripDateline)
    .filter((s) => s.length >= 35 && s.length <= 700);
  if (sentences.length === 0) return null;
  const { teaser, ask } = analyzeHeadline(title);
  const titleTokens = new Set(tokenize(title));

  let best = null;
  sentences.slice(0, 25).forEach((raw, index) => {
    const sentence = dropTeaserClause(raw, titleTokens);
    if (isFiller(sentence)) return;
    const n = normalizeTr(sentence);
    const tokens = tokenize(sentence);
    if (tokens.length < 3) return;

    const digits = (sentence.match(/\d+(?:[.,]\d+)?/g) || []).length;
    const names = (sentence.match(/(?<=[\s(“"'])[\p{Lu}][\p{L}’']+/gu) || []).length;
    const hasAmount = AMOUNT.test(sentence);
    const hasOutcome = OUTCOME.test(n);
    const facts = Math.min(digits, 3) * 0.3 + Math.min(names, 4) * 0.15 + (hasOutcome ? 0.6 : 0) + (hasAmount ? 0.4 : 0);

    let score = facts;
    const answers =
      (ask === 'amount' && hasAmount) ||
      (ask === 'who' && hasNewName(sentence, titleTokens)) ||
      (ask === 'why' && WHY.test(n)) ||
      (ask === 'when' && (WHEN.test(n) || /\b\d{1,2}[:.]\d{2}\b/.test(sentence))) ||
      (ask === 'where' && (WHERE.test(n) || names >= 1));
    if (answers) score += ask === 'where' ? 0.6 : ask === 'who' ? 1 : 1.2;
    // Soruyu tekrar eden cümle ("Kargalar ne kadar yaşar, merak ediliyor") cevap değildir
    if (INTERROGATIVE.test(n) && !answers) score -= 1;

    // Konuyla ilgisi: başlıkla ortak kelimeler
    const overlap = titleTokens.size ? tokens.filter((t) => titleTokens.has(t)).length / titleTokens.size : 0;
    score += Math.min(overlap, 0.6) * (teaser ? 1.8 : 1.2);
    // Clickbait başlığın konusuyla hiç ortak kelimesi olmayan cümle cevap olamaz
    if (teaser && titleTokens.size && overlap === 0) score -= 0.6;
    // Başlığı yeni bilgi eklemeden tekrar eden merak cümlesi
    const novelty = tokens.filter((t) => !titleTokens.has(t)).length / tokens.length;
    if (teaser && novelty < 0.35 && digits === 0) score -= 0.8;
    // Cümlenin kendisi de merak cümlesi: "...hakemi belli oldu", "...nedeni ortaya çıktı"
    if (teaser && TEASER.test(n) && !answers) score -= 0.7;
    // Klasik haberde cevap ilk cümlededir; clickbait'te giriş çoğu zaman oyalamadır
    score += (teaser ? 0.35 : 0.9) * Math.max(0, 1 - index / 6);
    if (sentence.length < 50) score -= 0.4;
    if (sentence.length > 280) score -= 0.4;

    if (!best || score > best.score) best = { sentence, score, index, answers };
  });

  if (!best || best.score < 0.9) return null;
  const out = best.sentence.length > maxLength ? `${best.sentence.slice(0, maxLength).replace(/\s+\S*$/, '')}…` : best.sentence;
  // answered: başlığın sorduğu şey (rakam, isim, sebep, saat) bu cümlede var mı
  return { text: out, teaser, ask, answered: !ask || !teaser || Boolean(best.answers) };
}

/**
 * Paragraf/ara başlık bloklarını özetlenecek tek metne çevirir. Noktasız ara başlıklar
 * ("MAÇ ERTELENDİ") sonraki cümleye yapışmasın diye nokta alır.
 */
export function joinBlocks(blocks) {
  return blocks
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => (/[.!?…:;"”’)]$/.test(b) ? b : `${b}.`))
    .join(' ');
}

/**
 * Haber detayı için özet paketi: "ne oldu?" cümlesi + onu tekrar etmeyen özet maddeleri.
 * Çok uzun metinlerde bir madde fazla verilir.
 */
export function digestArticle(text, { title = '' } = {}) {
  const length = (text || '').length;
  const answer = length >= 80 ? headlineAnswer(text, { title }) : null;
  const count = length > 6000 ? 4 : 3;
  const points = length >= 500 ? summarize(text, { title, count, exclude: answer ? [answer.text] : [] }) : [];
  const headline = analyzeHeadline(title);
  // Başlık bir şey saklıyor ama bu metin cevabı vermiyor: haberin tamamına bakmak gerekir
  const unanswered = headline.teaser && (!answer || !answer.answered);
  return { lead: answer?.text || null, points, unanswered, ...headline };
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
