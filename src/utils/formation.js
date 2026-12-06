/**
 * İlk 11'i diziliş şemasına (ör. 4-2-3-1) göre sahaya yerleştirir.
 *
 * ESPN her oyuncu için mevki kısaltması verir (G, CD-L, LB, DM, AM-R, CF-L, ...).
 * Oyuncular önce mevkinin derinliğine göre sıralanır, sonra dizilişteki hat
 * sayılarına bölünür; hat içinde soldan sağa dizilir. Böylece ESPN'in "LM"
 * dediği ama 4-2-3-1'de ön libero oynayan oyuncu da doğru hatta düşer.
 */

const DEPTH_RULES = [
  [/^(G|GK)$/, 0],
  [/^SW$/, 0.8],
  [/^(CD|CB|D)(-[LR])?$/, 1],
  [/^[LR]B$/, 1],
  [/^[LR]WB$/, 1.5],
  [/^(DM|CDM)(-[LR])?$/, 2],
  [/^(CM|M)(-[LR])?$/, 3],
  [/^[LR]M$/, 3],
  [/^(AM|CAM)(-[LR])?$/, 4],
  [/^[LR]W$/, 4.5],
  [/^(F|CF|ST|S)(-[LR])?$/, 5],
  [/^[LR]F$/, 5],
];

/** Mevkinin kendi kalesinden uzaklığı: 0 kaleci … 5 forvet */
export function positionDepth(abbr) {
  const a = String(abbr || '').toUpperCase();
  const rule = DEPTH_RULES.find(([re]) => re.test(a));
  return rule ? rule[1] : 3;
}

/** Hücum yönüne göre yanal konum: −2 sol kanat … 0 merkez … +2 sağ kanat */
export function positionLateral(abbr) {
  const a = String(abbr || '').toUpperCase();
  if (/^L(B|WB|M|W|F)$/.test(a)) return -2;
  if (/^R(B|WB|M|W|F)$/.test(a)) return 2;
  if (/-L$/.test(a)) return -1;
  if (/-R$/.test(a)) return 1;
  return 0;
}

export function parseFormation(formation) {
  return String(formation || '')
    .split('-')
    .map((n) => Number(n))
    .filter((n) => Number.isInteger(n) && n > 0);
}

const place = (p) => Number(p.formationPlace) || 99;

/**
 * @param {Array<{position?:string, formationPlace?:number}>} starters
 * @param {string} formation
 * @returns {Array<{player:object, line:number, depth:number, lateral:number}>}
 *   depth: 0 (kendi kalesi) → 1 (orta saha çizgisi); lateral: 0 (sol kanat) → 1 (sağ kanat)
 */
export function formationLayout(starters = [], formation = '') {
  if (!starters.length) return [];
  const keeper = starters.find((p) => positionDepth(p.position) === 0) || starters.find((p) => place(p) === 1) || null;
  const outfield = starters.filter((p) => p !== keeper);
  // Aynı derinlikte kanat oyuncuları sona: üçlü savunmada LB/RB orta saha hattına kayar
  const sorted = [...outfield].sort(
    (a, b) =>
      positionDepth(a.position) - positionDepth(b.position) ||
      Math.abs(positionLateral(a.position)) - Math.abs(positionLateral(b.position)) ||
      place(a) - place(b),
  );

  let counts = parseFormation(formation);
  if (counts.reduce((s, n) => s + n, 0) !== sorted.length) {
    // Diziliş yok ya da kadroyla uyuşmuyor: mevki derinliğine göre grupla
    const groups = new Map();
    for (const p of sorted) {
      const d = Math.round(positionDepth(p.position));
      groups.set(d, (groups.get(d) || 0) + 1);
    }
    counts = [...groups.values()];
  }

  const lines = [];
  let i = 0;
  for (const n of counts) {
    lines.push(sorted.slice(i, i + n));
    i += n;
  }
  const outfieldLines = lines.filter((l) => l.length);
  const out = [];
  if (keeper) out.push({ player: keeper, line: 0, depth: 0.05, lateral: 0.5 });
  outfieldLines.forEach((line, li) => {
    const depth = outfieldLines.length === 1 ? 0.55 : 0.27 + (li / (outfieldLines.length - 1)) * 0.65;
    const ordered = [...line].sort((a, b) => positionLateral(a.position) - positionLateral(b.position) || place(a) - place(b));
    ordered.forEach((player, k) => {
      out.push({ player, line: li + 1, depth, lateral: 0.1 + (0.8 * (k + 0.5)) / ordered.length });
    });
  });
  return out;
}

const PARTICLES = new Set(['van', 'von', 'de', 'der', 'den', 'da', 'di', 'do', 'dos', 'das', 'del', 'la', 'le', 'el', 'al', 'ten', 'ter', 'mac', 'st.']);
const SUFFIXES = new Set(['júnior', 'junior', 'jr', 'jr.', 'filho', 'neto', 'sobrinho']);

/** Formanın altına sığacak kısa ad: "Virgil van Dijk" → "van Dijk", "Moisés Caicedo" → "Caicedo" */
export function shortName(name = '') {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name;
  let i = parts.length - 1;
  if (SUFFIXES.has(parts[i].toLowerCase()) && i > 0) i--;
  while (i > 0 && PARTICLES.has(parts[i - 1].toLowerCase())) i--;
  return parts.slice(i).join(' ');
}
