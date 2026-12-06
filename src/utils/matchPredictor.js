/**
 * Maç tahmin modeli: Poisson + Dixon-Coles düzeltmesi.
 *
 * 1. Lig ortalamasına göre her takımın hücum gücü (attığı gol / ortalama) ve
 *    savunma zaafı (yediği gol / ortalama) hesaplanır. Az maç oynanmışsa
 *    değerler Bayesçi bir önselle 1'e doğru çekilir.
 * 2. Beklenen goller (λ) = lig ortalaması × (hücum × rakip savunma)^0.85 × saha etkisi
 *    (+ küçük bir form düzeltmesi).
 * 3. Skor olasılıkları bağımsız Poisson dağılımından, düşük skorlarda
 *    Dixon-Coles düzeltmesiyle hesaplanır.
 *
 * Tamamen deterministiktir: aynı veriler her zaman aynı tahmini üretir.
 */

const HOME_ADV = 1.12;
const AWAY_ADV = 0.9;
const PRIOR_GAMES = 4;
const RHO = -0.06;
const MAX_GOALS = 8;
// Güç çarpımlarını yumuşatır: toplam verilerden türetilen oranlar uçlarda abartılı olur
const DAMPING = 0.85;

const factorial = (n) => (n <= 1 ? 1 : n * factorial(n - 1));
export const poisson = (k, lambda) => (Math.exp(-lambda) * lambda ** k) / factorial(k);

function dixonColesTau(h, a, lh, la) {
  if (h === 0 && a === 0) return 1 - lh * la * RHO;
  if (h === 0 && a === 1) return 1 + lh * RHO;
  if (h === 1 && a === 0) return 1 + la * RHO;
  if (h === 1 && a === 1) return 1 - RHO;
  return 1;
}

export function formPoints(form) {
  if (!form) return null;
  const chars = form.toUpperCase().replace(/[^WDLGBM]/g, '').split('');
  if (chars.length === 0) return null;
  const pts = chars.map((c) => (c === 'W' || c === 'G' ? 3 : c === 'D' || c === 'B' ? 1 : 0));
  return pts.reduce((a, b) => a + b, 0) / pts.length;
}

export function leagueAverage(rows) {
  const played = rows.reduce((s, r) => s + (r.played || 0), 0);
  const goals = rows.reduce((s, r) => s + (r.gf || 0), 0);
  return played > 0 ? goals / played : 1.35;
}

export function teamStrength(row, avg) {
  if (!row || !row.played) return { attack: 1, defense: 1, sample: 0 };
  const attack = (row.gf + avg * PRIOR_GAMES) / (row.played + PRIOR_GAMES) / avg;
  const defense = (row.ga + avg * PRIOR_GAMES) / (row.played + PRIOR_GAMES) / avg;
  return { attack, defense, sample: row.played };
}

/** İki takım için beklenen goller (λ). Sezon simülasyonu da bu fonksiyonu kullanır. */
export function expectedGoals(home, away, rows = [], { homeForm, awayForm, avg: givenAvg, neutral = false } = {}) {
  const avg = givenAvg ?? leagueAverage(rows);
  const hs = teamStrength(home, avg);
  const as = teamStrength(away, avg);
  const formAdj = (form) => {
    const p = formPoints(form);
    return p == null ? 1 : 1 + (p - 1.4) * 0.05;
  };
  const ha = neutral ? 1 : HOME_ADV;
  const aa = neutral ? 1 : AWAY_ADV;
  return {
    avg,
    hs,
    as,
    lambdaHome: Math.max(0.15, avg * (hs.attack * as.defense) ** DAMPING * ha * formAdj(homeForm)),
    lambdaAway: Math.max(0.15, avg * (as.attack * hs.defense) ** DAMPING * aa * formAdj(awayForm)),
  };
}

export function predictMatch({ home, away, rows = [], homeForm, awayForm }) {
  const { avg, hs, as, lambdaHome, lambdaAway } = expectedGoals(home, away, rows, { homeForm, awayForm });

  let pHome = 0;
  let pDraw = 0;
  let pAway = 0;
  let pOver25 = 0;
  let pBtts = 0;
  const scores = [];

  for (let h = 0; h <= MAX_GOALS; h++) {
    for (let a = 0; a <= MAX_GOALS; a++) {
      const p = poisson(h, lambdaHome) * poisson(a, lambdaAway) * dixonColesTau(h, a, lambdaHome, lambdaAway);
      if (h > a) pHome += p;
      else if (h === a) pDraw += p;
      else pAway += p;
      if (h + a > 2) pOver25 += p;
      if (h > 0 && a > 0) pBtts += p;
      scores.push({ home: h, away: a, p });
    }
  }

  const total = pHome + pDraw + pAway;
  const norm = (x) => x / total;
  const probs = { home: norm(pHome), draw: norm(pDraw), away: norm(pAway) };

  // Yuvarlanmış yüzdelerin toplamı tam 100 olsun
  const pct = { home: Math.round(probs.home * 100), draw: Math.round(probs.draw * 100), away: 0 };
  pct.away = 100 - pct.home - pct.draw;

  const topScores = scores
    .sort((x, y) => y.p - x.p)
    .slice(0, 3)
    .map((s) => ({ ...s, p: s.p / total }));

  const sample = Math.min(hs.sample, as.sample);
  const margin = Math.max(probs.home, probs.away) - Math.min(probs.home, probs.away);
  const confidence = sample === 0 ? 'düşük' : sample < 5 ? 'orta-düşük' : margin > 0.3 ? 'yüksek' : 'orta';

  return {
    lambdaHome,
    lambdaAway,
    probs,
    pct,
    over25: norm(pOver25),
    btts: norm(pBtts),
    topScores,
    strengths: { home: hs, away: as },
    leagueAvg: avg,
    confidence,
    hasData: hs.sample > 0 && as.sample > 0,
  };
}

const pctText = (x) => `%${Math.round(x * 100)}`;

/** Sayılarla tutarlı, okunabilir bir maç yorumu üretir. */
export function describePrediction(result, homeName, awayName) {
  const { probs, lambdaHome, lambdaAway, strengths, over25, btts, topScores, hasData } = result;
  const parts = [];

  if (!hasData) {
    parts.push('Bu takımlardan en az biri için lig verisi bulunamadı; tahmin yalnızca saha avantajına dayanıyor.');
  }

  const diff = probs.home - probs.away;
  if (Math.abs(diff) < 0.08) {
    parts.push(`${homeName} ile ${awayName} arasında dengeli bir mücadele bekleniyor; beraberlik ihtimali ${pctText(probs.draw)}.`);
  } else {
    const fav = diff > 0 ? homeName : awayName;
    const favP = diff > 0 ? probs.home : probs.away;
    const strong = favP > 0.6 ? 'açık ara favori' : favP > 0.47 ? 'favori' : 'hafif favori';
    parts.push(`Model ${fav} tarafını ${pctText(favP)} kazanma ihtimaliyle ${strong} görüyor.`);
  }

  parts.push(`Beklenen goller: ${homeName} ${lambdaHome.toFixed(2)} – ${awayName} ${lambdaAway.toFixed(2)}.`);

  const notes = [];
  if (strengths.home.attack > 1.25) notes.push(`${homeName} ligin en üretken hücumlarından birine sahip`);
  if (strengths.away.attack > 1.25) notes.push(`${awayName} deplasmanda da gol tehdidi yaratabilecek bir hücuma sahip`);
  if (strengths.home.defense < 0.8) notes.push(`${homeName} savunması lig ortalamasının belirgin şekilde altında gol yiyor`);
  if (strengths.away.defense < 0.8) notes.push(`${awayName} savunması oldukça sağlam`);
  if (strengths.home.defense > 1.25) notes.push(`${homeName} savunmasında sorunlar var`);
  if (strengths.away.defense > 1.25) notes.push(`${awayName} çok gol yiyen bir savunmaya sahip`);
  if (notes.length) parts.push(`${notes.slice(0, 2).join('; ')}.`);

  parts.push(
    over25 > 0.55
      ? `Gollü bir maç olasılığı yüksek (2.5 üst ${pctText(over25)}, karşılıklı gol ${pctText(btts)}).`
      : over25 < 0.42
        ? `Kontrollü, az gollü bir oyun bekleniyor (2.5 alt ${pctText(1 - over25)}).`
        : `2.5 üst/alt dengede (${pctText(over25)} üst).`
  );

  const best = topScores[0];
  if (best) parts.push(`En olası skor: ${best.home}-${best.away} (${pctText(best.p)}).`);

  return parts.join(' ');
}
