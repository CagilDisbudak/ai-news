import { mulberry32 } from './random';

/**
 * Tarihsel bootstrap Monte Carlo fiyat senaryosu.
 *
 * Son `window` günün gerçek günlük getirileri rastgele yeniden örneklenerek
 * `horizon` adım ileriye binlerce olası fiyat yolu üretilir. Normal dağılım
 * varsayımı yerine gerçek getiriler kullanıldığı için kalın kuyruklar (sert
 * hareketler) da senaryolara yansır. Ortalama getiri (drift) yarıya çekilir:
 * kısa geçmişten tahmin edilen trend aşırı iyimser/kötümser olmasın.
 */
export function monteCarloForecast(values, horizon, { sims = 4000, window = 180, seed = 11, driftShrink = 0.5 } = {}) {
  const series = values.slice(-(window + 1)).filter((v) => v > 0);
  if (series.length < 15 || horizon < 1) return null;

  const returns = [];
  for (let i = 1; i < series.length; i++) returns.push(Math.log(series[i] / series[i - 1]));
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const adjusted = returns.map((r) => r - mean * (1 - driftShrink));

  const last = series[series.length - 1];
  const rand = mulberry32(seed);
  const finals = new Float64Array(sims);
  for (let s = 0; s < sims; s++) {
    let logSum = 0;
    for (let h = 0; h < horizon; h++) logSum += adjusted[Math.floor(rand() * adjusted.length)];
    finals[s] = last * Math.exp(logSum);
  }
  const sorted = Array.from(finals).sort((a, b) => a - b);
  const q = (p) => sorted[Math.min(sims - 1, Math.floor(p * (sims - 1)))];
  const up = sorted.filter((v) => v > last).length / sims;
  const variance = returns.reduce((a, r) => a + (r - mean) ** 2, 0) / (returns.length - 1);

  return {
    last,
    horizon,
    p5: q(0.05),
    p10: q(0.1),
    p25: q(0.25),
    median: q(0.5),
    p75: q(0.75),
    p90: q(0.9),
    p95: q(0.95),
    probUp: up,
    dailyVol: Math.sqrt(variance),
    sampleSize: returns.length,
  };
}

/** Takvim gününü veri adımına çevirir (döviz: iş günü, kripto/altın: her gün) */
export const stepsForDays = (days, kind) => (kind === 'fx' ? Math.max(1, Math.round((days * 252) / 365)) : days);
