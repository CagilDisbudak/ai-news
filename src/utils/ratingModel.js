/**
 * Takım gücü modeli: zaman ağırlıklı Dixon-Coles Poisson regresyonu (MAP).
 *
 *   log λ_ev  = μ + h + hücum[ev] − savunma[dep]
 *   log λ_dep = μ     + hücum[dep] − savunma[ev]
 *
 * - Her maç, bugüne uzaklığına göre exp(−ξ·gün) ağırlıkla katılır: son haftalar
 *   daha ağır basar (form), geçen sezon hâlâ bilgi taşır.
 * - Hücum/savunma parametreleri geçen sezonun gücünden türetilen bir önselle
 *   (Gauss) düzenlenir: sezon başında 10 maçlık şans serileri aşırı tahmine dönüşmez.
 *   Ligden yeni çıkan takımlar için zayıf bir önsel kullanılır.
 * - Düşük skorlarda (0-0, 1-0, 0-1, 1-1) Dixon-Coles ρ düzeltmesi veriden tahmin edilir.
 * - Her parametrenin belirsizliği (Hessian'dan) saklanır; sezon simülasyonu bu
 *   belirsizliği örnekleyerek aşırı kesin olasılıklar üretmez.
 *
 * Parametreler, 6 ligde 2.582 maçlık haftalık geriye dönük testle ayarlanmıştır:
 * RPS 0,2082 (eski model) → 0,2021; sezon başında 0,2195 → 0,2064 (bkz. README).
 */
import { mulberry32, samplePoisson } from './random';

export const MODEL_DEFAULTS = {
  xi: 0.003, // günlük zaman sönümü (yarı ömür ≈ 230 gün)
  priorSigma: 0.22, // önselden sapmaya izin (log ölçek)
  priorShrink: 0.9, // geçen sezon gücünün yeni sezona taşınan oranı
  promotedAttack: -0.15, // ligden yeni çıkan takım önseli
  promotedDefense: -0.15,
  homePrior: 0.22,
  iterations: 40,
};

const DAY = 86400000;

/** Geçen sezon puan durumundan hücum/savunma önselleri */
export function priorsFromStandings(rows = [], { shrink = MODEL_DEFAULTS.priorShrink } = {}) {
  const played = rows.reduce((s, r) => s + (r.played || 0), 0);
  const goals = rows.reduce((s, r) => s + (r.gf || 0), 0);
  if (!played) return {};
  const avg = goals / played;
  const out = {};
  for (const r of rows) {
    if (!r.played) continue;
    const att = Math.log(Math.max(0.2, r.gf / r.played) / avg);
    const def = Math.log(avg / Math.max(0.2, r.ga / r.played));
    out[String(r.teamId)] = { att: att * shrink, def: def * shrink };
  }
  return out;
}

/** Dixon-Coles düşük skor düzeltmesi */
export function dcTau(h, a, l1, l2, rho) {
  if (h === 0 && a === 0) return 1 - l1 * l2 * rho;
  if (h === 0 && a === 1) return 1 + l1 * rho;
  if (h === 1 && a === 0) return 1 + l2 * rho;
  if (h === 1 && a === 1) return 1 - rho;
  return 1;
}

/**
 * @param matches [{ home, away, hg, ag, date }] (oynanmamışlar yok sayılır)
 * @param options { asOf, priors, xi, priorSigma, promotedAttack, promotedDefense, homePrior, iterations, teamIds }
 */
export function fitRatings(matches, options = {}) {
  const o = { ...MODEL_DEFAULTS, ...options };
  const asOf = o.asOf ?? Math.max(...matches.filter((m) => m.hg != null).map((m) => m.date), 0) + 1;
  const train = matches.filter((m) => m.hg != null && m.ag != null && m.date < asOf);
  const priors = o.priors || {};
  const hasPriors = Object.keys(priors).length > 0;

  const ids = new Set([...(o.teamIds || []).map(String)]);
  for (const m of train) {
    ids.add(String(m.home));
    ids.add(String(m.away));
  }
  const teamIds = [...ids];
  const index = new Map(teamIds.map((id, i) => [id, i]));
  const n = teamIds.length;

  // Önsel ortalamalar: geçen sezon gücü; bilinmeyen (yeni çıkan) takım zayıf başlar
  const pa = new Float64Array(n);
  const pd = new Float64Array(n);
  teamIds.forEach((id, i) => {
    const p = priors[id];
    pa[i] = p ? p.att : hasPriors ? o.promotedAttack : 0;
    pd[i] = p ? p.def : hasPriors ? o.promotedDefense : 0;
  });
  const invVar = 1 / (o.priorSigma * o.priorSigma);

  const H = new Int32Array(train.length);
  const A = new Int32Array(train.length);
  const Y1 = new Float64Array(train.length);
  const Y2 = new Float64Array(train.length);
  const W = new Float64Array(train.length);
  let goals = 0;
  let wsum = 0;
  train.forEach((m, k) => {
    H[k] = index.get(String(m.home));
    A[k] = index.get(String(m.away));
    Y1[k] = m.hg;
    Y2[k] = m.ag;
    W[k] = Math.exp((-o.xi * (asOf - m.date)) / DAY);
    goals += W[k] * (m.hg + m.ag);
    wsum += W[k];
  });

  const att = Float64Array.from(pa);
  const def = Float64Array.from(pd);
  let mu = Math.log(wsum > 0 ? goals / (2 * wsum) : 1.35);
  let home = o.homePrior;
  const gA = new Float64Array(n);
  const hA = new Float64Array(n);
  const gD = new Float64Array(n);
  const hD = new Float64Array(n);
  const L1 = new Float64Array(train.length);
  const L2 = new Float64Array(train.length);

  const computeLambdas = () => {
    for (let k = 0; k < train.length; k++) {
      L1[k] = Math.exp(mu + home + att[H[k]] - def[A[k]]);
      L2[k] = Math.exp(mu + att[A[k]] - def[H[k]]);
    }
  };

  for (let it = 0; it < o.iterations && train.length; it++) {
    // μ ve ev sahibi avantajı (ev avantajı için zayıf önsel)
    computeLambdas();
    let gmu = 0;
    let hmu = 0;
    let gh = -(home - o.homePrior) / 0.01;
    let hh = -1 / 0.01;
    for (let k = 0; k < train.length; k++) {
      gmu += W[k] * (Y1[k] - L1[k] + Y2[k] - L2[k]);
      hmu -= W[k] * (L1[k] + L2[k]);
      gh += W[k] * (Y1[k] - L1[k]);
      hh -= W[k] * L1[k];
    }
    mu -= gmu / hmu;
    home -= gh / hh;

    // Hücum
    computeLambdas();
    gA.fill(0);
    hA.fill(0);
    for (let k = 0; k < train.length; k++) {
      gA[H[k]] += W[k] * (Y1[k] - L1[k]);
      hA[H[k]] -= W[k] * L1[k];
      gA[A[k]] += W[k] * (Y2[k] - L2[k]);
      hA[A[k]] -= W[k] * L2[k];
    }
    for (let i = 0; i < n; i++) att[i] -= (gA[i] - (att[i] - pa[i]) * invVar) / (hA[i] - invVar);

    // Savunma (yüksek = iyi savunma)
    computeLambdas();
    gD.fill(0);
    hD.fill(0);
    for (let k = 0; k < train.length; k++) {
      gD[A[k]] -= W[k] * (Y1[k] - L1[k]);
      hD[A[k]] -= W[k] * L1[k];
      gD[H[k]] -= W[k] * (Y2[k] - L2[k]);
      hD[H[k]] -= W[k] * L2[k];
    }
    for (let i = 0; i < n; i++) def[i] -= (gD[i] - (def[i] - pd[i]) * invVar) / (hD[i] - invVar);

    // Önsel yoksa ölçek belirsizliğini gider (ortalama hücum = ortalama savunma = 0)
    if (!hasPriors) {
      const ma = att.reduce((s, v) => s + v, 0) / n;
      const md = def.reduce((s, v) => s + v, 0) / n;
      for (let i = 0; i < n; i++) {
        att[i] -= ma;
        def[i] -= md;
      }
      mu += ma - md;
    }
  }

  // Belirsizlik: sd ≈ 1 / sqrt(bilgi + önsel hassasiyeti)
  computeLambdas();
  gA.fill(0);
  gD.fill(0);
  for (let k = 0; k < train.length; k++) {
    gA[H[k]] += W[k] * L1[k];
    gA[A[k]] += W[k] * L2[k];
    gD[A[k]] += W[k] * L1[k];
    gD[H[k]] += W[k] * L2[k];
  }

  // Dixon-Coles ρ: düşük skorlu maçların ağırlıklı olabilirliğini en büyükleyen değer
  let rho = -0.05;
  let best = -Infinity;
  for (let r = -0.2; r <= 0.1001; r += 0.02) {
    let ll = 0;
    for (let k = 0; k < train.length; k++) {
      if (Y1[k] > 1 || Y2[k] > 1) continue;
      const t = dcTau(Y1[k], Y2[k], L1[k], L2[k], r);
      ll += t > 0 ? W[k] * Math.log(t) : -1e9;
    }
    if (ll > best) {
      best = ll;
      rho = r;
    }
  }

  const teams = {};
  teamIds.forEach((id, i) => {
    teams[id] = {
      att: att[i],
      def: def[i],
      attSd: 1 / Math.sqrt(gA[i] + invVar),
      defSd: 1 / Math.sqrt(gD[i] + invVar),
      known: train.some((m, k) => H[k] === i || A[k] === i),
    };
  });

  return {
    mu,
    home,
    rho: Math.max(-0.2, Math.min(0.1, rho)),
    teams,
    matches: train.length,
    asOf,
    unknown: { att: hasPriors ? o.promotedAttack : 0, def: hasPriors ? o.promotedDefense : 0, attSd: o.priorSigma, defSd: o.priorSigma },
  };
}

export function teamRating(ratings, id) {
  return ratings.teams[String(id)] || ratings.unknown;
}

export function expectedGoalsFromRatings(ratings, homeId, awayId, { neutral = false } = {}) {
  const h = teamRating(ratings, homeId);
  const a = teamRating(ratings, awayId);
  const adv = neutral ? ratings.home / 2 : ratings.home;
  return {
    lambdaHome: Math.exp(ratings.mu + adv + h.att - a.def),
    lambdaAway: Math.exp(ratings.mu + (neutral ? ratings.home / 2 : 0) + a.att - h.def),
  };
}

const factorials = [1];
for (let i = 1; i <= 15; i++) factorials[i] = factorials[i - 1] * i;
const pois = (k, l) => (Math.exp(-l) * l ** k) / factorials[k];

/** Skor matrisi ve türetilmiş olasılıklar */
export function outcomeProbabilities(lambdaHome, lambdaAway, rho = -0.05, maxGoals = 10) {
  let pH = 0;
  let pD = 0;
  let pA = 0;
  let over = 0;
  let btts = 0;
  let total = 0;
  const scores = [];
  for (let h = 0; h <= maxGoals; h++) {
    for (let a = 0; a <= maxGoals; a++) {
      const p = Math.max(0, pois(h, lambdaHome) * pois(a, lambdaAway) * dcTau(h, a, lambdaHome, lambdaAway, rho));
      total += p;
      if (h > a) pH += p;
      else if (h === a) pD += p;
      else pA += p;
      if (h + a > 2) over += p;
      if (h > 0 && a > 0) btts += p;
      scores.push({ home: h, away: a, p });
    }
  }
  const probs = { home: pH / total, draw: pD / total, away: pA / total };
  const pct = { home: Math.round(probs.home * 100), draw: Math.round(probs.draw * 100), away: 0 };
  pct.away = 100 - pct.home - pct.draw;
  return {
    probs,
    pct,
    over25: over / total,
    btts: btts / total,
    topScores: scores
      .sort((x, y) => y.p - x.p)
      .slice(0, 3)
      .map((s) => ({ ...s, p: s.p / total })),
  };
}

export function predictWithRatings(ratings, homeId, awayId) {
  const { lambdaHome, lambdaAway } = expectedGoalsFromRatings(ratings, homeId, awayId);
  const h = teamRating(ratings, homeId);
  const a = teamRating(ratings, awayId);
  const out = outcomeProbabilities(lambdaHome, lambdaAway, ratings.rho);
  const uncertainty = Math.sqrt(h.attSd ** 2 + a.defSd ** 2 + a.attSd ** 2 + h.defSd ** 2);
  const margin = Math.abs(out.probs.home - out.probs.away);
  return {
    ...out,
    lambdaHome,
    lambdaAway,
    // describePrediction ile uyumlu çarpanlar: hücum > 1 güçlü, savunma < 1 az gol yiyen
    strengths: {
      home: { ...h, attack: Math.exp(h.att), defense: Math.exp(-h.def), sample: h.known === false ? 0 : 10 },
      away: { ...a, attack: Math.exp(a.att), defense: Math.exp(-a.def), sample: a.known === false ? 0 : 10 },
    },
    uncertainty,
    confidence: uncertainty > 0.55 ? 'düşük' : uncertainty > 0.4 ? (margin > 0.3 ? 'orta' : 'orta-düşük') : margin > 0.3 ? 'yüksek' : 'orta',
    hasData: h.known !== false && a.known !== false,
  };
}

/**
 * Sezon simülasyonu: her simülasyonda takım güçleri belirsizlikleriyle örneklenir
 * (aynı sezon boyunca sabit), ardından kalan maçlar oynatılır.
 */
export function simulateWithRatings({ rows, fixtures = [], ratings, totalGames = null, sims = 4000, seed = 2026 }) {
  const n = rows.length;
  if (!n) return null;
  const index = new Map(rows.map((r, i) => [String(r.teamId), i]));
  const base = rows.map((r) => teamRating(ratings, r.teamId));

  const matches = [];
  const scheduled = new Array(n).fill(0);
  for (const f of fixtures) {
    const h = index.get(String(f.home?.id));
    const a = index.get(String(f.away?.id));
    if (h == null || a == null || h === a) continue;
    matches.push([h, a]);
    scheduled[h]++;
    scheduled[a]++;
  }
  const virtual = [];
  if (totalGames) {
    rows.forEach((r, i) => {
      const missing = Math.max(0, totalGames - r.played - scheduled[i]);
      for (let k = 0; k < missing; k++) virtual.push(i);
    });
  }

  const rand = mulberry32(seed);
  const gauss = () => {
    const u = 1 - rand();
    const v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const rankCounts = Array.from({ length: n }, () => new Uint32Array(n));
  const samples = Array.from({ length: n }, () => new Float32Array(sims));
  const sum = new Float64Array(n);
  const att = new Float64Array(n);
  const def = new Float64Array(n);
  const pts = new Float64Array(n);
  const gd = new Float64Array(n);
  const tie = new Float64Array(n);
  const order = Array.from({ length: n }, (_, i) => i);

  for (let s = 0; s < sims; s++) {
    for (let i = 0; i < n; i++) {
      att[i] = base[i].att + gauss() * base[i].attSd;
      def[i] = base[i].def + gauss() * base[i].defSd;
      pts[i] = rows[i].points || 0;
      gd[i] = rows[i].gd || 0;
      tie[i] = rand();
    }
    for (const [h, a] of matches) {
      const hg = samplePoisson(Math.exp(ratings.mu + ratings.home + att[h] - def[a]), rand);
      const ag = samplePoisson(Math.exp(ratings.mu + att[a] - def[h]), rand);
      gd[h] += hg - ag;
      gd[a] += ag - hg;
      if (hg > ag) pts[h] += 3;
      else if (hg < ag) pts[a] += 3;
      else {
        pts[h] += 1;
        pts[a] += 1;
      }
    }
    for (const i of virtual) {
      // Ortalama rakibe karşı tarafsız saha
      const f = samplePoisson(Math.exp(ratings.mu + ratings.home / 2 + att[i]), rand);
      const g = samplePoisson(Math.exp(ratings.mu + ratings.home / 2 - def[i]), rand);
      gd[i] += f - g;
      pts[i] += f > g ? 3 : f === g ? 1 : 0;
    }
    order.sort((x, y) => pts[y] - pts[x] || gd[y] - gd[x] || tie[y] - tie[x]);
    for (let p = 0; p < n; p++) rankCounts[order[p]][p]++;
    for (let i = 0; i < n; i++) {
      sum[i] += pts[i];
      samples[i][s] = pts[i];
    }
  }
  return { rankCounts, samples, sum, sims, fixtures: matches.length, virtualGames: virtual.length };
}

/* ------------------------------------------------------------------ */
/* Geriye dönük test metrikleri                                        */
/* ------------------------------------------------------------------ */

/** Tek maç için metrikler: 1X2 log kaybı, Brier, RPS, isabet */
export function scorePrediction(probs, hg, ag) {
  const outcome = hg > ag ? 0 : hg === ag ? 1 : 2;
  const p = [probs.home, probs.draw, probs.away];
  const eps = 1e-12;
  const logLoss = -Math.log(Math.max(eps, p[outcome]));
  const brier = p.reduce((s, pi, i) => s + (pi - (i === outcome ? 1 : 0)) ** 2, 0);
  // Ranked Probability Score (sonuçların sırası önemli: ev > beraberlik > deplasman)
  const cum = [p[0], p[0] + p[1]];
  const obs = [outcome === 0 ? 1 : 0, outcome <= 1 ? 1 : 0];
  const rps = ((cum[0] - obs[0]) ** 2 + (cum[1] - obs[1]) ** 2) / 2;
  const predicted = p.indexOf(Math.max(...p));
  return { logLoss, brier, rps, hit: predicted === outcome ? 1 : 0, outcome };
}

/**
 * İki sezonun önsellerini birleştirir (son sezon ağırlıklı). Yalnızca bir önceki
 * sezonda olan takım (ör. geçen yıl yükselen) kendi değeriyle, yalnızca iki sezon
 * önce olan takım (ör. yeniden yükselen) yeni çıkan önseline yaklaştırılarak alınır.
 */
export function blendPriors(last = {}, previous = {}, { recentWeight = 0.7, promotedAttack = MODEL_DEFAULTS.promotedAttack, promotedDefense = MODEL_DEFAULTS.promotedDefense } = {}) {
  if (!Object.keys(previous).length) return last;
  const out = {};
  for (const [id, x] of Object.entries(last)) {
    const y = previous[id];
    out[id] = y ? { att: recentWeight * x.att + (1 - recentWeight) * y.att, def: recentWeight * x.def + (1 - recentWeight) * y.def } : x;
  }
  for (const [id, y] of Object.entries(previous)) {
    if (!out[id]) out[id] = { att: 0.5 * y.att + 0.5 * promotedAttack, def: 0.5 * y.def + 0.5 * promotedDefense };
  }
  return out;
}

/**
 * Canlı doğruluk: bu sezonun son haftalarında, her haftayı yalnızca öncesindeki
 * maçlarla eğitilmiş modelle tahmin eder ve gerçek sonuçlarla karşılaştırır.
 */
export function rollingBacktest(results, { priors = {}, weeks = 8, minTrain = 30 } = {}) {
  const played = results.filter((m) => m.hg != null).sort((a, b) => a.date - b.date);
  if (played.length < minTrain + 10) return null;
  const end = played[played.length - 1].date + 1;
  const scores = [];
  const base = [];
  for (let w = weeks; w >= 1; w--) {
    const t = end - w * 7 * DAY;
    const train = played.filter((m) => m.date < t);
    const test = played.filter((m) => m.date >= t && m.date < t + 7 * DAY);
    if (train.length < minTrain || !test.length) continue;
    const ratings = fitRatings(train, { asOf: t, priors });
    const f = [1, 1, 1];
    for (const m of train) f[m.hg > m.ag ? 0 : m.hg === m.ag ? 1 : 2]++;
    const tot = f[0] + f[1] + f[2];
    for (const m of test) {
      scores.push(scorePrediction(predictWithRatings(ratings, m.home, m.away).probs, m.hg, m.ag));
      base.push(scorePrediction({ home: f[0] / tot, draw: f[1] / tot, away: f[2] / tot }, m.hg, m.ag));
    }
  }
  if (scores.length < 10) return null;
  const mean = (arr, k) => arr.reduce((s, x) => s + x[k], 0) / arr.length;
  const rps = mean(scores, 'rps');
  const baseRps = mean(base, 'rps');
  return {
    matches: scores.length,
    hitRate: mean(scores, 'hit'),
    rps,
    baselineRps: baseRps,
    improvement: (baseRps - rps) / baseRps,
  };
}
