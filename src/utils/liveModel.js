/**
 * Canlı (maç içi) tahmin modeli.
 *
 * Maç öncesi beklenen goller (λ) kalan süreye göre ölçeklenir; o anki skor
 * başlangıç noktasıdır. Kalan gol sayıları bağımsız Poisson kabul edilir ve
 * maç sonu skor dağılımı buradan hesaplanır.
 *
 * - Goller maç boyunca düzgün dağılmaz: sona doğru sıklaşır (yorgunluk, risk alma).
 *   Bu, zamanla doğrusal artan bir yoğunluk ağırlığıyla modellenir.
 * - Kırmızı kart: eksik kalan takımın gol hızı ~%28 düşer, rakibinki ~%18 artar
 *   (futbol analitiği literatüründeki tipik etki büyüklükleri).
 * - Canlı istatistik: isabetli şut sayısı, o dakikaya kadar beklenenden belirgin
 *   fazlaysa/azsa kalan gol beklentisi ölçülü şekilde ayarlanır.
 */

const MATCH_MINUTES = 94; // ortalama uzatmalar dahil
const LATE_BOOST = 0.4; // maç sonunda gol yoğunluğu başa göre ~%40 daha yüksek
const RED_OWN = 0.72;
const RED_OPP = 1.18;
const SOT_PER_GOAL = 3.2; // ~3,2 isabetli şutta bir gol

/** "67'", "45'+2'", "90'+6'" → dakika; devre arası 45 */
export function parseMinute(clock, statusName = '') {
  if (/HALFTIME/i.test(statusName)) return 45;
  if (!clock) return null;
  const m = String(clock).match(/(\d+)'?\s*(?:\+\s*(\d+))?/);
  if (!m) return null;
  return Math.min(MATCH_MINUTES + 6, Number(m[1]) + (m[2] ? Number(m[2]) : 0));
}

// Gol yoğunluğu w(t) = 1 + LATE_BOOST·t/T ; kümülatif integral
const cumulative = (t) => t + (LATE_BOOST * t * t) / (2 * MATCH_MINUTES);
const TOTAL = cumulative(MATCH_MINUTES);

/** Maçın kalan kısmının toplam gol beklentisindeki payı */
export function remainingShare(minute) {
  const t = Math.max(0, Math.min(MATCH_MINUTES, minute ?? 0));
  // Uzatmaların sonunda bile birkaç saniyelik şans kalsın (0'a bölünme yok)
  return Math.max(0.004, (TOTAL - cumulative(t)) / TOTAL);
}

const factorials = [1];
for (let i = 1; i <= 15; i++) factorials[i] = factorials[i - 1] * i;
const pois = (k, l) => (Math.exp(-l) * l ** k) / factorials[k];

function finalDistribution(homeGoals, awayGoals, remHome, remAway) {
  let pH = 0;
  let pD = 0;
  let pA = 0;
  let expHome = homeGoals;
  let expAway = awayGoals;
  for (let x = 0; x <= 10; x++) {
    const px = pois(x, remHome);
    for (let y = 0; y <= 10; y++) {
      const p = px * pois(y, remAway);
      const h = homeGoals + x;
      const a = awayGoals + y;
      if (h > a) pH += p;
      else if (h === a) pD += p;
      else pA += p;
    }
  }
  expHome += remHome;
  expAway += remAway;
  const total = pH + pD + pA;
  return { home: pH / total, draw: pD / total, away: pA / total, expHome, expAway };
}

/**
 * @param o.lambdaHome / o.lambdaAway  maç öncesi beklenen goller (tüm maç)
 * @param o.minute                     oynanan dakika
 * @param o.homeGoals / o.awayGoals    o anki skor
 * @param o.homeReds / o.awayReds      kırmızı kart sayısı
 * @param o.homeSot / o.awaySot        isabetli şut (biliniyorsa)
 */
export function liveProbabilities(o) {
  const minute = o.minute ?? 0;
  const share = remainingShare(minute);
  const played = 1 - share;
  let remHome = o.lambdaHome * share;
  let remAway = o.lambdaAway * share;

  // Kırmızı kartlar kalan süreyi etkiler
  const hr = o.homeReds || 0;
  const ar = o.awayReds || 0;
  remHome *= RED_OWN ** hr * RED_OPP ** ar;
  remAway *= RED_OWN ** ar * RED_OPP ** hr;

  // Canlı istatistik: isabetli şutlar beklentiden sapıyorsa ölçülü ayar (önsel ağırlığı 3 şut)
  const adjust = (sot, lambda) => {
    if (sot == null || played < 0.15) return 1;
    const expected = lambda * SOT_PER_GOAL * played;
    const ratio = (sot + 3) / (expected + 3);
    return Math.min(1.35, Math.max(0.75, 1 + 0.6 * (ratio - 1)));
  };
  const statHome = adjust(o.homeSot, o.lambdaHome);
  const statAway = adjust(o.awaySot, o.lambdaAway);
  remHome *= statHome;
  remAway *= statAway;

  const dist = finalDistribution(o.homeGoals || 0, o.awayGoals || 0, remHome, remAway);
  const anyGoal = 1 - Math.exp(-(remHome + remAway));
  const pct = { home: Math.round(dist.home * 100), draw: Math.round(dist.draw * 100), away: 0 };
  pct.away = 100 - pct.home - pct.draw;

  return {
    probs: { home: dist.home, draw: dist.draw, away: dist.away },
    pct,
    remaining: { home: remHome, away: remAway },
    expectedFinal: { home: dist.expHome, away: dist.expAway },
    nextGoal: {
      home: remHome + remAway > 0 ? (remHome / (remHome + remAway)) * anyGoal : 0,
      away: remHome + remAway > 0 ? (remAway / (remHome + remAway)) * anyGoal : 0,
      none: 1 - anyGoal,
    },
    statAdjust: { home: statHome, away: statAway },
    minute,
  };
}

/**
 * Maç boyunca kazanma olasılığı (her dakika): yalnızca o dakikaya kadarki goller
 * ve kırmızı kartlar kullanılır. Bitmiş ve canlı maçlarda olasılık akışını gösterir.
 */
export function winProbabilityTimeline({ lambdaHome, lambdaAway, events = [], homeId, upTo }) {
  const minuteOf = (e) => parseMinute(e.minute) ?? 0;
  const relevant = events
    .filter((e) => ['goal', 'penaltyGoal', 'ownGoal', 'red'].includes(e.kind))
    .map((e) => ({ ...e, at: minuteOf(e) }))
    .sort((a, b) => a.at - b.at);
  const end = Math.max(0, Math.min(MATCH_MINUTES, upTo ?? MATCH_MINUTES));
  const points = [];
  for (let m = 0; m <= end; m++) {
    let hg = 0;
    let ag = 0;
    let hr = 0;
    let ar = 0;
    for (const e of relevant) {
      if (e.at > m) break;
      const isHome = String(e.teamId) === String(homeId);
      if (e.kind === 'red') {
        if (isHome) hr++;
        else ar++;
      } else if (isHome) hg++;
      else ag++;
    }
    const p = liveProbabilities({ lambdaHome, lambdaAway, minute: m, homeGoals: hg, awayGoals: ag, homeReds: hr, awayReds: ar });
    points.push({ minute: m, ...p.probs });
  }
  return { points, markers: relevant };
}
