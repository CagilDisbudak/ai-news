/**
 * Takım renkleri için küçük yardımcılar: forma rengi üstünde okunur yazı rengi,
 * iki takımın formalarının birbirinden ayırt edilmesi, koyu/açık zeminde görünürlük.
 */

export function hexToRgb(hex) {
  const h = String(hex || '').replace(/^#+/, '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}

const channel = (c) => {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/** WCAG göreli parlaklık (0 siyah – 1 beyaz) */
export function luminance(rgb) {
  const [r, g, b] = rgb.map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG kontrast oranı (1 – 21) */
export function contrast(a, b) {
  const ra = Array.isArray(a) ? a : hexToRgb(a);
  const rb = Array.isArray(b) ? b : hexToRgb(b);
  if (!ra || !rb) return 1;
  const la = luminance(ra);
  const lb = luminance(rb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Forma rengi üstünde en okunur yazı rengi */
export const textOn = (hex) => (contrast(hex, '#ffffff') >= contrast(hex, '#111111') ? '#ffffff' : '#111111');

/** Algısal renk farkı ("redmean" yaklaşımı, 0 – ~765) */
export function colorDistance(a, b) {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  if (!ra || !rb) return Infinity;
  const rm = (ra[0] + rb[0]) / 2;
  const [dr, dg, db] = [ra[0] - rb[0], ra[1] - rb[1], ra[2] - rb[2]];
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

const NEUTRAL_LIGHT = '#f4f4f5';
const NEUTRAL_DARK = '#18181b';
const MIN_KIT_DISTANCE = 150;

/**
 * İki takımın sahada ayırt edilebilir forma renkleri. Önce maçta giyilen forma,
 * sonra kulüp rengi, sonra alternatif renk denenir; deplasman takımının rengi ev
 * sahibine çok yakınsa nötr (beyaz/siyah) bir renge düşülür.
 * @param {{kit?:string, kitAlt?:string, color?:string, altColor?:string}} home
 * @param {{kit?:string, kitAlt?:string, color?:string, altColor?:string}} away
 */
export function kitColors(home = {}, away = {}) {
  const valid = (c) => (hexToRgb(c) ? `#${String(c).replace(/^#+/, '')}` : null);
  const homeColor = valid(home.kit) || valid(home.color) || NEUTRAL_DARK;
  const candidates = [away.kit, away.color, away.kitAlt, away.altColor].map(valid).filter(Boolean);
  const awayColor =
    candidates.find((c) => colorDistance(c, homeColor) >= MIN_KIT_DISTANCE) ||
    (luminance(hexToRgb(homeColor)) > 0.4 ? NEUTRAL_DARK : NEUTRAL_LIGHT);
  return { home: homeColor, away: awayColor };
}

/** Verilen zeminde seçilebilen ilk renk (yoksa yedek) — ör. siyah forma koyu temada */
export function visibleOn(colors, surface, fallback, min = 1.35) {
  return colors.find((c) => hexToRgb(c) && contrast(c, surface) >= min) || fallback;
}
