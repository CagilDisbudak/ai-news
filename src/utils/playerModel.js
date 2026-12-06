/**
 * Oyuncu projeksiyonları (takım modeline bağlı).
 *
 * Bir oyuncunun kalan golleri = takımın kalan maçlardaki beklenen golleri
 *   × oyuncunun takım gollerindeki payı × forma şansı.
 * Pay, Gamma-Poisson (konjuge) önseliyle küçültülür: az golle "takımın tüm
 * gollerini o atıyor" gibi abartılı oranlar oluşmaz. Belirsizlik, payın
 * dağılımından örneklenerek aralıklara ve krallık olasılıklarına yansır.
 */
import { mulberry32, samplePoisson, sampleGamma } from './random';
import { expectedGoalsFromRatings, teamRating } from './ratingModel';

// Önsel: listedeki bir oyuncu takım gollerinin ~%12'sini, asistlerin ~%10'unu üretir; güç = 8 gol
const GOAL_PRIOR = { mean: 0.12, strength: 8 };
const ASSIST_PRIOR = { mean: 0.1, strength: 8 };
const ASSISTS_PER_GOAL = 0.72; // takım asist sayısı ≈ gollerin %72'si

/** Takımın kalan maçlarında beklenen toplam gol */
export function teamRemainingGoals(ratings, teamId, { fixtures = [], remaining = 0 } = {}) {
  if (!ratings) return null;
  const id = String(teamId);
  let total = 0;
  let counted = 0;
  for (const f of fixtures) {
    const h = String(f.home?.id);
    const a = String(f.away?.id);
    if (h !== id && a !== id) continue;
    const { lambdaHome, lambdaAway } = expectedGoalsFromRatings(ratings, h, a);
    total += h === id ? lambdaHome : lambdaAway;
    counted++;
  }
  // Fikstürü bilinmeyen maçlar: ortalama rakibe karşı tarafsız saha
  const missing = Math.max(0, remaining - counted);
  if (missing) total += missing * Math.exp(ratings.mu + ratings.home / 2 + teamRating(ratings, id).att);
  return total;
}

function posterior(count, teamTotal, prior) {
  const shape = count + prior.mean * prior.strength;
  const rate = teamTotal + prior.strength;
  return { shape, rate, mean: shape / rate };
}

function quantilesBySimulation(base, shape, scale, rand, sims = 1500) {
  const out = new Array(sims);
  for (let s = 0; s < sims; s++) out[s] = base + samplePoisson(sampleGamma(shape, rand) * scale, rand);
  out.sort((x, y) => x - y);
  return [out[Math.floor(sims * 0.1)], out[Math.floor(sims * 0.9)]];
}

/**
 * @param player { goals, assists, appearances }
 * @param team   { played, goals, remainingGoals (takımın kalan beklenen golü), remaining (maç) }
 */
export function projectPlayerWithModel(player, team, { seed = 1 } = {}) {
  const goals = player.goals || 0;
  const assists = player.assists || 0;
  const apps = player.appearances || 0;
  const played = team?.played || 0;
  const availability = played > 0 ? Math.min(1, apps / played) : 0.8;
  const teamGoals = Math.max(goals, team?.goals || 0);
  const remGoals = team?.remainingGoals ?? (team?.remaining || 0) * 1.35;

  const g = posterior(goals, teamGoals, GOAL_PRIOR);
  const a = posterior(assists, teamGoals * ASSISTS_PER_GOAL, ASSIST_PRIOR);
  const scaleG = (remGoals * availability) / g.rate;
  const scaleA = (remGoals * ASSISTS_PER_GOAL * availability) / a.rate;
  const expGoals = g.mean * remGoals * availability;
  const expAssists = a.mean * remGoals * ASSISTS_PER_GOAL * availability;
  const rand = mulberry32(seed + goals * 31 + apps * 7);

  return {
    availability,
    remainingApps: (team?.remaining || 0) * availability,
    goalShare: g.mean,
    expGoals,
    expAssists,
    projGoals: goals + expGoals,
    projAssists: assists + expAssists,
    goalsRange: quantilesBySimulation(goals, g.shape, scaleG, rand),
    assistsRange: quantilesBySimulation(assists, a.shape, scaleA, rand),
    params: { g, a, scaleG, scaleA },
  };
}

/** Krallık olasılıkları: her simülasyonda oyuncu payı da belirsizliğiyle örneklenir */
export function kingOdds(players, teamInfo, { key = 'goals', sims = 5000, seed = 7, candidates = 15 } = {}) {
  const pool = [...players].sort((x, y) => y[key] - x[key]).slice(0, candidates);
  const params = pool.map((p) => {
    const proj = projectPlayerWithModel(p, teamInfo(p.team?.id));
    return key === 'assists' ? { shape: proj.params.a.shape, scale: proj.params.scaleA } : { shape: proj.params.g.shape, scale: proj.params.scaleG };
  });
  const rand = mulberry32(seed);
  const wins = new Float64Array(pool.length);
  const finals = new Array(pool.length);
  for (let s = 0; s < sims; s++) {
    let best = -1;
    for (let i = 0; i < pool.length; i++) {
      finals[i] = pool[i][key] + samplePoisson(sampleGamma(params[i].shape, rand) * params[i].scale, rand);
      if (finals[i] > best) best = finals[i];
    }
    const leaders = [];
    for (let i = 0; i < pool.length; i++) if (finals[i] === best) leaders.push(i);
    for (const i of leaders) wins[i] += 1 / leaders.length;
  }
  return Object.fromEntries(pool.map((p, i) => [p.id, wins[i] / sims]));
}

/** Kaleci: kalan maçlarda gol yememe ve yenilecek gol (takım modelinden) */
export function projectKeeperWithModel(keeper, { ratings, teamId, teamRow, fixtures = [], remaining = 0 }) {
  const played = teamRow?.played || 0;
  const availability = played > 0 ? Math.min(1, (keeper.appearances || 0) / played) : 0.8;
  const id = String(teamId);
  let cs = 0;
  let conceded = 0;
  let counted = 0;
  for (const f of fixtures) {
    const h = String(f.home?.id);
    const a = String(f.away?.id);
    if (h !== id && a !== id) continue;
    const { lambdaHome, lambdaAway } = expectedGoalsFromRatings(ratings, h, a);
    const against = h === id ? lambdaAway : lambdaHome;
    cs += Math.exp(-against);
    conceded += against;
    counted++;
  }
  const missing = Math.max(0, remaining - counted);
  if (missing) {
    const against = Math.exp(ratings.mu + ratings.home / 2 - teamRating(ratings, id).def);
    cs += missing * Math.exp(-against);
    conceded += missing * against;
  }
  const remainingApps = remaining * availability;
  const savesPerApp = keeper.appearances ? (keeper.saves || 0) / keeper.appearances : 0;
  return {
    availability,
    projCleanSheets: (keeper.cleanSheets || 0) + cs * availability,
    projConceded: (keeper.goalsConceded || 0) + conceded * availability,
    projSaves: (keeper.saves || 0) + savesPerApp * remainingApps,
    concededPerGame: remaining ? conceded / Math.max(1, counted + missing) : null,
  };
}
