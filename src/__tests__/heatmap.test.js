// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { mapPlays, normalizeColor } from '../services/sportsService';
import { countNear, densityGrid, describeZones, fromPitch, heatColor, toPitch, trPercent, zoneSummary } from '../utils/heatmap';

afterEach(() => vi.unstubAllGlobals());
// Chelsea 3-0 Liverpool (Premier Lig): ESPN plays yanıtından küçültülmüş örnek; tüm şutlar dahil
const sample = JSON.parse(readFileSync(new URL('./fixtures/espn-plays-eng.json', import.meta.url)));
const CHELSEA = '363';
const LIVERPOOL = '364';

describe('mapPlays', () => {
  const plays = mapPlays(sample.items);

  it('yalnızca koordinatlı olayları alır, takım ve oyuncu kimliğini çözer', () => {
    expect(plays.length).toBeGreaterThan(300);
    expect(plays.every((p) => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100)).toBe(true);
    expect(new Set(plays.map((p) => p.teamId))).toEqual(new Set([CHELSEA, LIVERPOOL]));
    expect(plays.filter((p) => p.playerId).length / plays.length).toBeGreaterThan(0.95);
    // Konumsuz olaylar (oyuncu değişikliği, kart, devre arası) alınmaz
    expect(plays.some((p) => p.slug === 'substitution' || p.slug === 'halftime')).toBe(false);
  });

  it('şutları, golleri ve xG toplamını doğru sınıflar (kale vuruşu şut sayılmaz)', () => {
    const shots = plays.filter((p) => p.kind === 'shot');
    expect(shots.every((s) => s.slug !== 'goal-kick')).toBe(true);
    expect(plays.find((p) => p.slug === 'goal-kick')?.kind).toBe('pass');
    expect(shots.filter((s) => s.goal)).toHaveLength(3);
    expect(shots.filter((s) => s.goal).every((s) => s.teamId === CHELSEA)).toBe(true);
    const xg = (team) => shots.filter((s) => s.teamId === team).reduce((a, s) => a + s.xg, 0);
    // ESPN maç istatistiğindeki xG: Chelsea 2,91 – Liverpool 0,65
    expect(xg(CHELSEA)).toBeCloseTo(2.91, 1);
    expect(xg(LIVERPOOL)).toBeCloseTo(0.65, 1);
    const header = shots.find((s) => s.slug === 'goal---header');
    expect(header.body).toBe('Kafa');
    expect(shots.some((s) => s.situation === 'Korner')).toBe(true);
    expect(shots.find((s) => s.goal).playerName).not.toMatch(/Goal|\./);
  });

  it('koordinatlar takım bazında normalize: uzaklaştırma ve kurtarış kendi kalesine yakın, şutlar rakip kaleye yakın', () => {
    const mean = (arr) => arr.reduce((a, p) => a + p.x, 0) / arr.length;
    expect(mean(plays.filter((p) => p.slug === 'save'))).toBeLessThan(15);
    expect(mean(plays.filter((p) => p.slug === 'clear'))).toBeLessThan(25);
    expect(mean(plays.filter((p) => p.kind === 'shot'))).toBeGreaterThan(75);
    // Taç dışı olayı çizginin dışında (y < 0) gelebilir: sahaya kırpılır ve dokunuş sayılmaz
    const out = plays.filter((p) => p.slug === 'out');
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((p) => p.kind === 'other')).toBe(true);
  });

  it('paslar bitiş noktası taşır, maç saati devreler boyunca sıralıdır', () => {
    const passes = plays.filter((p) => p.kind === 'pass');
    expect(passes.length).toBeGreaterThan(100);
    expect(passes.every((p) => p.x2 != null && p.y2 != null)).toBe(true);
    const lastFirstHalf = Math.max(...plays.filter((p) => p.period === 1).map((p) => p.t));
    const firstSecondHalf = Math.min(...plays.filter((p) => p.period === 2).map((p) => p.t));
    // 1. yarı uzatmaları (45+5) 2. yarının ilk dakikalarıyla çakışmaz
    expect(lastFirstHalf).toBeGreaterThan(2700);
    expect(firstSecondHalf).toBeGreaterThanOrEqual(lastFirstHalf);
  });
});

describe('fetchMatchPlays', () => {
  it('tüm sayfaları çeker ve birleştirir', async () => {
    const half = Math.ceil(sample.items.length / 2);
    const fetchMock = vi.fn(async (url) => {
      const page = Number(new URL(url).searchParams.get('page'));
      const items = page === 1 ? sample.items.slice(0, half) : sample.items.slice(half);
      return new Response(JSON.stringify({ count: sample.items.length, pageCount: 2, items }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fetchMatchPlays } = await import('../services/sportsService');
    const res = await fetchMatchPlays('eng.1', '401879213');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([u]) => new URL(u).searchParams.get('page')).sort()).toEqual(['1', '2']);
    expect(res.positional).toBe(true);
    expect(res.plays).toHaveLength(mapPlays(sample.items).length);
  });

  it('koordinat yayınlanmayan liglerde (Süper Lig) positional=false döner', async () => {
    const items = sample.items.filter((i) => i.fieldPositionX == null).slice(0, 16);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ count: 16, pageCount: 1, items }), { status: 200 })),
    );
    const { fetchMatchPlays } = await import('../services/sportsService');
    const res = await fetchMatchPlays('tur.1', '401888229');
    expect(res.positional).toBe(false);
    expect(res.plays).toHaveLength(0);
  });
});

describe('ısı haritası yardımcıları', () => {
  it('saha yönü: takım soldan sağa hücum eder, sol kanat üstte', () => {
    expect(toPitch(100, 100)).toEqual([105, 0]); // rakip kale, sol taç çizgisi → sağ üst
    expect(toPitch(0, 0)).toEqual([0, 68]); // kendi kalesi, sağ taç çizgisi → sol alt
    const [x, y] = fromPitch(...toPitch(37, 81));
    expect(x).toBeCloseTo(37);
    expect(y).toBeCloseTo(81);
  });

  it('yoğunluk ızgarası kütleyi korur ve tepe noktası olayların olduğu yerde olur', () => {
    const points = [...Array(30).fill({ x: 80, y: 80 }), ...Array(10).fill({ x: 20, y: 30 })];
    const d = densityGrid(points, { sigma: 4 });
    const total = d.grid.reduce((a, v) => a + v, 0);
    expect(total).toBeCloseTo(40, 3); // kenar yansıtması kütle kaybettirmez
    const peak = d.grid.indexOf(d.max);
    const [px, py] = toPitch(80, 80);
    expect(Math.abs((peak % d.cols) - px)).toBeLessThanOrEqual(1);
    expect(Math.abs(Math.floor(peak / d.cols) - py)).toBeLessThanOrEqual(1);
    // Kenardaki dokunuş da sönmez
    const edge = densityGrid([{ x: 50, y: 0 }]);
    expect(edge.grid.reduce((a, v) => a + v, 0)).toBeCloseTo(1, 4);
  });

  it('renk ölçeği: düşük yoğunluk saydam, yoğunluk arttıkça opaklık artar', () => {
    expect(heatColor(0.02)[3]).toBe(0);
    const alphas = [0.1, 0.3, 0.5, 0.8, 1].map((t) => heatColor(t)[3]);
    expect([...alphas].sort((a, b) => a - b)).toEqual(alphas);
    expect(heatColor(1)[3]).toBeLessThanOrEqual(0.9);
    // Karanlık temada en yoğun bölge en açık renk
    const lum = ([r, g, b]) => r + g + b;
    expect(lum(heatColor(1, true))).toBeGreaterThan(lum(heatColor(0.3, true)));
    expect(lum(heatColor(1, false))).toBeLessThan(lum(heatColor(0.3, false)));
  });

  it('bölge özeti ve Türkçe yorum', () => {
    const pts = [...Array(6).fill({ x: 80, y: 85 }), ...Array(3).fill({ x: 50, y: 50 }), { x: 10, y: 10 }];
    const z = zoneSummary(pts);
    expect(z.thirds.att).toBeCloseTo(0.6);
    expect(z.channels.left).toBeCloseTo(0.6);
    expect(describeZones(z)).toBe("Dokunuşların %60'ı hücum bölgesinde; ağırlık sol kanatta (%60).");
    expect(zoneSummary([])).toBeNull();
    expect(countNear(pts, ...toPitch(80, 85), 2)).toBe(6);
  });

  it('Türkçe yüzde iyelik eki', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 16, 20, 30, 40, 45, 50, 60, 70, 80, 90, 100, 0].map(trPercent)).toEqual([
      "%1'i",
      "%2'si",
      "%3'ü",
      "%4'ü",
      "%5'i",
      "%6'sı",
      "%7'si",
      "%8'i",
      "%9'u",
      "%10'u",
      "%16'sı",
      "%20'si",
      "%30'u",
      "%40'ı",
      "%45'i",
      "%50'si",
      "%60'ı",
      "%70'i",
      "%80'i",
      "%90'ı",
      "%100'ü",
      "%0'ı",
    ]);
  });
});

describe('normalizeColor', () => {
  it('ESPN puan durumu bölge rengindeki bozuk "##" önekini düzeltir', () => {
    expect(normalizeColor('##B5E7CE')).toBe('#B5E7CE');
    expect(normalizeColor('#81D6AC')).toBe('#81D6AC');
    expect(normalizeColor('FF7F84')).toBe('#FF7F84');
    expect(normalizeColor('kırmızı')).toBeNull();
    expect(normalizeColor(undefined)).toBeNull();
  });
});
