export function linearRegression(values) {
  const n = values.length;
  if (n < 2) return { slope: 0, intercept: values[0] ?? 0 };
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) {
    sx += i;
    sy += values[i];
    sxy += i * values[i];
    sxx += i * i;
  }
  const denom = n * sxx - sx * sx;
  const slope = denom === 0 ? 0 : (n * sxy - sx * sy) / denom;
  return { slope, intercept: (sy - slope * sx) / n };
}

export function stdDev(values) {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (values.length - 1));
}

export function pctReturns(values) {
  const out = [];
  for (let i = 1; i < values.length; i++) if (values[i - 1]) out.push((values[i] - values[i - 1]) / values[i - 1]);
  return out;
}

export function sma(values, period) {
  if (values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

/** Wilder RSI */
export function rsi(values, period = 14) {
  if (values.length <= period) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  gain /= period;
  loss /= period;
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
  }
  if (loss === 0) return 100;
  return 100 - 100 / (1 + gain / loss);
}

/** Maksimum düşüş (zirveden en büyük % kayıp) */
export function maxDrawdown(values) {
  let peak = -Infinity;
  let mdd = 0;
  for (const v of values) {
    peak = Math.max(peak, v);
    if (peak > 0) mdd = Math.min(mdd, (v - peak) / peak);
  }
  return mdd * 100;
}

export const PROJECTION_STEPS = { '1W': 3, '1M': 5, '3M': 7, YTD: 7, '1Y': 0 };

/**
 * Trend devam projeksiyonu: son 14 noktanın doğrusal regresyon eğimi,
 * ±%95 güven bandı volatiliteyle (σ√t) genişler. Sentetik gürültü eklenmez.
 */
export function createProjection(history, range) {
  const steps = PROJECTION_STEPS[range] ?? 0;
  if (!steps || history.length < 5) return [];
  const values = history.map((p) => p.value);
  const { slope } = linearRegression(values.slice(-Math.min(14, values.length)));
  const sigma = stdDev(pctReturns(values.slice(-Math.min(30, values.length))));
  const last = history[history.length - 1];
  const dayMs = 86400000;

  return Array.from({ length: steps }, (_, idx) => {
    const i = idx + 1;
    const projected = Math.max(0.0001, last.value + slope * i);
    const band = last.value * sigma * Math.sqrt(i) * 1.96;
    return {
      t: last.t + i * dayMs,
      forecast: projected,
      band: [Math.max(0.0001, projected - band), projected + band],
    };
  });
}

export function computeStats(values) {
  if (values.length < 3) return null;
  const current = values[values.length - 1];
  const first = values[0];
  const last7 = values.slice(-7);
  return {
    current,
    change: ((current - first) / first) * 100,
    change7: last7.length >= 2 ? ((current - last7[0]) / last7[0]) * 100 : null,
    volatility: stdDev(pctReturns(values.slice(-30))) * 100,
    high: Math.max(...values),
    low: Math.min(...values),
    rsi: rsi(values),
    sma7: sma(values, 7),
    sma20: sma(values, 20),
    drawdown: maxDrawdown(values),
  };
}

const RANGE_LABEL = { '1W': 'son 1 hafta', '1M': 'son 1 ay', '3M': 'son 3 ay', YTD: 'yıl başından beri', '1Y': 'son 1 yıl' };

/** Göstergelerden tutarlı bir Türkçe teknik yorum üretir. */
export function describeTechnicals(stats, assetLabel, range) {
  if (!stats) return 'Bu varlık için yeterli geçmiş veri yok. Farklı bir aralık seçmeyi deneyin.';
  const { change, change7, volatility, rsi: r, sma7, sma20, current } = stats;
  const dir = change > 0.5 ? 'yükseliş' : change < -0.5 ? 'düşüş' : 'yatay seyir';
  const vol = volatility < 0.5 ? 'sakin' : volatility < 1.5 ? 'normal' : volatility < 3 ? 'dalgalı' : 'çok dalgalı';
  const parts = [
    `${assetLabel}, ${RANGE_LABEL[range] || range} içinde ${change > 0 ? '+' : ''}${change.toFixed(2)}% değişimle ${dir} gösterdi.`,
  ];
  if (change7 != null) parts.push(`Son 7 günde ${change7 > 0 ? '+' : ''}${change7.toFixed(2)}%.`);
  parts.push(`Günlük volatilite ~%${volatility.toFixed(2)} (${vol}).`);

  if (r != null) {
    const rsiText = r >= 70 ? 'aşırı alım bölgesinde; kısa vadede düzeltme riski artar' : r <= 30 ? 'aşırı satım bölgesinde; tepki alımları görülebilir' : r >= 55 ? 'alıcıların hafif üstün olduğuna işaret ediyor' : r <= 45 ? 'satıcıların hafif üstün olduğuna işaret ediyor' : 'nötr';
    parts.push(`RSI(14) ${r.toFixed(0)}: ${rsiText}.`);
  }
  if (sma7 != null && sma20 != null) {
    if (sma7 > sma20 && current > sma20) parts.push('Kısa vadeli ortalama uzun vadelinin üzerinde: pozitif momentum.');
    else if (sma7 < sma20 && current < sma20) parts.push('Kısa vadeli ortalama uzun vadelinin altında: negatif momentum.');
    else parts.push('Hareketli ortalamalar kararsız bir görünüm sergiliyor.');
  }
  if (range === '1Y') parts.push('1 yıllık aralıkta projeksiyon gösterilmez; bu ufukta doğrusal tahmin güvenilir değildir.');
  return parts.join(' ');
}
