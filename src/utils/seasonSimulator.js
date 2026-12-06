/**
 * Sezon ve oyuncu projeksiyonları.
 *
 * - simulateSeason: Kalan her maçı Poisson modeliyle (matchPredictor.expectedGoals)
 *   binlerce kez oynatır; beklenen puan, sıralama ve bölge (şampiyonluk, Avrupa,
 *   küme düşme) olasılıklarını verir.
 * - projectPlayer / goldenBootOdds: Gol-asist oranı, takımın kalan maçı ve
 *   oyuncunun forma şansına göre sezon sonu tahmini ve krallık olasılığı.
 * - projectKeeper: Kalan maçlarda rakiplerin gol beklentisinden gol yememe olasılıkları.
 * - projectTeam: Takımın kendi fikstüründen deterministik beklenen puan.
 *
 * Tohumlu rastgele sayı üreteci kullanılır: aynı veri her zaman aynı sonucu verir.
 */
import { isEuropeZone, isRelegationZone } from '../services/sportsService';
import { expectedGoals, leagueAverage, predictMatch } from './matchPredictor';
import { mulberry32, samplePoisson } from './random';
import { predictWithRatings, simulateWithRatings } from './ratingModel';

export { mulberry32, samplePoisson };

/** Poisson dağılımının q yüzdelik değeri (ör. %10 ve %90 aralığı için) */
export function poissonQuantile(lambda, q) {
  if (lambda <= 0) return 0;
  let k = 0;
  let p = Math.exp(-lambda);
  let cdf = p;
  while (cdf < q && k < 500) {
    k++;
    p *= lambda / k;
    cdf += p;
  }
  return k;
}

const percentile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))))];

/**
 * @param rows       Puan durumu satırları (teamId, points, gd, gf, ga, played, rank, zone)
 * @param fixtures   Kalan maçlar ({ home: {id}, away: {id} })
 * @param totalGames Takım başına toplam lig maçı (fikstürde eksik maç varsa ortalama rakibe karşı tamamlanır)
 */
export function simulateSeason({ rows, fixtures = [], totalGames = null, sims = 4000, seed = 2026 }) {
  const n = rows.length;
  if (n === 0) return { teams: [], fixtures: 0, sims: 0 };
  const index = new Map(rows.map((r, i) => [String(r.teamId), i]));
  const avg = leagueAverage(rows);

  const matches = [];
  const scheduled = new Array(n).fill(0);
  for (const f of fixtures) {
    const h = index.get(String(f.home?.id));
    const a = index.get(String(f.away?.id));
    if (h == null || a == null || h === a) continue;
    const { lambdaHome, lambdaAway } = expectedGoals(rows[h], rows[a], rows, { avg });
    matches.push([h, a, lambdaHome, lambdaAway]);
    scheduled[h]++;
    scheduled[a]++;
  }

  // Fikstürü henüz açıklanmamış maçlar: ortalama bir rakibe karşı tarafsız sahada
  const virtual = [];
  if (totalGames) {
    rows.forEach((r, i) => {
      const missing = Math.max(0, totalGames - r.played - scheduled[i]);
      if (!missing) return;
      const { lambdaHome, lambdaAway } = expectedGoals(r, null, rows, { avg, neutral: true });
      for (let k = 0; k < missing; k++) virtual.push([i, lambdaHome, lambdaAway]);
    });
  }

  const rand = mulberry32(seed);
  const rankCounts = Array.from({ length: n }, () => new Uint32Array(n));
  const pointSamples = Array.from({ length: n }, () => new Float32Array(sims));
  const pointSum = new Float64Array(n);
  const basePts = rows.map((r) => r.points || 0);
  const baseGd = rows.map((r) => r.gd || 0);
  const pts = new Float64Array(n);
  const gd = new Float64Array(n);
  const tie = new Float64Array(n);
  const order = Array.from({ length: n }, (_, i) => i);

  for (let s = 0; s < sims; s++) {
    for (let i = 0; i < n; i++) {
      pts[i] = basePts[i];
      gd[i] = baseGd[i];
      tie[i] = rand();
    }
    for (const [h, a, lh, la] of matches) {
      const hg = samplePoisson(lh, rand);
      const ag = samplePoisson(la, rand);
      gd[h] += hg - ag;
      gd[a] += ag - hg;
      if (hg > ag) pts[h] += 3;
      else if (hg < ag) pts[a] += 3;
      else {
        pts[h] += 1;
        pts[a] += 1;
      }
    }
    for (const [i, lf, la] of virtual) {
      const f = samplePoisson(lf, rand);
      const g = samplePoisson(la, rand);
      gd[i] += f - g;
      pts[i] += f > g ? 3 : f === g ? 1 : 0;
    }
    order.sort((x, y) => pts[y] - pts[x] || gd[y] - gd[x] || tie[y] - tie[x]);
    for (let pos = 0; pos < n; pos++) rankCounts[order[pos]][pos]++;
    for (let i = 0; i < n; i++) {
      pointSum[i] += pts[i];
      pointSamples[i][s] = pts[i];
    }
  }

  return summarizeSimulation(rows, {
    rankCounts,
    samples: pointSamples,
    sum: pointSum,
    sims,
    fixtures: matches.length,
    virtualGames: virtual.length,
  });
}

/** Simülasyon sayaçlarından takım bazında beklenen puan, aralık ve bölge olasılıkları */
export function summarizeSimulation(rows, { rankCounts, samples, sum, sims, fixtures, virtualGames }) {
  const byRank = [...rows].sort((a, b) => a.rank - b.rank);
  const zoneAt = byRank.map((r) => r.zone || null);
  const teams = rows.map((r, i) => {
    const rankProbs = Array.from(rankCounts[i], (c) => c / sims);
    const sorted = Array.from(samples[i]).sort((a, b) => a - b);
    let europe = 0;
    let relegation = 0;
    const zoneProbs = {};
    rankProbs.forEach((p, pos) => {
      const z = zoneAt[pos];
      if (z) zoneProbs[z] = (zoneProbs[z] || 0) + p;
      if (isEuropeZone(z)) europe += p;
      if (isRelegationZone(z)) relegation += p;
    });
    return {
      ...r,
      expPoints: sum[i] / sims,
      pointsLow: percentile(sorted, 0.1),
      pointsHigh: percentile(sorted, 0.9),
      expRank: rankProbs.reduce((acc, p, pos) => acc + p * (pos + 1), 0),
      title: rankProbs[0],
      europe,
      relegation,
      zoneProbs,
      rankProbs,
    };
  });
  teams.sort((a, b) => b.expPoints - a.expPoints || a.expRank - b.expRank);
  return { teams, fixtures, virtualGames, sims, zoneOrder: [...new Set(zoneAt.filter(Boolean))] };
}

/** Takım modeliyle (parametre belirsizliği dahil) sezon simülasyonu */
export function simulateSeasonWithModel({ rows, fixtures = [], ratings, totalGames = null, sims = 4000, seed = 2026 }) {
  const raw = simulateWithRatings({ rows, fixtures, ratings, totalGames, sims, seed });
  return raw ? summarizeSimulation(rows, raw) : { teams: [], fixtures: 0, sims: 0, zoneOrder: [] };
}

/* ------------------------------------------------------------------ */
/* Oyuncular                                                           */
/* ------------------------------------------------------------------ */

/**
 * Sezon sonu gol/asist tahmini. Az maçta yüksek oranlar abartılmasın diye
 * oran, maç sayısı arttıkça kendi değerine, azsa %75'ine doğru çekilir.
 */
export function projectPlayer({ goals = 0, assists = 0, appearances = 0 }, { teamPlayed = 0, teamRemaining = 0 } = {}) {
  const availability = teamPlayed > 0 ? Math.min(1, appearances / teamPlayed) : 0.8;
  const remainingApps = teamRemaining * availability;
  const shrink = appearances / (appearances + 3);
  const factor = shrink + 0.75 * (1 - shrink);
  const goalRate = appearances ? (goals / appearances) * factor : 0;
  const assistRate = appearances ? (assists / appearances) * factor : 0;
  const expGoals = goalRate * remainingApps;
  const expAssists = assistRate * remainingApps;
  return {
    availability,
    remainingApps,
    goalRate,
    assistRate,
    expGoals,
    expAssists,
    projGoals: goals + expGoals,
    projAssists: assists + expAssists,
    goalsRange: [goals + poissonQuantile(expGoals, 0.1), goals + poissonQuantile(expGoals, 0.9)],
    assistsRange: [assists + poissonQuantile(expAssists, 0.1), assists + poissonQuantile(expAssists, 0.9)],
  };
}

/**
 * Gol/asist krallığı olasılıkları: adayların kalan katkısı Poisson ile simüle edilir.
 * `teamInfo(teamId)` -> { played, remaining }
 */
export function goldenBootOdds(players, teamInfo, { key = 'goals', sims = 5000, seed = 7, candidates = 15 } = {}) {
  const pool = [...players].sort((a, b) => b[key] - a[key]).slice(0, candidates);
  const lambdas = pool.map((p) => {
    const t = teamInfo(p.team?.id) || {};
    const proj = projectPlayer(p, { teamPlayed: t.played, teamRemaining: t.remaining });
    return key === 'assists' ? proj.expAssists : proj.expGoals;
  });
  const wins = new Float64Array(pool.length);
  const rand = mulberry32(seed);
  const finals = new Array(pool.length);
  for (let s = 0; s < sims; s++) {
    let best = -1;
    for (let i = 0; i < pool.length; i++) {
      finals[i] = pool[i][key] + samplePoisson(lambdas[i], rand);
      if (finals[i] > best) best = finals[i];
    }
    const leaders = [];
    for (let i = 0; i < pool.length; i++) if (finals[i] === best) leaders.push(i);
    for (const i of leaders) wins[i] += 1 / leaders.length; // eşitlikte paylaştır
  }
  return Object.fromEntries(pool.map((p, i) => [p.id, wins[i] / sims]));
}

/** Kaleci: kalan maçlarda gol yememe (clean sheet) ve yenilecek gol beklentisi */
export function projectKeeper(keeper, { teamRow, rows = [], fixtures = [], teamRemaining = 0 }) {
  const played = teamRow?.played || 0;
  const availability = played > 0 ? Math.min(1, (keeper.appearances || 0) / played) : 0.8;
  const avg = leagueAverage(rows);
  let expCleanSheets = 0;
  let expConceded = 0;
  const teamFixtures = fixtures.filter((f) => String(f.home?.id) === String(teamRow?.teamId) || String(f.away?.id) === String(teamRow?.teamId));
  for (const f of teamFixtures) {
    const isHome = String(f.home?.id) === String(teamRow?.teamId);
    const opp = rows.find((r) => String(r.teamId) === String(isHome ? f.away?.id : f.home?.id)) || null;
    const { lambdaHome, lambdaAway } = isHome ? expectedGoals(teamRow, opp, rows, { avg }) : expectedGoals(opp, teamRow, rows, { avg });
    const against = isHome ? lambdaAway : lambdaHome;
    expCleanSheets += Math.exp(-against) * availability;
    expConceded += against * availability;
  }
  // Fikstür bilinmiyorsa takımın sezon ortalamasıyla
  const missing = Math.max(0, teamRemaining - teamFixtures.length);
  if (missing > 0 && teamRow) {
    const againstAvg = (teamRow.ga + avg * 4) / (played + 4);
    expCleanSheets += missing * Math.exp(-againstAvg) * availability;
    expConceded += missing * againstAvg * availability;
  }
  const savesPerApp = keeper.appearances ? (keeper.saves || 0) / keeper.appearances : 0;
  const remainingApps = teamRemaining * availability;
  return {
    availability,
    projCleanSheets: (keeper.cleanSheets || 0) + expCleanSheets,
    projConceded: (keeper.goalsConceded || 0) + expConceded,
    projSaves: (keeper.saves || 0) + savesPerApp * remainingApps,
    concededPerGame: remainingApps > 0 ? expConceded / remainingApps : null,
  };
}

/** Takımın kendi fikstüründen beklenen sezon sonu puanı ve maç bazında olasılıklar */
export function projectTeam(teamRow, { rows = [], fixtures = [], totalGames = null, ratings = null }) {
  if (!teamRow) return null;
  const id = String(teamRow.teamId);
  let exp = 0;
  let variance = 0;
  const matches = fixtures
    .filter((f) => String(f.home?.id) === id || String(f.away?.id) === id)
    .map((f) => {
      const isHome = String(f.home?.id) === id;
      const oppId = String(isHome ? f.away?.id : f.home?.id);
      const opp = rows.find((r) => String(r.teamId) === oppId) || null;
      const pred = ratings
        ? predictWithRatings(ratings, f.home?.id, f.away?.id)
        : isHome
          ? predictMatch({ home: teamRow, away: opp, rows })
          : predictMatch({ home: opp, away: teamRow, rows });
      const win = isHome ? pred.probs.home : pred.probs.away;
      const loss = isHome ? pred.probs.away : pred.probs.home;
      const draw = pred.probs.draw;
      const mean = 3 * win + draw;
      exp += mean;
      variance += 9 * win + draw - mean * mean;
      return { fixture: f, isHome, win, draw, loss, pct: isHome ? pred.pct : { home: pred.pct.away, draw: pred.pct.draw, away: pred.pct.home } };
    });

  const missing = totalGames ? Math.max(0, totalGames - teamRow.played - matches.length) : 0;
  if (missing) {
    const ppg = teamRow.played ? teamRow.points / teamRow.played : 1.35;
    exp += missing * ppg;
    variance += missing * 1.2;
  }
  const sd = Math.sqrt(Math.max(0, variance));
  return {
    expPoints: teamRow.points + exp,
    range: [Math.round(teamRow.points + exp - 1.28 * sd), Math.round(teamRow.points + exp + 1.28 * sd)],
    matches,
    missing,
  };
}
