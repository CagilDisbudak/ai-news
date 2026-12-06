/**
 * Maç momentumu ve xG akışı (konumlu ESPN olaylarından).
 *
 * Momentum: her takımın rakip yarı sahadaki dokunuşları kaleye yaklaştıkça artan
 * bir ağırlıkla, şutlar ise gol beklentisiyle (xG) puanlanır. Puanlar kısa zaman
 * dilimlerinde toplanıp hafifçe yumuşatılır; çubuk = ev sahibi − deplasman.
 */

/** 1. yarının (uzatmalar dahil) bittiği sıralı saniye */
export function firstHalfEnd(plays = []) {
  let end = 0;
  for (const p of plays) if (p.period === 1 && p.t > end) end = p.t;
  return Math.max(2700, end);
}

/** Sıralı saniyeyi maç dakikasına çevirir: 2950 → "45+5'", 3400 → "52'" */
export function minuteLabel(t, half1End = 2700) {
  if (t <= half1End) {
    const m = Math.floor(t / 60) + 1;
    return m > 45 ? `45+${m - 45}'` : `${m}'`;
  }
  const m = 45 + Math.floor((t - half1End) / 60) + 1;
  return m > 90 ? `90+${m - 90}'` : `${m}'`;
}

/** Bir olayın hücum tehdidi puanı */
export function threat(p) {
  if (p.kind === 'other') return 0;
  if (p.kind === 'shot') return 1 + 5 * (p.xg ?? 0.05);
  if (p.x <= 50) return 0;
  const w = ((p.x - 50) / 50) ** 2;
  // Ceza sahası içi (x > 83, y 21–79) ek ağırlık
  return p.x > 83 && p.y > 21 && p.y < 79 ? w * 1.5 : w;
}

const KERNEL = [0.25, 0.6, 1, 0.6, 0.25];

/**
 * @param {Array} plays mapPlays çıktısı
 * @param {string} homeId
 * @param {{bin?: number, tMax?: number}} opts bin: saniye
 * @returns {{bins: Array<{t0:number,t1:number,home:number,away:number,value:number,shots:{home:number,away:number}}>, max:number}}
 */
export function momentumSeries(plays = [], homeId, { bin = 120, tMax } = {}) {
  const end = Math.max(bin, tMax ?? plays.reduce((m, p) => Math.max(m, p.t), 0));
  const n = Math.ceil(end / bin);
  const raw = { home: new Float64Array(n), away: new Float64Array(n) };
  const shots = Array.from({ length: n }, () => ({ home: 0, away: 0 }));
  for (const p of plays) {
    const i = Math.min(n - 1, Math.floor(p.t / bin));
    const side = String(p.teamId) === String(homeId) ? 'home' : 'away';
    raw[side][i] += threat(p);
    if (p.kind === 'shot') shots[i][side]++;
  }
  const smooth = (arr) =>
    Array.from(arr, (_, i) => {
      let v = 0;
      let w = 0;
      KERNEL.forEach((k, j) => {
        const idx = i + j - 2;
        if (idx >= 0 && idx < n) {
          v += arr[idx] * k;
          w += k;
        }
      });
      return w ? v / w : 0;
    });
  const home = smooth(raw.home);
  const away = smooth(raw.away);
  const bins = home.map((h, i) => ({ t0: i * bin, t1: Math.min(end, (i + 1) * bin), home: h, away: away[i], value: h - away[i], shots: shots[i] }));
  const max = bins.reduce((m, b) => Math.max(m, Math.abs(b.value)), 0);
  return { bins, max };
}

/**
 * Takım başına birikimli xG basamakları.
 * @returns {{home: Array<{t:number,xg:number,shot?:object}>, away: Array, totals:{home:number,away:number}}}
 */
export function xgRace(plays = [], homeId, tMax) {
  const end = tMax ?? plays.reduce((m, p) => Math.max(m, p.t), 0);
  const series = { home: [{ t: 0, xg: 0 }], away: [{ t: 0, xg: 0 }] };
  const totals = { home: 0, away: 0 };
  for (const s of plays.filter((p) => p.kind === 'shot').sort((a, b) => a.t - b.t)) {
    const side = String(s.teamId) === String(homeId) ? 'home' : 'away';
    totals[side] += s.xg || 0;
    series[side].push({ t: s.t, xg: totals[side], shot: s });
  }
  for (const side of ['home', 'away']) series[side].push({ t: end, xg: totals[side] });
  return { ...series, totals };
}

/** Momentumun en yüksek olduğu kesintisiz dönem (kısa yorum için) */
export function dominantSpell(bins, side, threshold = 0.35, max = 1) {
  const sign = side === 'home' ? 1 : -1;
  let best = null;
  let cur = null;
  for (const b of bins) {
    if ((sign * b.value) / (max || 1) >= threshold) {
      cur = cur ? { ...cur, t1: b.t1, sum: cur.sum + sign * b.value } : { t0: b.t0, t1: b.t1, sum: sign * b.value };
      if (!best || cur.sum > best.sum) best = cur;
    } else cur = null;
  }
  return best;
}

/** "67'" / "45'+2'" → maçtaki sıralı saniye (plays.t ile aynı eksen) */
export function eventSeconds(minute, half1End = 2700) {
  const m = String(minute || '').match(/(\d+)'?\s*(?:\+\s*(\d+))?/);
  if (!m) return null;
  const base = Number(m[1]);
  const extra = Number(m[2] || 0);
  return base <= 45 ? (base - 1 + extra) * 60 + 30 : half1End + (base - 46 + extra) * 60 + 30;
}
