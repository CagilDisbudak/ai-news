/**
 * Sohbet asistanı için sorgu çözümleme: lig, takım, oyuncu, tarih ve arama
 * terimi tespiti. Türkçe ekler ("Fener'in", "fenerin", "Barcelona'nın",
 * "Süper Lig'de") ve kısaltmalar (GS, FB, BJK, PSG) desteklenir.
 */
import { LEAGUES } from '../services/sportsService';
import { stemTr, STOPWORDS } from './summarize';
import { escapeRegExp, normalizeTr } from './text';

/* ------------------------------------------------------------------ */
/* Temel eşleştirme                                                    */
/* ------------------------------------------------------------------ */

// normalizeTr kesme işaretini boşluğa çevirir ("Barcelona'nın" → "barcelona nin");
// bitişik yazılan ekler için de ("fenerin") izin verilen ekler:
const CASE_SUFFIX = '(?:n[iu]n|[iu]n|y[iu]|[iu]|y[ae]|n[ae]|[ae]|nd[ae]|d[ae]|t[ae]|nd[ae]n|d[ae]n|t[ae]n|yl[ae]|l[ae]|l[iu]|c[iu]|l[ae]r|l[ae]r[iu]|ll[ae]|y[iu]n)?';

/** Kelime başında eşleşir (ekli halleri de yakalar): has('haberleri goster', ['haber']) */
export function has(q, phrases) {
  return phrases.some((p) => new RegExp(`(^|\\s)${escapeRegExp(normalizeTr(p))}`).test(q));
}

/** Tam kelime eşleşmesi */
export function hasWord(q, words) {
  return words.some((w) => new RegExp(`(^|\\s)${escapeRegExp(normalizeTr(w))}(\\s|$)`).test(q));
}

/** İfade + isteğe bağlı Türkçe hâl eki; eşleşmenin konumunu döner (yoksa -1) */
export function findPhrase(q, phrase, { exact = false } = {}) {
  const re = new RegExp(`(^|\\s)(${escapeRegExp(phrase)})${exact ? '' : CASE_SUFFIX}(?=\\s|$)`);
  const m = re.exec(q);
  return m ? { index: m.index + m[1].length, length: m[0].length - m[1].length } : null;
}

const mask = (q, hit) => q.slice(0, hit.index) + ' '.repeat(hit.length) + q.slice(hit.index + hit.length);

/* ------------------------------------------------------------------ */
/* Lig                                                                 */
/* ------------------------------------------------------------------ */

const LEAGUE_ALIASES = [
  ['uefa.champions', ['sampiyonlar ligi', 'champions league', 'sampiyonlar', 'ucl']],
  ['uefa.europa.conf', ['konferans ligi', 'konferans', 'conference league']],
  ['uefa.europa', ['avrupa ligi', 'europa league', 'europa', 'uel']],
  ['eng.1', ['premier lig', 'premier league', 'premier', 'ingiltere ligi', 'ingiltere', 'ingiliz ligi', 'epl']],
  ['esp.1', ['la liga', 'laliga', 'ispanya ligi', 'ispanya']],
  ['ger.1', ['bundesliga', 'almanya ligi', 'almanya']],
  ['ita.1', ['serie a', 'italya ligi', 'italya']],
  ['fra.1', ['ligue 1', 'fransa ligi', 'fransa']],
  ['tur.1', ['super lig', 'superlig', 'turkiye ligi', 'trendyol super lig']],
];

export function detectLeague(q) {
  for (const [id, aliases] of LEAGUE_ALIASES) if (has(q, aliases)) return id;
  return null;
}

export const leagueOf = (id) => LEAGUES.find((l) => l.id === id) || null;
export const DOMESTIC_LEAGUES = LEAGUES.filter((l) => l.domestic).map((l) => l.id);

/* ------------------------------------------------------------------ */
/* Takım                                                               */
/* ------------------------------------------------------------------ */

/*
 * Lakap ve kısaltmalar: [lig, ESPN adında geçen kök, takma adlar]. Diğer bütün
 * takımlar puan durumundaki adlarıyla (dinamik dizin) tanınır. Şehir adlarıyla
 * karışabilecek takma adlar ("Samsun", "Konya", "Paris") bilinçli olarak yok.
 */
const TEAM_NICKNAMES = [
  ['tur.1', 'galatasaray', ['galatasaray', 'gs', 'cimbom', 'gala']],
  ['tur.1', 'fenerbahce', ['fenerbahce', 'fener', 'fb', 'kanarya']],
  ['tur.1', 'besiktas', ['besiktas', 'bjk', 'kara kartal']],
  ['tur.1', 'trabzonspor', ['trabzonspor', 'trabzon', 'ts', 'bordo mavililer']],
  ['tur.1', 'basaksehir', ['basaksehir', 'ibfk', 'istanbul basaksehir']],
  ['tur.1', 'karagumruk', ['karagumruk', 'fatih karagumruk']],
  ['tur.1', 'rizespor', ['rizespor', 'caykur rizespor']],
  ['tur.1', 'erzurum', ['erzurumspor', 'erzurum bb']],
  ['eng.1', 'manchester united', ['manchester united', 'man united', 'man utd', 'united', 'manu']],
  ['eng.1', 'manchester city', ['manchester city', 'man city', 'city', 'mancity']],
  ['eng.1', 'tottenham', ['tottenham', 'spurs']],
  ['eng.1', 'aston villa', ['aston villa', 'villa']],
  ['eng.1', 'nottingham', ['nottingham forest', 'nottingham']],
  ['eng.1', 'wolverhampton', ['wolverhampton', 'wolves']],
  ['eng.1', 'newcastle', ['newcastle']],
  ['eng.1', 'west ham', ['west ham']],
  ['esp.1', 'real sociedad', ['real sociedad', 'sociedad']],
  ['esp.1', 'atletico', ['atletico madrid', 'atletico', 'atleti']],
  ['esp.1', 'real madrid', ['real madrid', 'real', 'madrid']],
  ['esp.1', 'barcelona', ['barcelona', 'barca', 'barsa']],
  ['esp.1', 'athletic', ['athletic bilbao', 'athletic club', 'bilbao']],
  ['ger.1', 'bayern', ['bayern munih', 'bayern munich', 'bayern']],
  ['ger.1', 'dortmund', ['borussia dortmund', 'dortmund', 'bvb']],
  ['ger.1', 'leverkusen', ['bayer leverkusen', 'leverkusen']],
  ['ger.1', 'leipzig', ['rb leipzig', 'leipzig']],
  ['ita.1', 'juventus', ['juventus', 'juve']],
  ['ita.1', 'internazionale', ['inter milan', 'internazionale', 'inter']],
  ['ita.1', 'milan', ['ac milan', 'milan']],
  ['ita.1', 'napoli', ['napoli']],
  ['fra.1', 'paris saint germain', ['paris saint germain', 'psg']],
  ['fra.1', 'marseille', ['marseille', 'marsilya']],
];

// Yalnızca futbol bağlamında takım sayılan lakaplar ("Kartal'da yangın" Beşiktaş değil)
const SPORTS_ONLY_NICKNAMES = [
  ['tur.1', 'besiktas', ['kartal']],
  ['tur.1', 'galatasaray', ['aslan']],
  ['tur.1', 'samsunspor', ['samsun']],
  ['tur.1', 'konyaspor', ['konya']],
  ['tur.1', 'rizespor', ['rize']],
  ['tur.1', 'antalyaspor', ['antalya']],
  ['tur.1', 'kayserispor', ['kayseri']],
  ['tur.1', 'alanyaspor', ['alanya']],
  ['tur.1', 'kocaelispor', ['kocaeli']],
  ['tur.1', 'eyupspor', ['eyup']],
  ['fra.1', 'paris saint germain', ['paris']],
];

// Takım adı sanılmaması gereken yaygın kelimeler (ESPN kısa adlarından türeyebilir)
const TEAM_KEY_BLOCK = new Set(['fc', 'cf', 'ac', 'sc', 'sk', 'spor', 'club', 'city', 'united', 'real', 'athletic', 'sporting']);

const stripClub = (n) => n.replace(/\b(fc|cf|afc|sk|fk|sfk|ac|as|ss|calcio|1 fc)\b/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Puan durumlarından takım dizini kurar.
 * @param {Record<string, Array<{teamId, name, fullName}>>} rowsByLeague
 */
export function buildTeamIndex(rowsByLeague) {
  const teams = [];
  for (const [leagueId, rows] of Object.entries(rowsByLeague)) {
    for (const r of rows || []) teams.push({ leagueId, teamId: String(r.teamId), name: r.name, fullName: r.fullName || r.name, row: r });
  }
  const keys = [];
  const add = (key, team, exact = false) => {
    const k = normalizeTr(key);
    if (k.length < 2 || TEAM_KEY_BLOCK.has(k)) return;
    keys.push({ key: k, team, exact: exact || k.length <= 3 });
  };
  for (const t of teams) {
    add(t.name, t);
    add(t.fullName, t);
    add(stripClub(normalizeTr(t.fullName)), t);
  }
  const addNicknames = (list, sportsOnly) => {
    for (const [leagueId, stem, aliases] of list) {
      const team = teams.find((t) => t.leagueId === leagueId && normalizeTr(`${t.name} ${t.fullName}`).includes(stem));
      if (!team) continue;
      for (const a of aliases) {
        const k = normalizeTr(a);
        keys.push({ key: k, team, exact: k.length <= 3, sportsOnly });
      }
    }
  };
  addNicknames(TEAM_NICKNAMES, false);
  addNicknames(SPORTS_ONLY_NICKNAMES, true);
  // Uzun anahtar önce: "real sociedad" "real"den, "manchester city" "city"den önce
  const seen = new Set();
  const unique = keys.filter((k) => {
    const id = `${k.key}|${k.team.leagueId}:${k.team.teamId}`;
    return seen.has(id) ? false : seen.add(id);
  });
  unique.sort((a, b) => b.key.length - a.key.length);
  return { teams, keys: unique };
}

/** Sorgudaki takımlar, geçtikleri sırayla (aynı takım bir kez). sporty: futbol bağlamı var mı */
export function detectTeams(q, index, { sporty = true } = {}) {
  if (!index) return [];
  let rest = ` ${q} `;
  const found = [];
  for (const { key, team, exact, sportsOnly } of index.keys) {
    if (sportsOnly && !sporty) continue;
    const hit = findPhrase(rest, key, { exact });
    if (!hit) continue;
    rest = mask(rest, hit);
    if (!found.some((f) => f.team === team)) found.push({ team, index: hit.index });
  }
  return found.sort((a, b) => a.index - b.index).map((f) => f.team);
}

/** Dizin yüklemeden önce: sorgu bilinen bir takım lakabı içeriyor mu? (ucuz ön kontrol) */
export function mentionsKnownTeam(q) {
  return TEAM_NICKNAMES.some(([, , aliases]) => aliases.some((a) => findPhrase(` ${q} `, normalizeTr(a), { exact: a.length <= 3 })));
}

/* ------------------------------------------------------------------ */
/* Oyuncu                                                              */
/* ------------------------------------------------------------------ */

/** Gol/asist listelerinden oyuncu dizini (tam ad + benzersiz soyad) */
export function buildPlayerIndex(leadersByLeague) {
  const players = new Map();
  for (const [leagueId, data] of Object.entries(leadersByLeague)) {
    for (const p of [...(data?.goals || []), ...(data?.assists || [])]) {
      if (!p?.id || !p.name) continue;
      const key = `${leagueId}:${p.id}`;
      const prev = players.get(key);
      players.set(key, { ...prev, ...p, leagueId, goals: Math.max(prev?.goals || 0, p.goals || 0), assists: Math.max(prev?.assists || 0, p.assists || 0) });
    }
  }
  const list = [...players.values()];
  const lastCount = new Map();
  for (const p of list) {
    const last = normalizeTr(p.name).split(' ').pop();
    lastCount.set(last, (lastCount.get(last) || 0) + 1);
  }
  const keys = [];
  for (const p of list) {
    const full = normalizeTr(p.name);
    keys.push({ key: full, player: p });
    const parts = full.split(' ');
    const last = parts[parts.length - 1];
    if (parts.length > 1 && last.length >= 4 && lastCount.get(last) === 1) keys.push({ key: last, player: p });
  }
  keys.sort((a, b) => b.key.length - a.key.length);
  return { players: list, keys };
}

export function detectPlayer(q, index) {
  if (!index) return null;
  for (const { key, player } of index.keys) if (findPhrase(` ${q} `, key)) return player;
  return null;
}

/* ------------------------------------------------------------------ */
/* Tarih                                                               */
/* ------------------------------------------------------------------ */

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const WEEKDAYS = ['pazar', 'pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi'];

/**
 * Sorgudaki gün ifadesi → { start, days, label }. Yoksa null.
 * "dün", "yarın", "öbür gün", "hafta sonu", "bu hafta", "cumartesi"…
 */
export function detectDay(q, now = new Date()) {
  const today = startOfDay(now);
  const day = (offset, label) => ({ start: addDays(today, offset), days: 1, label, offset });
  if (has(q, ['evvelsi gun', 'onceki gun', 'iki gun once'])) return day(-2, 'önceki gün');
  if (hasWord(q, ['dun', 'dunku', 'dunki', 'dun aksam', 'dun gece'])) return day(-1, 'dün');
  if (has(q, ['obur gun', 'ertesi gun', 'iki gun sonra'])) return day(2, 'öbür gün');
  if (hasWord(q, ['yarin', 'yarinki', 'yarina'])) return day(1, 'yarın');
  if (has(q, ['hafta sonu', 'haftasonu'])) {
    const dow = today.getDay();
    const toSat = dow === 0 ? -1 : 6 - dow;
    return { start: addDays(today, toSat), days: dow === 0 ? 1 : 2, label: 'hafta sonu', offset: toSat };
  }
  if (has(q, ['gecen hafta'])) return { start: addDays(today, -7), days: 7, label: 'geçen hafta', offset: -7 };
  if (has(q, ['bu hafta', 'onumuzdeki gunler', 'bu hafta icinde'])) return { start: today, days: 7, label: 'bu hafta', offset: 0 };
  if (hasWord(q, ['bugun', 'bugunku', 'bu aksam', 'bu gece', 'simdi', 'su an', 'canli'])) return day(0, 'bugün');
  for (let i = 0; i < WEEKDAYS.length; i++) {
    // "pazar" tek başına çok anlamlı: yalnızca "pazar günü" / "pazar akşamı"
    const name = WEEKDAYS[i];
    const re = name === 'pazar' ? /(^|\s)pazar (gunu|aksami|gecesi)/ : new RegExp(`(^|\\s)${name}(\\s|$| gunu)`);
    if (re.test(q)) {
      const diff = (i - today.getDay() + 7) % 7;
      return day(diff, WEEKDAYS[i]);
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Arama terimi                                                        */
/* ------------------------------------------------------------------ */

const FILLER = new Set(
  `haber haberi haberler haberleri haberlerini haberlerde hakkinda hakkindaki ilgili ile alakali konusunda dair son guncel en yeni
  bana bize goster getir ver soyle anlat listele bul ara arat aramak acaba lutfen peki simdi hemen bir sey seyler neler ne nedir
  nasil kac mi mu var yok oldu oluyor olmus olan gelisme gelismeler gelismeleri durum durumu bugun dun yarin bu su o neymis
  hangi kim kimdir nerede neresi nereye zaman icin gibi midir mudur misin musun istiyorum ogrenmek merak ediyorum ozet ozetle ozetler
  ozetini kisaca kisa`
    .split(/\s+/)
    .filter(Boolean),
);

/** Haber araması için anlamlı terimler (ekleri kırpılmış) */
export function searchTerms(q) {
  return q
    .split(' ')
    .filter((w) => w.length >= 2 && !FILLER.has(w) && !STOPWORDS.has(w) && !/^\d+$/.test(w))
    .map((w) => (w.length >= 6 ? stemTr(w) : w));
}

/** Vikipedi sorgusu: Türkçe karakterleri koruyarak soru kelimelerini atar */
export function wikiQuery(raw) {
  return raw
    .replace(/[?!.,;:"“”]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/['’].*$/, ''))
    .filter((w) => w && !FILLER.has(normalizeTr(w)) && !STOPWORDS.has(normalizeTr(w)))
    .join(' ')
    .trim();
}
