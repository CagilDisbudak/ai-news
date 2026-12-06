/**
 * Saha ısı haritası yardımcıları.
 *
 * Koordinatlar Opta tarzı 0-100 ölçektedir ve her takım için normalize edilmiştir:
 * x kendi kalesinden (0) rakip kaleye (100), y sağ taç çizgisinden (0) sol taç
 * çizgisine (100). Çizimde takım hep SOLDAN SAĞA hücum eder, sol kanat üstte kalır.
 */

export const PITCH_LENGTH = 105;
export const PITCH_WIDTH = 68;

/** Saha çizimlerinde ortak renkler (açık / koyu tema) */
export const PITCH_COLORS = {
  light: {
    pitch: '#f5f5f3',
    line: '#c4c4bf',
    ink: '#191919',
    muted: '#666666',
    surface: '#ffffff',
    sub: '#8c8c8c',
    accent: '#dc2626',
    onTarget: '#4b5563',
    grid: '#e5e5e5',
  },
  dark: {
    pitch: '#191919',
    line: '#424242',
    ink: '#efefef',
    muted: '#9c9c9c',
    surface: '#1e1e1e',
    sub: '#8a8a8a',
    accent: '#f87171',
    onTarget: '#d1d5db',
    grid: '#333333',
  },
};

/** 0-100 olay koordinatı → saha metresi (SVG: x sağa, y aşağı) */
export const toPitch = (x, y) => [(x / 100) * PITCH_LENGTH, ((100 - y) / 100) * PITCH_WIDTH];

/** Saha metresi → 0-100 olay koordinatı (fare konumundan geri dönüş için) */
export const fromPitch = (px, py) => [(px / PITCH_LENGTH) * 100, 100 - (py / PITCH_WIDTH) * 100];

const mirror = (i, n) => (i < 0 ? -i - 1 : i >= n ? 2 * n - i - 1 : i);

/**
 * Çekirdek yoğunluk tahmini (Gauss, sigma metre cinsinden). Noktalar 1 m'lik
 * ızgaraya sayılır, ardından ayrılabilir Gauss bulanıklığı uygulanır. Kenarlarda
 * yansıtma kullanılır: taç çizgisindeki dokunuşlar yarı yarıya sönmez.
 */
export function densityGrid(points, { cols = PITCH_LENGTH, rows = PITCH_WIDTH, sigma = 4 } = {}) {
  const counts = new Float32Array(cols * rows);
  for (const p of points) {
    const [px, py] = toPitch(p.x, p.y);
    const c = Math.min(cols - 1, Math.max(0, Math.floor((px / PITCH_LENGTH) * cols)));
    const r = Math.min(rows - 1, Math.max(0, Math.floor((py / PITCH_WIDTH) * rows)));
    counts[r * cols + c] += p.weight ?? 1;
  }
  const s = sigma / (PITCH_LENGTH / cols);
  const radius = Math.max(1, Math.ceil(s * 3));
  const kernel = [];
  let ksum = 0;
  for (let k = -radius; k <= radius; k++) {
    const w = Math.exp(-(k * k) / (2 * s * s));
    kernel.push(w);
    ksum += w;
  }
  for (let k = 0; k < kernel.length; k++) kernel[k] /= ksum;

  const tmp = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let v = 0;
      for (let k = -radius; k <= radius; k++) v += counts[r * cols + mirror(c + k, cols)] * kernel[k + radius];
      tmp[r * cols + c] = v;
    }
  }
  const grid = new Float32Array(cols * rows);
  let max = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let v = 0;
      for (let k = -radius; k <= radius; k++) v += tmp[mirror(r + k, rows) * cols + c] * kernel[k + radius];
      grid[r * cols + c] = v;
      // Izgaradaki (float32) değerle karşılaştır: normalizasyon tam 1'e ulaşsın
      if (grid[r * cols + c] > max) max = grid[r * cols + c];
    }
  }
  return { grid, cols, rows, max };
}

/*
 * Tek tonlu sıralı ölçek (sitenin vurgu kırmızısı). Az → saydam, çok → koyu ve
 * opak. Karanlık temada yön ters: yüzey koyu olduğu için en yoğun bölge en açık.
 */
const LIGHT_STOPS = [
  [254, 202, 202],
  [248, 113, 113],
  [220, 38, 38],
  [127, 29, 29],
];
const DARK_STOPS = [
  [153, 27, 27],
  [220, 38, 38],
  [248, 113, 113],
  [254, 226, 226],
];

/** t ∈ [0,1] yoğunluk → [r, g, b, a(0-1)] */
export function heatColor(t, dark = false) {
  const v = Math.max(0, Math.min(1, t));
  const stops = dark ? DARK_STOPS : LIGHT_STOPS;
  const pos = v * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(pos));
  const f = pos - i;
  const rgb = stops[i].map((c, k) => Math.round(c + (stops[i + 1][k] - c) * f));
  // Çok düşük yoğunluk tamamen saydam: sahada "sis" oluşmasın
  const alpha = v < 0.05 ? 0 : 0.9 * Math.min(1, (v - 0.05) / 0.55) ** 0.8;
  return [...rgb, alpha];
}

/** Yoğunluk ızgarasını RGBA piksel dizisine çevirir (canvas ImageData için) */
export function densityPixels({ grid, cols, rows, max }, dark = false) {
  const px = new Uint8ClampedArray(cols * rows * 4);
  if (!max) return px;
  for (let i = 0; i < grid.length; i++) {
    const [r, g, b, a] = heatColor(grid[i] / max, dark);
    px[i * 4] = r;
    px[i * 4 + 1] = g;
    px[i * 4 + 2] = b;
    px[i * 4 + 3] = Math.round(a * 255);
  }
  return px;
}

/** Bölgesel dağılım: savunma/orta/hücum üçte birleri ve sol/orta/sağ koridorlar */
export function zoneSummary(points) {
  const n = points.length;
  if (!n) return null;
  const thirds = { def: 0, mid: 0, att: 0 };
  const channels = { left: 0, center: 0, right: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    thirds[p.x < 100 / 3 ? 'def' : p.x < 200 / 3 ? 'mid' : 'att']++;
    channels[p.y > 200 / 3 ? 'left' : p.y < 100 / 3 ? 'right' : 'center']++;
    sx += p.x;
    sy += p.y;
  }
  const share = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v / n]));
  return { n, thirds: share(thirds), channels: share(channels), avgX: sx / n, avgY: sy / n };
}

const THIRD_TR = { def: 'savunma bölgesinde', mid: 'orta sahada', att: 'hücum bölgesinde' };
const CHANNEL_TR = { left: 'sol kanatta', center: 'merkezde', right: 'sağ kanatta' };
const pctText = (v) => `%${Math.round(v * 100)}`;

/** Türkçe iyelik ekli yüzde: 45 → "%45'i", 50 → "%50'si", 16 → "%16'sı" */
export const trPercent = (n) => `%${n}'${suffix(n)}`;
const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];

/** Bölgesel dağılımdan kısa Türkçe yorum */
export function describeZones(summary, noun = 'Dokunuşların') {
  if (!summary || summary.n < 5) return '';
  const [third, tShare] = top(summary.thirds);
  const [channel, cShare] = top(summary.channels);
  const parts = [`${noun} ${trPercent(Math.round(tShare * 100))} ${THIRD_TR[third]}`];
  // Koridorlar dengeliyse kanat vurgusu yapma
  parts.push(cShare >= 0.42 ? `ağırlık ${CHANNEL_TR[channel]} (${pctText(cShare)})` : 'koridorlar arasında dengeli dağılım');
  return `${parts.join('; ')}.`;
}

// Türkçe yüzde eki: %40'ı, %45'i, %50'si, %16'sı, %33'ü ...
function suffix(n) {
  if (n === 0) return 'ı';
  const last = n % 10;
  const tens = Math.floor(n / 10) % 10;
  if (n === 100) return 'ü';
  if (last === 0) return ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'][tens];
  return ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'][last];
}

/** Bir noktanın etrafında (metre yarıçapı) kaç olay var: fareyle bölge okuma */
export function countNear(points, px, py, radius = 7) {
  let n = 0;
  const r2 = radius * radius;
  for (const p of points) {
    const [x, y] = toPitch(p.x, p.y);
    if ((x - px) ** 2 + (y - py) ** 2 <= r2) n++;
  }
  return n;
}
