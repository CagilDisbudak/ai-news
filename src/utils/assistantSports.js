/**
 * Sohbet asistanının spor yanıtları (ESPN verisi + uygulamanın tahmin modelleri).
 * Tüm fonksiyonlar { text, links, suggestions, context } döner.
 */
import { LEAGUES, totalLeagueGames, zoneLabel } from '../services/sportsService';
import { buildPlayerIndex, buildTeamIndex, DOMESTIC_LEAGUES, leagueOf } from './assistantEntities';
import { blendPriors, fitRatings, predictWithRatings, priorsFromStandings } from './ratingModel';
import { goldenBootOdds, simulateSeason, simulateSeasonWithModel } from './seasonSimulator';

const KNOWN_LEAGUES = new Set(LEAGUES.map((l) => l.id));
const matchHref = (m) => (KNOWN_LEAGUES.has(m.leagueId) ? `/spor/mac/${m.leagueId}/${m.id}` : null);
const teamHref = (t) => `/spor/takim/${t.leagueId}/${t.teamId}`;
const leagueHref = (leagueId, tab) => `/spor?${new URLSearchParams({ ...(leagueId === 'tur.1' ? {} : { lig: leagueId }), ...(tab ? { sekme: tab } : {}) })}`;
const pct = (p) => (p > 0 && p < 0.005 ? '<%1' : p > 0.995 ? '>%99' : `%${Math.round(p * 100)}`);
const num1 = (v) => v.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function when(ts, { withTime = true } = {}) {
  const d = new Date(ts);
  const today = new Date();
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
  const time = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const rel = { '-1': 'dün', 0: 'bugün', 1: 'yarın' }[diff];
  const date = rel || d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
  return withTime ? `${date} ${time}` : date;
}

const competitionName = (m) => leagueOf(m.leagueId)?.name || m.competition || '';
const scoreText = (m) => `${m.home.name} **${m.home.score ?? 0}-${m.away.score ?? 0}** ${m.away.name}`;

function outcomeFor(m, teamId) {
  const hs = Number(m.home.score);
  const as = Number(m.away.score);
  if (!Number.isFinite(hs) || !Number.isFinite(as)) return '';
  const mine = String(m.home.id) === String(teamId) ? hs - as : as - hs;
  return mine > 0 ? 'kazandı' : mine < 0 ? 'kaybetti' : 'berabere kaldı';
}

function matchLine(m) {
  if (m.state === 'pre') return `• ${m.timeKnown === false ? 'Saat belli değil' : new Date(m.date).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} — ${m.home.name} - ${m.away.name}`;
  const status = m.state === 'in' ? `🔴 ${m.clock || 'Canlı'}` : m.statusLabel || 'MS';
  return `• ${scoreText(m)} (${status})`;
}

/* ------------------------------------------------------------------ */
/* Dizinler (önbellekli)                                               */
/* ------------------------------------------------------------------ */

const indexCache = new WeakMap();
const INDEX_TTL = 10 * 60_000;

async function cached(services, kind, build) {
  const key = services[kind === 'teams' ? 'standings' : 'leaders'];
  const entry = indexCache.get(key) || {};
  if (entry[kind] && Date.now() - entry[kind].at < INDEX_TTL) return entry[kind].value;
  const value = await build();
  indexCache.set(key, { ...entry, [kind]: { value, at: Date.now() } });
  return value;
}

/** Altı ana ligin puan durumlarından takım dizini */
export function loadTeamIndex(services) {
  return cached(services, 'teams', async () => {
    const entries = await Promise.all(DOMESTIC_LEAGUES.map(async (id) => [id, (await services.standings(id).catch(() => null))?.rows || []]));
    return buildTeamIndex(Object.fromEntries(entries));
  });
}

/** Ana liglerin gol/asist listelerinden oyuncu dizini */
export function loadPlayerIndex(services) {
  return cached(services, 'players', async () => {
    const entries = await Promise.all(DOMESTIC_LEAGUES.map(async (id) => [id, await services.leaders(id).catch(() => null)]));
    return buildPlayerIndex(Object.fromEntries(entries));
  });
}

/* ------------------------------------------------------------------ */
/* Takım maçları                                                       */
/* ------------------------------------------------------------------ */

const unavailable = (what = 'Spor verilerine') => ({ text: `${what} şu an ulaşamıyorum. Biraz sonra tekrar deneyin.`, links: [{ label: 'Spor Merkezi →', href: '/spor' }] });

/** Tek takım: son maç / sıradaki maç / ikisi birden (+ canlıysa canlı skor) */
export async function teamMatchesReply(team, mode, services) {
  let sched;
  try {
    sched = await services.teamSchedule(team.teamId);
  } catch {
    return unavailable('Fikstüre');
  }
  const [live] = sched.live;
  const [last] = sched.played;
  const [next] = sched.upcoming;
  const lines = [];
  const links = [];
  if (live) {
    lines.push(`🔴 **Canlı** (${competitionName(live)}, ${live.clock || 'devam ediyor'}): ${scoreText(live)}`);
    if (matchHref(live)) links.push({ label: 'Canlı istatistikler ve ısı haritası →', href: matchHref(live) });
  }
  const showLast = last && (mode !== 'next' || !next);
  const showNext = next && mode !== 'last';
  if (showLast) {
    const out = outcomeFor(last, team.teamId);
    lines.push(`**Son maç** (${competitionName(last)}, ${when(last.date, { withTime: false })}): ${scoreText(last)}${out ? ` — ${team.name} ${out}.` : ''}`);
    const goals = await scorersLine(last, services);
    if (goals) lines.push(goals);
    if (matchHref(last) && !live) links.push({ label: 'Maç detayı ve istatistikler →', href: matchHref(last) });
  }
  if (showNext) {
    lines.push(`**Sıradaki maç** (${competitionName(next)}): ${next.home.name} - ${next.away.name}, ${next.timeKnown === false ? `${when(next.date, { withTime: false })} (saat belli değil)` : when(next.date)}.`);
    if (matchHref(next) && links.length < 2) links.push({ label: 'Maç önü ve AI tahmini →', href: matchHref(next) });
  }
  if (!lines.length) return { text: `${team.name} için yakın tarihli maç bulamadım.`, links: [{ label: `${team.name} sayfası →`, href: teamHref(team) }] };
  links.push({ label: `${team.name} sayfası →`, href: teamHref(team) });
  const opponent = next && (String(next.home.id) === team.teamId ? next.away.name : next.home.name);
  return {
    text: `**${team.name}**\n${lines.join('\n')}`,
    links,
    suggestions: [opponent ? `${next.home.name} - ${next.away.name} kim kazanır?` : null, `${team.name} kaçıncı sırada?`, `${team.name} haberleri`].filter(Boolean),
    context: { intent: 'teamMatches', mode, teamIds: [team.teamId] },
  };
}

/** Maçın golleri: "⚽ Galatasaray: Osimhen 23', Sara 55' · Rizespor: Kaya 30'" */
async function scorersLine(m, services) {
  if (!services.matchSummary || !m.leagueId) return '';
  try {
    const summary = await services.matchSummary(m.leagueId, m.id);
    const goals = (summary?.events || []).filter((e) => ['goal', 'penaltyGoal', 'ownGoal'].includes(e.kind));
    if (!goals.length) return '';
    const side = (id) => {
      const list = goals.filter((g) => String(g.teamId) === String(id));
      if (!list.length) return null;
      const team = String(m.home.id) === String(id) ? m.home.name : m.away.name;
      return `${team}: ${list.map((g) => `${g.player} ${g.minute}${g.kind === 'penaltyGoal' ? ' (P)' : g.kind === 'ownGoal' ? ' (KK)' : ''}`).join(', ')}`;
    };
    return `⚽ ${[side(m.home.id), side(m.away.id)].filter(Boolean).join(' · ')}`;
  } catch {
    return '';
  }
}

/** Süper Lig'de sıradaki büyük derbiler (Galatasaray, Fenerbahçe, Beşiktaş, Trabzonspor) */
export async function derbiesReply(services, { predict = false } = {}) {
  const BIG = ['galatasaray', 'fenerbahce', 'besiktas', 'trabzonspor'];
  const isBig = (t) => BIG.some((b) => normalizeName(t).includes(b));
  let fixtures;
  try {
    fixtures = await services.fixtures('tur.1');
  } catch {
    return unavailable('Fikstüre');
  }
  const derbies = fixtures.filter((m) => m.home && m.away && isBig(m.home) && isBig(m.away)).sort((a, b) => a.date - b.date);
  if (!derbies.length) return { text: 'Süper Lig fikstüründe yaklaşan bir büyük derbi görünmüyor.', links: [{ label: 'Süper Lig fikstürü →', href: '/spor' }] };
  if (predict) {
    const index = await loadTeamIndex(services);
    const team = (id) => index.teams.find((t) => t.leagueId === 'tur.1' && t.teamId === String(id));
    const [h, a] = [team(derbies[0].home.id), team(derbies[0].away.id)];
    if (h && a) return predictionReply([h, a], services);
  }
  return {
    text: `Süper Lig'de sıradaki derbiler:\n${derbies.slice(0, 4).map((m) => `• ${m.home.name} - ${m.away.name}, ${when(m.date)}`).join('\n')}`,
    links: derbies.slice(0, 2).map((m) => ({ label: `${m.home.name} - ${m.away.name} →`, href: `/spor/mac/tur.1/${m.id}` })),
    suggestions: [`${derbies[0].home.name} - ${derbies[0].away.name} kim kazanır?`, 'Süper Lig puan durumu'],
    context: { intent: 'derbies' },
  };
}

const normalizeName = (t) => `${t.name || ''} ${t.fullName || ''}`.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o');

/** İki takım: aralarındaki son/sıradaki maç */
export async function headToHeadReply(a, b, services) {
  let sched;
  try {
    sched = await services.teamSchedule(a.teamId);
  } catch {
    return unavailable('Fikstüre');
  }
  const vs = (m) => [String(m.home.id), String(m.away.id)].includes(b.teamId);
  const live = sched.live.find(vs);
  const last = sched.played.find(vs);
  const next = sched.upcoming.find(vs);
  if (!live && !last && !next) {
    if (a.leagueId === b.leagueId) return predictionReply([a, b], services);
    return { text: `${a.name} ile ${b.name} arasında bu sezon oynanmış ya da planlanmış bir maç bulamadım.`, suggestions: [`${a.name} maçı`, `${b.name} maçı`] };
  }
  const lines = [];
  const links = [];
  if (live) {
    lines.push(`🔴 **Canlı** (${live.clock || 'devam ediyor'}): ${scoreText(live)}`);
    if (matchHref(live)) links.push({ label: 'Canlı istatistikler →', href: matchHref(live) });
  }
  if (last) {
    lines.push(`**Son karşılaşma** (${competitionName(last)}, ${when(last.date, { withTime: false })}): ${scoreText(last)}`);
    if (matchHref(last)) links.push({ label: 'Maç detayı →', href: matchHref(last) });
  }
  if (next) {
    lines.push(`**Sıradaki karşılaşma** (${competitionName(next)}): ${next.home.name} - ${next.away.name}, ${when(next.date)}`);
    if (matchHref(next)) links.push({ label: 'Maç önü ve AI tahmini →', href: matchHref(next) });
  }
  return {
    text: `**${a.name} - ${b.name}**\n${lines.join('\n')}`,
    links,
    suggestions: [`${a.name} - ${b.name} kim kazanır?`, `${a.name} kaçıncı sırada?`],
    context: { intent: 'headToHead', teamIds: [a.teamId, b.teamId] },
  };
}

/* ------------------------------------------------------------------ */
/* Sıralama ve tahmin                                                  */
/* ------------------------------------------------------------------ */

export async function teamStandingReply(team, services) {
  let rows;
  try {
    rows = (await services.standings(team.leagueId)).rows;
  } catch {
    return unavailable('Puan durumuna');
  }
  const i = rows.findIndex((r) => String(r.teamId) === team.teamId);
  if (i < 0) return { text: `${team.name} puan tablosunda bulunamadı.` };
  const r = rows[i];
  const league = leagueOf(team.leagueId);
  const lines = [`**${team.name}**, ${league.name} puan durumunda **${r.rank}.** sırada: **${r.points} puan** (${r.played} maç · ${r.won}G ${r.drawn}B ${r.lost}M · averaj ${r.gd > 0 ? '+' : ''}${r.gd}).`];
  if (i > 0) lines.push(`• Lider ${rows[0].name} ile fark: ${rows[0].points - r.points} puan`);
  if (i > 1) lines.push(`• Bir üstteki ${rows[i - 1].name} ile fark: ${rows[i - 1].points - r.points} puan`);
  if (i < rows.length - 1) lines.push(`• Bir alttaki ${rows[i + 1].name} ile fark: ${r.points - rows[i + 1].points} puan`);
  if (r.zone && zoneLabel(r.zone)) lines.push(`• Şu anki konum: ${zoneLabel(r.zone)}`);
  return {
    text: lines.join('\n'),
    links: [
      { label: 'Tüm puan durumu →', href: leagueHref(team.leagueId, 'puan') },
      { label: `${team.name} sayfası →`, href: teamHref(team) },
    ],
    suggestions: [`${team.name} sıradaki maç`, `${league.name} şampiyon kim olur?`],
    context: { intent: 'teamStanding', teamIds: [team.teamId], leagueId: team.leagueId },
  };
}

async function leagueRatings(leagueId, services) {
  const [{ rows }, results, prev] = await Promise.all([
    services.standings(leagueId),
    services.results(leagueId),
    services.previousStandings ? services.previousStandings(leagueId).catch(() => [[], []]) : [[], []],
  ]);
  const priors = blendPriors(priorsFromStandings(prev?.[0] || []), priorsFromStandings(prev?.[1] || []));
  return { rows, ratings: fitRatings(results || [], { priors, teamIds: rows.map((r) => r.teamId) }) };
}

/** Bir ya da iki takım için maç sonucu tahmini (Dixon-Coles) */
export async function predictionReply(teams, services) {
  let [home, away] = teams;
  let fixture = null;
  try {
    const sched = await services.teamSchedule(home.teamId);
    if (away) {
      fixture = sched.upcoming.find((m) => [String(m.home.id), String(m.away.id)].includes(away.teamId)) || null;
    } else {
      fixture = sched.upcoming[0] || null;
      if (!fixture) return { text: `${home.name} için planlanmış bir maç görünmüyor.` };
    }
  } catch {
    if (!away) return unavailable('Fikstüre');
  }
  if (fixture) {
    // Gerçek ev sahibi/deplasman sırası fikstürden
    const idx = await loadTeamIndex(services);
    const find = (id) => idx.teams.find((t) => t.teamId === String(id) && t.leagueId === home.leagueId) || idx.teams.find((t) => t.teamId === String(id));
    const h = find(fixture.home.id);
    const a = find(fixture.away.id);
    if (h && a) [home, away] = [h, a];
  }
  if (!away) return { text: `${home.name} sıradaki maçında ${fixture.home.name} - ${fixture.away.name} (${competitionName(fixture)}) karşılaşmasına çıkacak; rakip ana liglerimizin dışında olduğu için tahmin yapamıyorum.` };
  if (home.leagueId !== away.leagueId) {
    return { text: `Tahmin modeli yalnızca aynı ligdeki takımlar için çalışıyor (${home.name}: ${leagueOf(home.leagueId).name}, ${away.name}: ${leagueOf(away.leagueId).name}).` };
  }
  let pred;
  try {
    const { ratings } = await leagueRatings(home.leagueId, services);
    pred = predictWithRatings(ratings, home.teamId, away.teamId);
  } catch {
    return unavailable('Tahmin modeli için verilere');
  }
  const top = pred.topScores?.[0];
  const fav = pred.probs.home >= pred.probs.away ? home : away;
  const favP = Math.max(pred.probs.home, pred.probs.away);
  const verdict = favP - Math.min(pred.probs.home, pred.probs.away) < 0.08 ? 'Model iki takımı da birbirine çok yakın görüyor.' : `Model ${fav.name} tarafını önde görüyor.`;
  const lines = [
    `• ${home.name} kazanır: **${pct(pred.probs.home)}**`,
    `• Beraberlik: **${pct(pred.probs.draw)}**`,
    `• ${away.name} kazanır: **${pct(pred.probs.away)}**`,
    `• Beklenen gol: ${num1(pred.lambdaHome)} – ${num1(pred.lambdaAway)}${top ? ` · en olası skor ${top.home}-${top.away}` : ''}${pred.over25 != null ? ` · 2,5 üst ${pct(pred.over25)}` : ''}`,
  ];
  const head = fixture ? `**${home.name} - ${away.name}** (${competitionName(fixture)}, ${when(fixture.date)})` : `**${home.name} - ${away.name}** (${home.name} ev sahibi varsayıldı)`;
  return {
    text: `${head} için model tahmini:\n${lines.join('\n')}\n\n${verdict} Güven: ${pred.confidence}. Dixon-Coles modeli bu sezonki sonuçlarla eğitildi; bahis tavsiyesi değildir.`,
    links: fixture && matchHref(fixture) ? [{ label: 'Maç sayfası →', href: matchHref(fixture) }] : [{ label: 'Tahmin aracı →', href: leagueHref(home.leagueId) }],
    suggestions: [`${home.name} kaçıncı sırada?`, `${leagueOf(home.leagueId).name} şampiyon kim olur?`],
    context: { intent: 'prediction', teamIds: [home.teamId, away.teamId] },
  };
}

/* ------------------------------------------------------------------ */
/* Lig maçları (gün bazında)                                           */
/* ------------------------------------------------------------------ */

async function eventsFor(leagueId, day, services) {
  const dates = Array.from({ length: Math.min(7, day.days) }, (_, i) => {
    const d = new Date(day.start);
    d.setDate(d.getDate() + i);
    return d;
  });
  const lists = await Promise.all(dates.map((d) => services.scoreboard(leagueId, d).catch(() => [])));
  return lists.flat().sort((a, b) => a.date - b.date);
}

function groupByDay(events, max = 10) {
  const out = [];
  let current = '';
  for (const m of events.slice(0, max)) {
    const label = when(m.date, { withTime: false });
    if (label !== current) {
      out.push(`**${label.charAt(0).toLocaleUpperCase("tr-TR")}${label.slice(1)}**`);
      current = label;
    }
    out.push(matchLine(m));
  }
  return out;
}

export async function leagueScoresReply(leagueId, day, services) {
  const today = day || { start: new Date(new Date().setHours(0, 0, 0, 0)), days: 1, label: 'bugün', offset: 0 };
  const label = today.label;
  const primary = leagueId || 'tur.1';
  const league = leagueOf(primary);
  let events;
  try {
    events = await eventsFor(primary, today, services);
  } catch {
    return unavailable('Skor servisine');
  }
  // Lig belirtilmediyse diğer liglerin özetini de ver
  let others = [];
  if (!leagueId) {
    const rest = LEAGUES.filter((l) => l.id !== primary);
    const lists = await Promise.all(rest.map(async (l) => ({ league: l, events: await eventsFor(l.id, today, services).catch(() => []) })));
    others = lists.filter((x) => x.events.length);
  }
  const multiDay = today.days > 1;
  const lines = [];
  if (events.length) {
    const live = events.filter((e) => e.state === 'in').length;
    lines.push(`${league.flag} **${league.name}** — ${label}${live ? ` (${live} canlı)` : ''}:`);
    lines.push(...(multiDay ? groupByDay(events) : events.slice(0, 10).map(matchLine)));
  } else {
    lines.push(`${league.flag} ${league.name} kapsamında ${label} maç yok.`);
  }
  if (others.length) {
    if (!events.length) {
      // Süper Lig boşsa ilk dolu ligi ayrıntılı göster
      const [first, ...more] = others;
      lines.push('', `${first.league.flag} **${first.league.name}**:`, ...(multiDay ? groupByDay(first.events, 8) : first.events.slice(0, 8).map(matchLine)));
      others = more;
    }
    if (others.length) {
      lines.push('', `Diğer ligler: ${others.map((o) => `${o.league.name} ${o.events.length} maç${o.events.some((e) => e.state === 'in') ? ' (canlı var)' : ''}`).join(' · ')}`);
    }
  }
  return {
    text: lines.join('\n'),
    links: [{ label: 'Canlı skorlar ve maç detayları →', href: leagueHref(primary) }],
    suggestions: [`${league.name} puan durumu`, today.offset === 0 ? 'Yarınki maçlar' : 'Bugünkü maçlar', 'Şampiyonlar Ligi maçları'],
    context: { intent: 'leagueScores', leagueId, day: today.offset != null ? { offset: today.offset, days: today.days, label } : null },
  };
}

/* ------------------------------------------------------------------ */
/* Lig tabloları, krallıklar, sezon tahmini                            */
/* ------------------------------------------------------------------ */

export async function standingsReply(leagueId, services) {
  const league = leagueOf(leagueId);
  try {
    const { rows } = await services.standings(leagueId);
    if (!rows.length) throw new Error('boş');
    const lines = rows.slice(0, 8).map((r) => `${r.rank}. **${r.name}** — ${r.points} puan (${r.played} maç, ${r.gd > 0 ? '+' : ''}${r.gd})`);
    const bottom = league.domestic && rows.length > 12 ? `\n…\nAlt sıralar: ${rows.slice(-3).map((r) => `${r.rank}. ${r.name} (${r.points})`).join(', ')}` : '';
    return {
      text: `${league.flag} **${league.name}** puan durumu:\n${lines.join('\n')}${bottom}`,
      links: [{ label: 'Tüm tablo →', href: leagueHref(leagueId, 'puan') }],
      suggestions: [`${league.name} şampiyon kim olur?`, `${league.name} gol krallığı`, `${league.name} maçları`],
      context: { intent: 'standings', leagueId },
    };
  } catch {
    return unavailable(`${league.name} puan durumuna`);
  }
}

export async function leadersReply(leagueId, kind, services) {
  const league = leagueOf(leagueId);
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
    const lines = list.slice(0, 5).map((p, i) => `${i + 1}. **${p.name}** (${p.team.name}) — ${p[key]} ${unit}, ${p.appearances} maç${odds[p.id] ? ` · krallık ${pct(odds[p.id])}` : ''}`);
    return {
      text: `${league.flag} **${league.name}** ${unit} krallığı:\n${lines.join('\n')}${Object.keys(odds).length ? '\n\nKrallık olasılıkları kalan maçlar simüle edilerek hesaplandı.' : ''}`,
      links: list.slice(0, 3).map((p) => ({ label: `${p.name} istatistikleri →`, href: `/spor/oyuncu/${leagueId}/${p.id}` })),
      suggestions: [key === 'goals' ? `${league.name} asist krallığı` : `${league.name} gol krallığı`, `${league.name} şampiyon kim olur?`, 'En iyi kaleciler'],
      context: { intent: key === 'goals' ? 'goalLeaders' : 'assistLeaders', leagueId },
    };
  } catch {
    return unavailable('Oyuncu istatistiklerine');
  }
}

export async function keepersReply(leagueId, services) {
  const league = leagueOf(leagueId);
  try {
    const keepers = (await services.keepers(leagueId)).sort((a, b) => b.saves - a.saves).slice(0, 5);
    if (!keepers.length) throw new Error('boş');
    const lines = keepers.map(
      (k, i) => `${i + 1}. **${k.name}** — ${k.saves} kurtarış, ${k.cleanSheets} maçta gol yemedi${k.savePct != null ? `, kurtarış oranı %${Math.round(k.savePct * 100)}` : ''}`,
    );
    return {
      text: `${league.flag} **${league.name}** kaleci istatistikleri:\n${lines.join('\n')}`,
      links: [{ label: 'Tüm oyuncu istatistikleri →', href: leagueHref(leagueId, 'oyuncular') }],
      suggestions: [`${league.name} gol krallığı`, `${league.name} puan durumu`],
      context: { intent: 'keepers', leagueId },
    };
  } catch {
    return unavailable('Kaleci istatistiklerine');
  }
}

export async function seasonReply(leagueId, services) {
  const league = leagueOf(leagueId);
  try {
    const [{ rows }, fixtures] = await Promise.all([services.standings(leagueId), services.fixtures(leagueId)]);
    if (!rows.length) throw new Error('boş');
    let ratings = null;
    if (services.results) {
      try {
        ratings = (await leagueRatings(leagueId, services)).ratings;
      } catch {
        ratings = null;
      }
    }
    const totalGames = totalLeagueGames(leagueId, rows.length);
    const sim = ratings ? simulateSeasonWithModel({ rows, fixtures, ratings, totalGames, sims: 2000 }) : simulateSeason({ rows, fixtures, totalGames, sims: 2000 });
    const title = [...sim.teams].sort((a, b) => b.title - a.title).slice(0, 4);
    const lines = title.map((t) => `• **${t.name}** — şampiyonluk ${pct(t.title)} (tahmini ${Math.round(t.expPoints)} puan)`);
    let text = `${league.flag} **${league.name}** sezon sonu tahmini (${sim.sims.toLocaleString('tr-TR')} simülasyon):\n${lines.join('\n')}`;
    if (league.domestic) {
      const releg = [...sim.teams].sort((a, b) => b.relegation - a.relegation).slice(0, 3);
      text += `\n\nKüme düşme riski en yüksek: ${releg.map((t) => `${t.name} ${pct(t.relegation)}`).join(', ')}`;
    }
    return {
      text,
      links: [{ label: 'Tüm tahmin tablosu →', href: leagueHref(leagueId, 'tahmin') }],
      suggestions: [`${league.name} gol krallığı`, `${league.name} puan durumu`, 'Premier Lig şampiyon kim olur?'],
      context: { intent: 'season', leagueId },
    };
  } catch {
    return unavailable('Sezon tahmini için verilere');
  }
}

/* ------------------------------------------------------------------ */
/* Oyuncu                                                              */
/* ------------------------------------------------------------------ */

export async function playerReply(player, services) {
  const league = leagueOf(player.leagueId);
  let rank = null;
  try {
    const { goals } = await services.leaders(player.leagueId);
    const sorted = [...goals].sort((a, b) => b.goals - a.goals);
    const i = sorted.findIndex((p) => String(p.id) === String(player.id));
    if (i >= 0) rank = i + 1;
  } catch {
    rank = null;
  }
  const perGame = player.appearances ? ` (maç başına ${num1((player.goals + player.assists) / player.appearances)} gol katkısı)` : '';
  return {
    text:
      `**${player.name}** (${player.team.name}) bu sezon ${league.name}'de **${player.goals} gol**, **${player.assists} asist** — ${player.appearances} maç${perGame}.` +
      (rank ? `\nGol krallığı sıralamasında ${rank}. sırada.` : ''),
    links: [{ label: `${player.name} istatistikleri →`, href: `/spor/oyuncu/${player.leagueId}/${player.id}` }],
    suggestions: [`${league.name} gol krallığı`, `${player.name} haberleri`],
    context: { intent: 'player', playerId: player.id, leagueId: player.leagueId },
  };
}

/** Sorgu için takım dizinini ve oyuncu dizinini dışarıya açar (yönlendirici kullanır) */
export const sportsIndexes = { loadTeamIndex, loadPlayerIndex };
export { DOMESTIC_LEAGUES };
