import { cachedJSON, isProxied } from './http';

const ESPN = 'https://site.api.espn.com/apis';

// domestic: çift devreli lig (sezon sonu simülasyonu ve toplam maç sayısı hesabı için)
export const LEAGUES = [
  { id: 'tur.1', name: 'Süper Lig', flag: '🇹🇷', domestic: true },
  { id: 'uefa.champions', name: 'Şampiyonlar Ligi', flag: '🇪🇺', domestic: false, phaseGames: 8 },
  { id: 'uefa.europa', name: 'Avrupa Ligi', flag: '🇪🇺', domestic: false, phaseGames: 8 },
  { id: 'uefa.europa.conf', name: 'Konferans Ligi', flag: '🇪🇺', domestic: false, phaseGames: 6 },
  { id: 'eng.1', name: 'Premier Lig', flag: '🏴', domestic: true },
  { id: 'esp.1', name: 'La Liga', flag: '🇪🇸', domestic: true },
  { id: 'ger.1', name: 'Bundesliga', flag: '🇩🇪', domestic: true },
  { id: 'ita.1', name: 'Serie A', flag: '🇮🇹', domestic: true },
  { id: 'fra.1', name: 'Ligue 1', flag: '🇫🇷', domestic: true },
];

export const leagueById = (id) => LEAGUES.find((l) => l.id === id) || LEAGUES[0];

/** Sezondaki toplam lig maçı (takım başına) */
export function totalLeagueGames(leagueId, teamCount) {
  const league = leagueById(leagueId);
  if (!league.domestic) return league.phaseGames || 8;
  return Math.max(0, (teamCount - 1) * 2);
}

const ZONE_TR = {
  'Champions League': 'Şampiyonlar Ligi',
  'Champions League qualifying': 'ŞL Eleme',
  'Europa League': 'Avrupa Ligi',
  'Europa League qualifying': 'AL Eleme',
  'Conference League': 'Konferans Ligi',
  'Conference League qualifying': 'KL Eleme',
  'Conference League play-offs': 'KL Play-off',
  Relegation: 'Küme Düşme',
  Relegated: 'Küme Düşme',
  'Relegation playoff': 'Düşme Play-off',
  'Relegation play-off': 'Düşme Play-off',
  'Promotion playoff': 'Play-off',
  'Round of 16': 'Son 16',
  'Knockout round play-offs': 'Play-off Turu',
  Eliminated: 'Elendi',
  // Geçmiş sezonların notları (eski kupa formatları dahil)
  'Qualifies for round of 16': 'Son 16',
  'Qualifies for round of 32': 'Son 32',
  'Qualifies for knockout round playoffs': 'Play-off Turu',
  'Knockout phase playoffs - seeded': 'Play-off (seri başı)',
  'Knockout phase playoffs - unseeded': 'Play-off',
  'Europa League knockout round playoffs': 'AL Play-off Turu',
  'Drops into Europa League': 'Avrupa Ligi',
  'Drops to Europa Conference League knockout round playoffs': 'KL Play-off Turu',
  'Europa Conference League': 'Konferans Ligi',
  'Europa Conference League qualifying': 'KL Eleme',
  'Relegation via playoff': 'Düşme Play-off',
  'Relegation via playoffs': 'Düşme Play-off',
  'Relegated via playoff': 'Düşme Play-off',
};
export const zoneLabel = (zone) => (zone ? ZONE_TR[zone] || zone : null);
export const isEuropeZone = (zone) => /champions|europa|conference/i.test(zone || '');
export const isRelegationZone = (zone) => /relegat/i.test(zone || '');

const STATUS_TR = {
  STATUS_SCHEDULED: null, // saat gösterilir
  STATUS_FIRST_HALF: 'İlk Yarı',
  STATUS_SECOND_HALF: 'İkinci Yarı',
  STATUS_HALFTIME: 'Devre Arası',
  STATUS_IN_PROGRESS: 'Canlı',
  STATUS_EXTRA_TIME: 'Uzatma',
  STATUS_SHOOTOUT: 'Penaltılar',
  STATUS_FULL_TIME: 'MS',
  STATUS_FINAL: 'MS',
  STATUS_FINAL_AET: 'MS (Uzt.)',
  STATUS_FINAL_PEN: 'MS (Pen.)',
  STATUS_POSTPONED: 'Ertelendi',
  STATUS_CANCELED: 'İptal',
  STATUS_ABANDONED: 'Yarıda Kaldı',
  STATUS_DELAYED: 'Gecikmeli',
  STATUS_SUSPENDED: 'Durduruldu',
};

const DETAIL_TR = {
  Goal: 'Gol',
  'Goal - Header': 'Gol (Kafa)',
  'Goal - Free-kick': 'Gol (Frikik)',
  'Penalty - Scored': 'Gol (Penaltı)',
  'Own Goal': 'Kendi Kalesine',
  'Yellow Card': 'Sarı Kart',
  'Red Card': 'Kırmızı Kart',
};

// ESPN Türk takımlarını ASCII yazıyor; okunurluk için Türkçe karşılıkları
const TEAM_TR = {
  Besiktas: 'Beşiktaş',
  Fenerbahce: 'Fenerbahçe',
  Genclerbirligi: 'Gençlerbirliği',
  Eyupspor: 'Eyüpspor',
  'Istanbul Basaksehir': 'Başakşehir',
  Basaksehir: 'Başakşehir',
  Goztepe: 'Göztepe',
  Kasimpasa: 'Kasımpaşa',
  'Fatih Karagumruk': 'Karagümrük',
  Karagumruk: 'Karagümrük',
  'Caykur Rizespor': 'Çaykur Rizespor',
  'Erzurum BB': 'Erzurumspor',
  Bodrumspor: 'Bodrum FK',
  'Sivasspor': 'Sivasspor',
  'Hatayspor': 'Hatayspor',
};

/** Kısa ad kırpılmışsa ("Genclerbirli") tam adı kullanır, Türkçe yazıma çevirir. */
export function teamName(team) {
  if (!team) return '—';
  const full = team.displayName || team.shortDisplayName || '—';
  const name = full.length <= 16 ? full : team.shortDisplayName || full;
  return TEAM_TR[name] || TEAM_TR[full] || name;
}

export const yyyymmdd = (date) =>
  `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;

function mapCompetitor(c) {
  if (!c) return null;
  return {
    id: c.team?.id,
    name: teamName(c.team),
    fullName: c.team?.displayName || c.team?.shortDisplayName || '—',
    abbr: c.team?.abbreviation || '',
    logo: c.team?.logo || c.team?.logos?.[0]?.href || '',
    // Scoreboard'da düz değer, takım fikstüründe nesne olabilir
    score: c.score == null ? null : typeof c.score === 'object' ? c.score.displayValue ?? null : c.score,
    winner: !!c.winner,
    form: c.form || '',
    record: c.records?.[0]?.summary || '',
  };
}

function mapEvent(event, leagueId) {
  const comp = event.competitions?.[0] || {};
  const status = comp.status || event.status || {};
  const type = status.type || {};
  const home = mapCompetitor(comp.competitors?.find((c) => c.homeAway === 'home'));
  const away = mapCompetitor(comp.competitors?.find((c) => c.homeAway === 'away'));
  const statusLabel = STATUS_TR[type.name] !== undefined ? STATUS_TR[type.name] : type.shortDetail;
  const keyEvents = (comp.details || [])
    .filter((d) => /goal|card|penalty - scored/i.test(d.type?.text || ''))
    .map((d) => ({
      type: DETAIL_TR[d.type?.text] || d.type?.text,
      isGoal: /goal|penalty - scored/i.test(d.type?.text || ''),
      isRed: /red/i.test(d.type?.text || ''),
      minute: d.clock?.displayValue || '',
      player: d.athletesInvolved?.[0]?.displayName || '',
      teamId: d.team?.id,
    }));

  return {
    id: event.id,
    leagueId,
    date: Date.parse(event.date),
    // false: ESPN saati henüz belirlenmemiş maçlara yer tutucu saat yazar
    timeKnown: comp.timeValid !== false && event.timeValid !== false,
    state: type.state || 'pre', // pre | in | post
    statusName: type.name,
    statusLabel,
    clock: type.state === 'in' ? status.displayClock : null,
    home,
    away,
    venue: comp.venue?.fullName || '',
    keyEvents,
    // ESPN sezon yılı (2025-26 → 2025) ve kupalarda tur ("round-of-16"); ligde sezon adı
    season: event.season?.year ?? null,
    stage: event.season?.slug || null,
  };
}

export async function fetchScoreboard(leagueId, date, { signal } = {}) {
  const dateParam = date ? `?dates=${yyyymmdd(date)}` : '';
  const data = await cachedJSON(`${ESPN}/site/v2/sports/soccer/${leagueId}/scoreboard${dateParam}`, {
    signal,
    ttl: 25_000,
    timeout: 20_000,
    retries: 1,
    proxyFallback: true,
  });
  const events = (data?.events || []).map((e) => mapEvent(e, leagueId));
  return events.sort((a, b) => {
    const order = { in: 0, pre: 1, post: 2 };
    return order[a.state] - order[b.state] || a.date - b.date;
  });
}

const stat = (entry, name) => {
  const s = entry.stats?.find((x) => x.name === name);
  return s ? Number(s.value ?? s.displayValue) || 0 : 0;
};

// ESPN bazen rengi "##B5E7CE" gibi bozuk gönderir: geçerli #RRGGBB'ye çevir
export const normalizeColor = (c) => {
  const hex = String(c || '').replace(/^#+/, '');
  return /^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(hex) ? `#${hex}` : null;
};

/**
 * Puan durumu. `season` verilirse o sezonun sezon sonu tablosu gelir.
 * Eski kupa sezonlarında (2024 öncesi) 8 grup vardır: hepsi `groups` içinde,
 * `name`/`rows` geriye dönük uyumluluk için ilk grup.
 */
export async function fetchStandings(leagueId, { signal, season } = {}) {
  const query = season ? `?season=${season}` : '';
  const past = season && season < seasonWindow(leagueId).year;
  const data = await cachedJSON(`${ESPN}/v2/sports/soccer/${leagueId}/standings${query}`, {
    signal,
    ttl: past ? 6 * 3600_000 : 10 * 60_000,
    timeout: 20_000,
    retries: 1,
    proxyFallback: true,
  });
  const groups = (data?.children || []).map((group) => ({ name: group?.name || data?.name || '', rows: mapStandingRows(group?.standings?.entries || []) }));
  const first = groups[0] || { name: data?.name || '', rows: [] };
  return { name: first.name, rows: first.rows, groups };
}

function mapStandingRows(entries) {
  return entries
    .map((e) => ({
      teamId: e.team?.id,
      name: teamName(e.team),
      fullName: e.team?.displayName,
      abbr: e.team?.abbreviation,
      logo: e.team?.logos?.[0]?.href || '',
      rank: stat(e, 'rank'),
      played: stat(e, 'gamesPlayed'),
      won: stat(e, 'wins'),
      drawn: stat(e, 'ties'),
      lost: stat(e, 'losses'),
      gf: stat(e, 'pointsFor'),
      ga: stat(e, 'pointsAgainst'),
      gd: stat(e, 'pointDifferential'),
      points: stat(e, 'points'),
      zoneColor: normalizeColor(e.note?.color),
      // ESPN bazı notları sonda boşluk/tab ile gönderiyor
      zone: e.note?.description?.trim() || null,
    }))
    .sort((a, b) => a.rank - b.rank);
}

/* ------------------------------------------------------------------ */
/* Oyuncu istatistikleri, kadrolar, fikstür (ESPN site + core API)      */
/* ------------------------------------------------------------------ */

const CORE = 'https://sports.core.api.espn.com/v2/sports/soccer/leagues';
const LONG = { ttl: 10 * 60_000, timeout: 20_000, retries: 1, proxyFallback: true };
const httpsRef = (ref) => (ref ? ref.replace(/^http:\/\//, 'https://') : ref);
const idFromRef = (ref, kind) => ref?.match(new RegExp(`/${kind}/(\\d+)`))?.[1] || null;

function seasonYearGuess(now = new Date()) {
  return now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
}

/** ESPN "splits.categories[].stats[]" yapısını { ad: değer } sözlüğüne çevirir. */
export function flattenStats(categories = []) {
  const out = {};
  for (const c of categories) for (const st of c.stats || []) out[st.name] = Number(st.value ?? st.displayValue) || 0;
  return out;
}

export const headshotUrl = (athleteId) => `https://a.espncdn.com/i/headshots/soccer/players/full/${athleteId}.png`;

/** Gol ve asist krallığı (ilk 50) */
export async function fetchLeaders(leagueId, { signal } = {}) {
  const data = await cachedJSON(`${ESPN}/site/v2/sports/soccer/${leagueId}/statistics`, { signal, ...LONG });
  const season = data?.season?.year || seasonYearGuess();
  const mapCategory = (name) =>
    (data?.stats?.find((c) => c.name === name)?.leaders || []).map((l) => {
      const a = l.athlete || {};
      const st = Object.fromEntries((a.statistics || []).map((x) => [x.name, Number(x.value) || 0]));
      return {
        id: a.id,
        name: a.displayName,
        jersey: a.jersey || '',
        team: { id: a.team?.id, name: teamName(a.team), logo: a.team?.logos?.[0]?.href || '' },
        appearances: st.appearances || 0,
        goals: st.totalGoals || 0,
        assists: st.goalAssists || 0,
      };
    });
  return { season, goals: mapCategory('goalsLeaders'), assists: mapCategory('assistsLeaders') };
}

/** Sezon penceresi: ESPN sezon yılı, sezonun başladığı yıldır (2026-27 → 2026) */
export function seasonWindow(leagueId, now = new Date()) {
  const startMonth = leagueById(leagueId).domestic ? 7 : 8; // Temmuz / Ağustos
  const year = now.getMonth() >= startMonth - 1 ? now.getFullYear() : now.getFullYear() - 1;
  return { year, start: new Date(year, startMonth - 1, 1).getTime(), end: new Date(year + 1, 6, 15).getTime() };
}

// Eskiden istatistik uç noktasına istek atıyordu; takvimden hesaplamak bir isteği tasarruf eder
async function seasonFor(leagueId) {
  return seasonWindow(leagueId).year;
}

/** En çok kurtarış yapan kaleciler + detaylı kalecilik istatistikleri */
export async function fetchKeepers(leagueId, { signal, limit = 10 } = {}) {
  const season = await seasonFor(leagueId);
  // Vekil kullanılıyorsa dakikalık istek sınırını aşmamak için daha az kaleci (her biri 2 istek)
  if (isProxied('site.api.espn.com') || isProxied('sports.core.api.espn.com')) limit = Math.min(limit, 6);
  const data = await cachedJSON(`${CORE}/${leagueId}/seasons/${season}/types/1/leaders?limit=${limit}`, { signal, ...LONG });
  const leaders = (data?.categories?.find((c) => c.name === 'saves')?.leaders || []).slice(0, limit);
  const keepers = await Promise.all(
    leaders.map(async (l) => {
      try {
        const [athlete, stats] = await Promise.all([
          cachedJSON(httpsRef(l.athlete?.$ref), { signal, ...LONG }),
          cachedJSON(httpsRef(l.statistics?.$ref), { signal, ...LONG }),
        ]);
        const st = flattenStats(stats?.splits?.categories);
        const faced = st.saves + st.goalsConceded;
        return {
          id: athlete.id,
          name: athlete.displayName,
          jersey: athlete.jersey || '',
          age: athlete.age || null,
          teamId: idFromRef(l.team?.$ref, 'teams'),
          appearances: st.appearances,
          minutes: st.minutes,
          saves: st.saves,
          goalsConceded: st.goalsConceded,
          cleanSheets: st.cleanSheet,
          // ESPN'in savePct alanı bazen boş; kurtarış / (kurtarış + yenilen gol) ile hesapla
          savePct: faced > 0 ? st.saves / faced : null,
          penaltiesSaved: st.penaltyKicksSaved,
        };
      } catch {
        return null;
      }
    })
  );
  return keepers.filter(Boolean);
}

/** Takım kadrosu ve oyuncu istatistikleri */
export async function fetchRoster(leagueId, teamId, { signal } = {}) {
  const data = await cachedJSON(`${ESPN}/site/v2/sports/soccer/${leagueId}/teams/${teamId}/roster`, { signal, ...LONG });
  const team = data?.team || {};
  return {
    team: {
      id: team.id,
      name: teamName(team),
      abbr: team.abbreviation,
      logo: team.logo || team.logos?.[0]?.href || '',
      color: team.color ? `#${team.color}` : null,
    },
    athletes: (data?.athletes || []).map((a) => {
      const st = flattenStats(a.statistics?.splits?.categories);
      return {
        id: a.id,
        name: a.displayName,
        jersey: a.jersey || '',
        age: a.age || null,
        position: a.position?.abbreviation || '',
        positionName: a.position?.displayName || '',
        nationality: a.citizenship || '',
        flag: a.flag?.href || '',
        headshot: a.headshot?.href || '',
        injured: Array.isArray(a.injuries) && a.injuries.length > 0,
        injuryNote: a.injuries?.[0]?.status || a.injuries?.[0]?.details?.type || '',
        stats: {
          appearances: st.appearances || 0,
          subIns: st.subIns || 0,
          goals: st.totalGoals || 0,
          assists: st.goalAssists || 0,
          shots: st.totalShots || 0,
          shotsOnTarget: st.shotsOnTarget || 0,
          yellow: st.yellowCards || 0,
          red: st.redCards || 0,
          saves: st.saves || 0,
          goalsConceded: st.goalsConceded || 0,
        },
      };
    }),
  };
}

/**
 * Takımın tüm turnuvalardaki maçları (lig, Avrupa kupaları, hazırlık): ESPN'in
 * "all" fikstürü. Oynananlar yeniden eskiye, kalanlar yakından uzağa.
 */
export async function fetchTeamSchedule(teamId, { signal } = {}) {
  const base = `${ESPN}/site/v2/sports/soccer/all/teams/${teamId}/schedule`;
  const [past, next] = await Promise.all([
    cachedJSON(base, { signal, ...LONG, ttl: 2 * 60_000 }).catch(() => null),
    cachedJSON(`${base}?fixture=true`, { signal, ...LONG, ttl: 2 * 60_000 }).catch(() => null),
  ]);
  if (!past && !next) throw new Error('Fikstür alınamadı');
  const seen = new Set();
  const events = [...(past?.events || []), ...(next?.events || [])]
    .filter((e) => (seen.has(e.id) ? false : seen.add(e.id)))
    .map((e) => ({ ...mapEvent(e, e.league?.slug || ''), competition: e.league?.name || e.league?.abbreviation || '' }))
    .filter((e) => e.home && e.away);
  return {
    played: events.filter((e) => e.state === 'post').sort((a, b) => b.date - a.date),
    live: events.filter((e) => e.state === 'in'),
    upcoming: events.filter((e) => e.state === 'pre').sort((a, b) => a.date - b.date),
  };
}

/** Takımın kalan lig maçları */
export async function fetchTeamFixtures(leagueId, teamId, { signal } = {}) {
  const data = await cachedJSON(`${ESPN}/site/v2/sports/soccer/${leagueId}/teams/${teamId}/schedule?fixture=true`, { signal, ...LONG });
  return (data?.events || []).map((e) => mapEvent(e, leagueId)).filter((e) => e.state !== 'post').sort((a, b) => a.date - b.date);
}

const yyyymm = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;

/** Belirli aylar için lig maçları (aylık sorgu: ESPN tarih aralığı sorgularını desteklemiyor) */
export async function fetchLeagueMonths(leagueId, { back = 0, forward = 0, signal } = {}) {
  const months = [];
  const now = new Date();
  for (let i = -back; i <= forward; i++) months.push(new Date(now.getFullYear(), now.getMonth() + i, 1));
  const results = await Promise.all(
    months.map((m) =>
      cachedJSON(`${ESPN}/site/v2/sports/soccer/${leagueId}/scoreboard?dates=${yyyymm(m)}&limit=200`, { signal, ...LONG, ttl: 30 * 60_000 })
        .then((d) => (d?.events || []).map((e) => mapEvent(e, leagueId)))
        .catch(() => [])
    )
  );
  const byId = new Map();
  for (const e of results.flat()) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => a.date - b.date);
}

/**
 * Takvim yılının tüm lig maçları tek istekte (ESPN tarih aralığını desteklemiyor,
 * ama yıl + limit sorgusunu destekliyor). Aylık sorgulara göre 6-8 kat daha az istek.
 */
export async function fetchLeagueYear(leagueId, year, { signal } = {}) {
  const past = year < new Date().getFullYear();
  const data = await cachedJSON(`${ESPN}/site/v2/sports/soccer/${leagueId}/scoreboard?dates=${year}&limit=1000`, {
    signal,
    ...LONG,
    ttl: past ? 6 * 3600_000 : 10 * 60_000,
  });
  return (data?.events || []).map((e) => mapEvent(e, leagueId));
}

/** Bu sezonun bütün maçları (oynanmış + kalan); 2 istek, tüm sayfalar paylaşır */
export async function fetchSeasonEvents(leagueId, { signal } = {}) {
  const { year, start, end } = seasonWindow(leagueId);
  const [first, second] = await Promise.all([
    fetchLeagueYear(leagueId, year, { signal }),
    fetchLeagueYear(leagueId, year + 1, { signal }).catch(() => []),
  ]);
  const byId = new Map();
  for (const e of [...first, ...second]) if (e.date >= start && e.date <= end) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => a.date - b.date);
}

/* ------------------------------------------------------------------ */
/* Geçmiş sezonlar                                                     */
/* ------------------------------------------------------------------ */

// ESPN'de ligler için 2018-19'dan bu yana skor ve puan durumu verisi tutarlı
const FIRST_SEASON = 2018;

export const seasonLabel = (year) => `${year}-${String((year + 1) % 100).padStart(2, '0')}`;

/** Seçilebilir sezonlar, yeniden eskiye: [{ year, label }] */
export function seasonOptions(leagueId, now = new Date()) {
  const current = seasonWindow(leagueId, now).year;
  const out = [];
  for (let y = current; y >= FIRST_SEASON; y--) out.push({ year: y, label: seasonLabel(y) });
  return out;
}

const STAGE_TR = {
  'league-phase': 'Lig aşaması',
  'group-stage': 'Grup aşaması',
  'knockout-round-playoffs': 'Play-off turu',
  'round-of-32': 'Son 32',
  'round-of-16': 'Son 16',
  quarterfinals: 'Çeyrek final',
  semifinals: 'Yarı final',
  final: 'Final',
};
/** Kupa turu adı ("round-of-16" → "Son 16"); bilinmeyenler okunur hale getirilir */
export const stageLabel = (slug) => {
  if (!slug) return '';
  if (STAGE_TR[slug]) return STAGE_TR[slug];
  const text = slug.replace(/-/g, ' ');
  return text[0].toLocaleUpperCase('tr-TR') + text.slice(1);
};

/**
 * Bir sezonun bütün maçları (yıl: sezonun başladığı yıl, 2024-25 → 2024).
 * Sezon iki takvim yılına yayıldığı için iki yıllık sorgu birleştirilir ve maçlar
 * ESPN'in kendi sezon alanına göre ayrılır. Bu sezon için fetchSeasonEvents ile
 * aynı istekleri kullanır (önbellek ortak).
 */
export async function fetchLeagueSeason(leagueId, year, { signal } = {}) {
  const [first, second] = await Promise.all([
    fetchLeagueYear(leagueId, year, { signal }),
    fetchLeagueYear(leagueId, year + 1, { signal }).catch(() => []),
  ]);
  const { start, end } = seasonWindow(leagueId, new Date(year, 9, 1));
  const byId = new Map();
  for (const e of [...first, ...second]) {
    const inSeason = e.season != null ? e.season === year : e.date >= start && e.date <= end;
    if (inSeason) byId.set(e.id, e);
  }
  return [...byId.values()].sort((a, b) => a.date - b.date);
}

/** Sezonun kalan maçları (simülasyon için) */
export async function fetchRemainingFixtures(leagueId, { signal } = {}) {
  const events = await fetchSeasonEvents(leagueId, { signal });
  const cutoff = Date.now() - 3 * 3600_000;
  return events.filter((e) => e.state !== 'post' && e.date > cutoff && e.home?.id && e.away?.id);
}

/** Takımın bu sezon oynadığı maçlar (yeniden eskiye) ve kalan maçları */
export async function fetchTeamSeason(leagueId, teamId, { signal } = {}) {
  const id = String(teamId);
  const events = (await fetchSeasonEvents(leagueId, { signal })).filter((e) => String(e.home?.id) === id || String(e.away?.id) === id);
  return {
    played: events.filter((e) => e.state === 'post').reverse(),
    upcoming: events.filter((e) => e.state !== 'post'),
  };
}

/** Oyuncu profili + sezon istatistikleri */
export async function fetchAthlete(leagueId, athleteId, { signal } = {}) {
  const season = await seasonFor(leagueId);
  const base = `${CORE}/${leagueId}/seasons/${season}`;
  const [athlete, stats] = await Promise.all([
    cachedJSON(`${base}/athletes/${athleteId}`, { signal, ...LONG }),
    cachedJSON(`${base}/types/1/athletes/${athleteId}/statistics`, { signal, ...LONG }).catch(() => null),
  ]);
  return {
    id: athlete.id,
    name: athlete.displayName,
    fullName: athlete.fullName || athlete.displayName,
    age: athlete.age || null,
    dateOfBirth: athlete.dateOfBirth || null,
    nationality: athlete.citizenship || '',
    birthPlace: [athlete.birthPlace?.city, athlete.birthPlace?.country].filter(Boolean).join(', '),
    // ESPN inç / libre verir: metrik birime çevir
    height: athlete.height ? `${Math.round(athlete.height * 2.54)} cm` : athlete.displayHeight || '',
    weight: athlete.weight ? `${Math.round(athlete.weight * 0.4536)} kg` : athlete.displayWeight || '',
    jersey: athlete.jersey || '',
    position: athlete.position?.abbreviation || '',
    positionName: athlete.position?.displayName || '',
    teamId: idFromRef(athlete.team?.$ref, 'teams'),
    headshot: headshotUrl(athlete.id),
    stats: flattenStats(stats?.splits?.categories),
    season,
  };
}

/* ------------------------------------------------------------------ */
/* Tahmin modeli verisi: sezon sonuçları ve önceki sezon puan durumları */
/* ------------------------------------------------------------------ */

const PERSIST_PREFIX = 'ai-news:espn:';

/** Değişmeyen veriyi (geçmiş aylar, biten sezonlar) localStorage'da saklar */
async function persisted(key, ttl, loader) {
  try {
    const raw = localStorage.getItem(PERSIST_PREFIX + key);
    if (raw) {
      const { at, data } = JSON.parse(raw);
      if (Date.now() - at < ttl) return data;
    }
  } catch {
    /* yoksay */
  }
  const data = await loader();
  try {
    localStorage.setItem(PERSIST_PREFIX + key, JSON.stringify({ at: Date.now(), data }));
  } catch {
    /* kota dolu: yalnızca bellekte kalır */
  }
  return data;
}

const compactResult = (e) => ({
  id: e.id,
  date: e.date,
  home: String(e.home.id),
  away: String(e.away.id),
  hg: Number(e.home.score),
  ag: Number(e.away.score),
});

/** Bu sezon oynanmış lig maçları (model eğitimi için sade kayıtlar) */
export async function fetchSeasonResults(leagueId, { signal } = {}) {
  const events = await fetchSeasonEvents(leagueId, { signal });
  return events
    .filter((e) => e.state === 'post' && e.home?.id && e.away?.id && e.home.score != null && e.away.score != null)
    .map(compactResult)
    .filter((r) => Number.isFinite(r.hg) && Number.isFinite(r.ag));
}

/** Önceki iki sezonun sezon sonu puan durumları (model önseli) */
export async function fetchPreviousStandings(leagueId, { signal } = {}) {
  if (!leagueById(leagueId).domestic) return [[], []];
  const season = await seasonFor(leagueId);
  const load = (year) =>
    persisted(`standings:${leagueId}:${year}`, 30 * 86400000, async () => {
      const data = await cachedJSON(`${ESPN}/v2/sports/soccer/${leagueId}/standings?season=${year}`, { signal, ...LONG });
      return (data?.children?.[0]?.standings?.entries || []).map((e) => ({
        teamId: String(e.team?.id),
        played: stat(e, 'gamesPlayed'),
        gf: stat(e, 'pointsFor'),
        ga: stat(e, 'pointsAgainst'),
        points: stat(e, 'points'),
      }));
    }).catch(() => []);
  return Promise.all([load(season - 1), load(season - 2)]);
}

/* ------------------------------------------------------------------ */
/* Maç detayı (istatistikler, olaylar, kadrolar)                        */
/* ------------------------------------------------------------------ */

const EVENT_KIND = {
  goal: 'goal',
  'goal---header': 'goal',
  'goal---free-kick': 'goal',
  'goal---volley': 'goal',
  'penalty---scored': 'penaltyGoal',
  'own-goal': 'ownGoal',
  'penalty---missed': 'penaltyMissed',
  'penalty---saved': 'penaltySaved',
  'yellow-card': 'yellow',
  'red-card': 'red',
  'yellow-red-card': 'red',
  substitution: 'sub',
};

// [anahtar, etiket, birim, grup, nötr (büyük değer "daha iyi" demek değil)]
const TEAM_STAT_KEYS = [
  ['totalShots', 'Toplam şut', null, 'Hücum'],
  ['shotsOnTarget', 'İsabetli şut', null, 'Hücum'],
  ['blockedShots', 'Engellenen şut', null, 'Hücum'],
  ['wonCorners', 'Korner', null, 'Hücum'],
  ['offsides', 'Ofsayt', null, 'Hücum', true],
  ['totalPasses', 'Pas', null, 'Pas'],
  ['accuratePasses', 'İsabetli pas', null, 'Pas'],
  ['passAccuracy', 'Pas isabeti', 'ratio', 'Pas'],
  ['totalCrosses', 'Orta', null, 'Pas'],
  ['accurateCrosses', 'İsabetli orta', null, 'Pas'],
  ['totalLongBalls', 'Uzun top', null, 'Pas'],
  ['totalTackles', 'Top kapma', null, 'Savunma'],
  ['effectiveTackles', 'Başarılı top kapma', null, 'Savunma'],
  ['interceptions', 'Pas arası', null, 'Savunma'],
  ['totalClearance', 'Uzaklaştırma', null, 'Savunma'],
  ['saves', 'Kurtarış', null, 'Savunma'],
  ['foulsCommitted', 'Faul', null, 'Disiplin', true],
  ['yellowCards', 'Sarı kart', null, 'Disiplin', true],
  ['redCards', 'Kırmızı kart', null, 'Disiplin', true],
];

function mapLineup(roster) {
  const players = (roster?.roster || []).map((p) => {
    const st = Object.fromEntries((p.stats || []).map((x) => [x.name, Number(x.value ?? x.displayValue) || 0]));
    return {
      id: p.athlete?.id,
      name: p.athlete?.displayName || '—',
      jersey: p.jersey || '',
      position: p.position?.abbreviation || '',
      starter: Boolean(p.starter),
      subbedIn: Boolean(p.subbedIn),
      subbedOut: Boolean(p.subbedOut),
      formationPlace: Number(p.formationPlace) || 99,
      goals: st.totalGoals || 0,
      ownGoals: st.ownGoals || 0,
      assists: st.goalAssists || 0,
      shots: st.totalShots || 0,
      yellow: st.yellowCards || 0,
      red: st.redCards || 0,
      saves: st.saves || 0,
    };
  });
  return {
    teamId: String(roster?.team?.id || ''),
    formation: roster?.formation || '',
    kit: normalizeColor(roster?.uniform?.color),
    kitAlt: normalizeColor(roster?.uniform?.alternateColor),
    starters: players.filter((p) => p.starter).sort((a, b) => a.formationPlace - b.formationPlace),
    bench: players.filter((p) => !p.starter).sort((a, b) => Number(b.subbedIn) - Number(a.subbedIn)),
  };
}

// Anlatımdaki "(Besiktas)" gibi ASCII takım adlarını Türkçeleştirir
const TEAM_TR_RE = new RegExp(`\\((${Object.keys(TEAM_TR)
  .sort((a, b) => b.length - a.length)
  .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|')})\\)`, 'g');
export const localizeTeams = (text) => text.replace(TEAM_TR_RE, (_, name) => `(${TEAM_TR[name]})`);

export async function fetchMatchSummary(leagueId, eventId, { signal } = {}) {
  const data = await cachedJSON(`${ESPN}/site/v2/sports/soccer/${leagueId}/summary?event=${eventId}`, { signal, ...LONG, ttl: 20_000 });
  const comp = data?.header?.competitions?.[0] || {};
  const type = comp.status?.type || {};
  const side = (homeAway) => comp.competitors?.find((c) => c.homeAway === homeAway);
  const teamStats = (id) => {
    const t = data?.boxscore?.teams?.find((x) => String(x.team?.id) === String(id));
    const st = Object.fromEntries((t?.statistics || []).map((s) => [s.name, Number(s.displayValue)]));
    // ESPN "passPct" tek ondalıkla gelir (0.8); isabeti sayılardan hesapla
    if (st.totalPasses > 0 && Number.isFinite(st.accuratePasses)) st.passAccuracy = st.accuratePasses / st.totalPasses;
    else if (Number.isFinite(st.passPct)) st.passAccuracy = st.passPct;
    return st;
  };
  const lineups = (data?.rosters || []).map(mapLineup);
  const nameToSub = new Map();
  lineups.forEach((l) => l.bench.concat(l.starters).forEach((p) => nameToSub.set(p.name, p)));

  const buildTeam = (c) => {
    if (!c) return null;
    const id = String(c.team?.id || '');
    const last5 = data?.lastFiveGames?.find((g) => String(g.team?.id) === id)?.events || [];
    const halves = (c.linescores || []).map((l) => Number(l.displayValue ?? l.value));
    return {
      id,
      name: teamName(c.team),
      logo: c.team?.logos?.[0]?.href || c.team?.logo || '',
      color: normalizeColor(c.team?.color),
      altColor: normalizeColor(c.team?.alternateColor),
      score: c.score ?? null,
      halfTime: Number.isFinite(halves[0]) ? halves[0] : null,
      winner: Boolean(c.winner),
      stats: teamStats(id),
      form: last5.map((e) => e.gameResult).join(''),
      last5: last5.map((e) => ({
        result: e.gameResult,
        score: e.score,
        atVs: e.atVs,
        opponent: TEAM_TR[e.opponent?.displayName] || e.opponent?.displayName || '',
        date: Date.parse(e.gameDate),
        competition: e.leagueAbbreviation || e.competitionName || '',
      })),
    };
  };

  const events = (data?.keyEvents || [])
    .map((k) => {
      const kind = EVENT_KIND[k.type?.type];
      if (!kind) return null;
      const names = (k.participants || []).map((p) => p.athlete?.displayName).filter(Boolean);
      let playerIn = null;
      let playerOut = null;
      if (kind === 'sub') {
        // Hangisinin girdiğini kadrodaki "subbedIn" bayrağından çıkar
        const inIdx = names.findIndex((n) => nameToSub.get(n)?.subbedIn);
        playerIn = names[inIdx >= 0 ? inIdx : 1] || null;
        playerOut = names.find((n) => n !== playerIn) || null;
      }
      return {
        kind,
        minute: k.clock?.displayValue || '',
        teamId: String(k.team?.id || ''),
        player: kind === 'sub' ? playerIn : names[0] || '',
        playerOut,
      };
    })
    .filter(Boolean);

  const series = data?.seasonseries?.[0];
  const h2h = (series?.events || [])
    .filter((e) => e.statusType?.state === 'post' || e.status?.type?.state === 'post')
    .map((e) => {
      const h = e.competitors?.find((c) => c.homeAway === 'home');
      const a = e.competitors?.find((c) => c.homeAway === 'away');
      return {
        id: e.id,
        date: Date.parse(e.date),
        home: TEAM_TR[h?.team?.displayName] || h?.team?.displayName,
        away: TEAM_TR[a?.team?.displayName] || a?.team?.displayName,
        homeScore: h?.score,
        awayScore: a?.score,
        competition: e.competitionName || '',
      };
    })
    .sort((x, y) => y.date - x.date);

  return {
    id: String(eventId),
    leagueId,
    date: Date.parse(comp.date),
    timeKnown: comp.timeValid !== false,
    state: type.state || 'pre',
    statusName: type.name || '',
    statusLabel: STATUS_TR[type.name] !== undefined ? STATUS_TR[type.name] : type.shortDetail,
    clock: type.state === 'in' ? comp.status?.displayClock : null,
    venue: data?.gameInfo?.venue?.fullName || '',
    attendance: data?.gameInfo?.attendance || null,
    referee: data?.gameInfo?.officials?.[0]?.displayName || '',
    home: buildTeam(side('home')),
    away: buildTeam(side('away')),
    teamStatKeys: TEAM_STAT_KEYS,
    events,
    lineups,
    h2h,
    h2hSummary: series?.summary || '',
    commentary: (data?.commentary || [])
      .map((c) => ({ minute: c.time?.displayValue || '', text: localizeTeams(c.text || ''), type: c.play?.type?.type || '', team: c.play?.team?.displayName || '' }))
      .filter((c) => c.text),
    videos: (data?.videos || [])
      .map((v) => {
        const hls = v.links?.source?.HLS?.href;
        const mp4 = v.links?.source?.href || v.links?.mobile?.source?.href;
        return { id: String(v.id), title: v.headline || '', poster: v.thumbnail || '', duration: Number(v.duration) || 0, src: hls || mp4, hls: Boolean(hls), mp4 };
      })
      .filter((v) => v.src),
    report: data?.article?.headline
      ? { headline: data.article.headline, description: data.article.description || '', url: data.article.links?.web?.href || '', published: Date.parse(data.article.published) || null }
      : null,
  };
}

/* ------------------------------------------------------------------ */
/* Konumlu maç olayları (ısı haritası, şut haritası, xG)                */
/* ------------------------------------------------------------------ */

/*
 * ESPN çekirdek API'sinin "plays" uç noktası, büyük liglerde ve Avrupa
 * kupalarında her olayın saha koordinatını verir (Opta tarzı 0-100 ölçek:
 * x her takım için kendi kalesinden rakip kaleye, y sağ taç çizgisinden sol
 * taç çizgisine). Süper Lig maçlarında koordinat yayınlanmıyor.
 */
const SHOT_SLUG = /^(shot|goal($|---)|penalty---)/;
const DEF_SLUGS = new Set(['tackle', 'interception', 'clear', 'blocked-pass', 'save', 'claim', 'punch', 'aerial']);
const PASS_SLUGS = new Set(['pass', 'cross', 'free-kick', 'throw-in', 'goal-kick', 'corner-kick']);
// Konumu olan ama oyuncunun topa temas ettiği yeri göstermeyen olaylar
const NON_TOUCH_SLUGS = new Set(['out', 'corner-awarded', 'offside', 'foul']);
const SHOT_SITUATION_TR = {
  'Regular Play': 'Akan oyun',
  'Fast Break': 'Hızlı hücum',
  'From Corner': 'Korner',
  'Free Kick': 'Serbest vuruş',
  'Direct Free Kick': 'Direkt serbest vuruş',
  'Set Piece': 'Duran top',
  'Throw In Set Piece': 'Taç sonrası',
  Penalty: 'Penaltı',
};
const BODY_TR = { 'Right Foot': 'Sağ ayak', 'Left Foot': 'Sol ayak', Header: 'Kafa', 'Other Body Part': 'Diğer' };

const clamp100 = (v) => Math.max(0, Math.min(100, Number(v)));
// "Attempt saved. Florian Wirtz (Liverpool) ..." → "Florian Wirtz" (kadroda yoksa yedek isim)
const nameFromText = (text = '') => text.match(/([^().!]+?)\s*\([^)]*\)/)?.[1]?.trim() || '';

/** ESPN plays öğelerini sade, koordinatlı olay listesine çevirir */
export function mapPlays(items = []) {
  // 1. yarının uzatmalar dahil bittiği an: 2. yarı olayları bunun ardına dizilir
  let half1End = 2700;
  for (const p of items) {
    if (p.period?.number === 1) half1End = Math.max(half1End, (p.clock?.value || 0) + (p.addedClock?.value || 0));
  }
  const out = [];
  for (const p of items) {
    if (p.fieldPositionX == null || p.fieldPositionY == null) continue;
    const actor = p.participants?.[0];
    const teamId = idFromRef(p.team?.$ref, 'teams') || idFromRef(actor?.team?.$ref, 'teams');
    if (!teamId) continue;
    const slug = p.type?.type || '';
    const period = p.period?.number || 1;
    const clock = (p.clock?.value || 0) + (p.addedClock?.value || 0);
    const isShot = !p.ownGoal && (p.expectedGoals != null || SHOT_SLUG.test(slug));
    const isGoal = isShot && (Boolean(p.scoringPlay) || /^goal($|---)|^penalty---scored/.test(slug));
    const hasEnd = p.fieldPosition2X != null && p.fieldPosition2Y != null;
    let kind = 'touch';
    // Kendi kalesine gol hangi takıma yazıldığı belirsiz bir "dokunuş": haritaya katma
    if (p.ownGoal) kind = 'other';
    else if (isShot) kind = 'shot';
    else if (DEF_SLUGS.has(slug)) kind = 'def';
    else if (PASS_SLUGS.has(slug) && hasEnd) kind = 'pass';
    else if (NON_TOUCH_SLUGS.has(slug)) kind = 'other';
    out.push({
      id: String(p.id),
      slug,
      label: p.type?.text || '',
      kind,
      x: clamp100(p.fieldPositionX),
      y: clamp100(p.fieldPositionY),
      x2: kind === 'pass' ? clamp100(p.fieldPosition2X) : null,
      y2: kind === 'pass' ? clamp100(p.fieldPosition2Y) : null,
      teamId,
      playerId: idFromRef(actor?.athlete?.$ref, 'athletes'),
      playerName: nameFromText(p.text),
      period,
      // Maç içindeki sıralı saniye (uzatmalar dahil, devreler art arda)
      t: period === 1 ? clock : half1End + Math.max(0, clock - 2700),
      minute: p.clock?.displayValue || '',
      xg: p.expectedGoals ?? null,
      xgot: p.expectedGoalsOnTarget ?? null,
      goal: isGoal,
      ownGoal: Boolean(p.ownGoal),
      onTarget: isGoal || slug === 'shot-on-target',
      blocked: slug === 'shot-blocked',
      penalty: Boolean(p.penaltyKick),
      situation: SHOT_SITUATION_TR[p.shotInfo?.text] || p.shotInfo?.text || '',
      body: BODY_TR[p.contactType?.text] || p.contactType?.text || '',
    });
  }
  return out;
}

/**
 * Maçın tüm konumlu olayları. Bir maç ~1.500 olay (2 sayfa) tutar.
 * `positional: false` ise lig koordinat yayınlamıyor demektir (ör. Süper Lig).
 */
export async function fetchMatchPlays(leagueId, eventId, { signal, live = false } = {}) {
  const base = `${CORE}/${leagueId}/events/${eventId}/competitions/${eventId}/plays?limit=1000`;
  const opts = { signal, ...LONG, ttl: live ? 25_000 : 30 * 60_000 };
  const first = await cachedJSON(`${base}&page=1`, opts);
  const pages = Math.min(5, Number(first?.pageCount) || 1);
  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, i) => cachedJSON(`${base}&page=${i + 2}`, opts)));
  const items = [first, ...rest].flatMap((d) => d?.items || []);
  const plays = mapPlays(items);
  return { plays, total: Number(first?.count) || items.length, positional: plays.length >= 20 };
}
