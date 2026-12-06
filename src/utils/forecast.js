import { mulberry32 } from './random';

/**
 * Fiyat senaryo modeli: Filtrelenmiş Tarihsel Simülasyon (FHS).
 *
 * 1. Günlük log getirilerin oynaklığı EWMA ile izlenir (RiskMetrics, λ = 0,94):
 *    piyasada sakin dönemi sakin, çalkantılı dönemi çalkantı izler. Gelecekte
 *    oynaklık GARCH(1,1) gibi uzun dönem seviyesine geri döner (sakin dönemde
 *    aralıklar aşırı daralmaz).
 * 2. Getiriler o günkü oynaklığa bölünerek "standart şoklara" çevrilir.
 * 3. Gelecek yollar bu gerçek şoklardan örneklenir ve BUGÜNKÜ oynaklıkla
 *    ölçeklenir; oynaklık yol boyunca güncellenir (kümelenme korunur).
 * 4. Trend (ortalama getiri) istatistiksel anlamlılığına göre küçültülür:
 *    güçlü ve istikrarlı trend (ör. USD/TRY) korunur, gürültü (ör. kripto) sıfıra çekilir.
 *    Trendin kendi tahmin hatası da her yolda örneklenir (uzun ufukta önemli).
 *
 * Normal dağılım varsayılmaz; gerçek şokların kalın kuyrukları korunur.
 */

const LAMBDA = 0.94;
// Gelecek yollar için GARCH(1,1) parametreleri (kalıcılık α+β = 0,975)
const ALPHA = 0.06;
const BETA = 0.915;

function logReturns(values) {
  const out = [];
  for (let i = 1; i < values.length; i++) if (values[i] > 0 && values[i - 1] > 0) out.push(Math.log(values[i] / values[i - 1]));
  return out;
}

/** Modelin hazırlık adımı: standart şoklar, güncel oynaklık, küçültülmüş trend */
export function prepareModel(values, { window = 500 } = {}) {
  const series = values.slice(-(window + 1));
  const r = logReturns(series);
  if (r.length < 20) return null;
  const n = r.length;
  const mean = r.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(r.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) || 1e-9;

  // Trend küçültme: t-istatistiği yüksekse trend korunur
  const t = mean / (sd / Math.sqrt(n));
  const drift = mean * ((t * t) / (t * t + 4));

  // EWMA oynaklık ve standart şoklar
  let variance = r.slice(0, 20).reduce((a, x) => a + (x - mean) ** 2, 0) / 19 || sd * sd;
  const shocks = [];
  for (const x of r) {
    const sigma = Math.sqrt(variance);
    shocks.push((x - drift) / (sigma || sd));
    variance = LAMBDA * variance + (1 - LAMBDA) * (x - drift) ** 2;
  }
  // Şokların ortalamasını sıfırla, varyansını 1'e ölçekle
  const zm = shocks.reduce((a, b) => a + b, 0) / shocks.length;
  const zs = Math.sqrt(shocks.reduce((a, z) => a + (z - zm) ** 2, 0) / (shocks.length - 1)) || 1;
  const z = shocks.map((s) => (s - zm) / zs);

  return {
    last: series[series.length - 1],
    drift,
    driftSe: sd / Math.sqrt(n),
    sigma: Math.sqrt(variance),
    shocks: z,
    sampleSize: n,
    longRunSd: sd,
  };
}

/**
 * Yol simülasyonu. `keepSteps` verilirse her adımın dağılımını döndürür (grafik bandı için).
 */
export function simulatePaths(model, horizon, { sims = 4000, seed = 11, keepSteps = false } = {}) {
  const rand = mulberry32(seed);
  const finals = new Float64Array(sims);
  const steps = keepSteps ? Array.from({ length: horizon }, () => new Float64Array(sims)) : null;
  const { shocks, last } = model;
  const m = shocks.length;
  const omega = (1 - ALPHA - BETA) * model.longRunSd * model.longRunSd;
  for (let s = 0; s < sims; s++) {
    let variance = model.sigma * model.sigma;
    let logPrice = 0;
    // Trend belirsizliği: bu yolun trendi, tahmin hatası kadar oynatılır
    const u = 1 - rand();
    const drift = model.drift + model.driftSe * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
    for (let h = 0; h < horizon; h++) {
      const shock = Math.sqrt(variance) * shocks[Math.floor(rand() * m)];
      logPrice += drift + shock;
      variance = omega + ALPHA * shock * shock + BETA * variance;
      if (steps) steps[h][s] = last * Math.exp(logPrice);
    }
    finals[s] = last * Math.exp(logPrice);
  }
  return { finals, steps };
}

const quantile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))))];

export function monteCarloForecast(values, horizon, { sims = 4000, window = 500, seed = 11 } = {}) {
  if (horizon < 1) return null;
  const model = prepareModel(values, { window });
  if (!model) return null;
  const { finals } = simulatePaths(model, horizon, { sims, seed });
  const sorted = Array.from(finals).sort((a, b) => a - b);
  return {
    last: model.last,
    horizon,
    p5: quantile(sorted, 0.05),
    p10: quantile(sorted, 0.1),
    p25: quantile(sorted, 0.25),
    median: quantile(sorted, 0.5),
    p75: quantile(sorted, 0.75),
    p90: quantile(sorted, 0.9),
    p95: quantile(sorted, 0.95),
    probUp: sorted.filter((v) => v > model.last).length / sims,
    dailyVol: model.sigma,
    longRunVol: model.longRunSd,
    driftDaily: model.drift,
    sampleSize: model.sampleSize,
  };
}

/** Grafik projeksiyonu: her gelecek adım için medyan ve %80 olasılık bandı */
export function forecastBand(values, steps, { sims = 1500, seed = 5 } = {}) {
  const model = prepareModel(values);
  if (!model || steps < 1) return [];
  const { steps: dist } = simulatePaths(model, steps, { sims, seed, keepSteps: true });
  return dist.map((arr) => {
    const sorted = Array.from(arr).sort((a, b) => a - b);
    return { median: quantile(sorted, 0.5), low: quantile(sorted, 0.1), high: quantile(sorted, 0.9) };
  });
}

/**
 * Kalibrasyon testi: geçmişte farklı başlangıç günlerinden tahmin yapıp gerçekleşen
 * fiyatın %80 aralığa düşme oranını ölçer (ideal: ~%80).
 */
export function calibrate(values, horizon, { minHistory = 120, every = 5, sims = 600 } = {}) {
  let inside = 0;
  let total = 0;
  let pinball = 0;
  for (let origin = minHistory; origin + horizon < values.length; origin += every) {
    const model = prepareModel(values.slice(0, origin + 1));
    if (!model) continue;
    const { finals } = simulatePaths(model, horizon, { sims, seed: origin });
    const sorted = Array.from(finals).sort((a, b) => a - b);
    const lo = quantile(sorted, 0.1);
    const hi = quantile(sorted, 0.9);
    const actual = values[origin + horizon];
    if (actual >= lo && actual <= hi) inside++;
    // Aralık için pinball (quantile) kaybı, göreli ölçekte
    const rel = (x) => x / model.last;
    pinball += Math.max(0.1 * (rel(actual) - rel(lo)), 0.9 * (rel(lo) - rel(actual))) + Math.max(0.9 * (rel(actual) - rel(hi)), 0.1 * (rel(hi) - rel(actual)));
    total++;
  }
  return total ? { coverage: inside / total, tests: total, pinball: pinball / total } : null;
}

/** Takvim gününü veri adımına çevirir (döviz: iş günü, kripto/altın: her gün) */
export const stepsForDays = (days, kind) => (kind === 'fx' ? Math.max(1, Math.round((days * 252) / 365)) : days);
