import { describe, expect, it } from 'vitest';
import { goldenBootOdds, poissonQuantile, projectKeeper, projectPlayer, projectTeam, simulateSeason } from '../utils/seasonSimulator';
import { monteCarloForecast, stepsForDays } from '../utils/forecast';

// 4 takımlı mini lig: çift devre = takım başına 6 maç
const rows = [
  { teamId: 'A', rank: 1, played: 2, points: 6, gd: 5, gf: 6, ga: 1, zone: 'Champions League' },
  { teamId: 'B', rank: 2, played: 2, points: 3, gd: 0, gf: 3, ga: 3, zone: 'Europa League' },
  { teamId: 'C', rank: 3, played: 2, points: 3, gd: -1, gf: 2, ga: 3, zone: null },
  { teamId: 'D', rank: 4, played: 2, points: 0, gd: -4, gf: 1, ga: 5, zone: 'Relegation' },
];
const fx = (h, a) => ({ home: { id: h }, away: { id: a } });
const fixtures = [fx('A', 'B'), fx('C', 'D'), fx('B', 'C'), fx('D', 'A'), fx('A', 'C'), fx('B', 'D'), fx('C', 'A'), fx('D', 'B')];

describe('simulateSeason', () => {
  const result = simulateSeason({ rows, fixtures, totalGames: 6, sims: 3000 });

  it('olasılıklar tutarlı: her sıranın toplamı 1, şampiyonluk toplamı 1', () => {
    const titleSum = result.teams.reduce((a, t) => a + t.title, 0);
    expect(titleSum).toBeCloseTo(1, 6);
    for (const t of result.teams) expect(t.rankProbs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  });

  it('güçlü lider favori, zayıf son sıradaki düşme adayı', () => {
    const a = result.teams.find((t) => t.teamId === 'A');
    const d = result.teams.find((t) => t.teamId === 'D');
    expect(a.title).toBeGreaterThan(0.5);
    expect(d.relegation).toBeGreaterThan(0.4);
    expect(a.expPoints).toBeGreaterThan(a.points);
    expect(a.pointsLow).toBeLessThanOrEqual(a.expPoints);
    expect(a.pointsHigh).toBeGreaterThanOrEqual(a.expPoints);
  });

  it('eksik fikstür sanal maçlarla tamamlanır ve sonuç deterministiktir', () => {
    const partial = simulateSeason({ rows, fixtures: fixtures.slice(0, 4), totalGames: 6, sims: 500 });
    expect(partial.virtualGames).toBe(8);
    expect(simulateSeason({ rows, fixtures, totalGames: 6, sims: 500 })).toEqual(simulateSeason({ rows, fixtures, totalGames: 6, sims: 500 }));
  });
});

describe('oyuncu projeksiyonları', () => {
  it('gol tahmini mevcut golden az olamaz ve aralık tutarlıdır', () => {
    const p = projectPlayer({ goals: 12, assists: 3, appearances: 14 }, { teamPlayed: 14, teamRemaining: 20 });
    expect(p.projGoals).toBeGreaterThan(12);
    expect(p.projGoals).toBeLessThan(12 + (12 / 14) * 20); // oran küçültmesi uygulanır
    expect(p.goalsRange[0]).toBeLessThanOrEqual(p.projGoals);
    expect(p.goalsRange[1]).toBeGreaterThanOrEqual(p.projGoals);
  });

  it('krallık olasılıkları toplamı 1, lider favori', () => {
    const players = [
      { id: '1', goals: 12, appearances: 14, team: { id: 'A' } },
      { id: '2', goals: 12, appearances: 14, team: { id: 'B' } },
      { id: '3', goals: 6, appearances: 14, team: { id: 'C' } },
    ];
    const odds = goldenBootOdds(players, () => ({ played: 14, remaining: 20 }), { sims: 4000 });
    expect(Object.values(odds).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    expect(odds['3']).toBeLessThan(odds['1']);
  });

  it('kaleci ve takım projeksiyonu', () => {
    const k = projectKeeper({ appearances: 2, saves: 6, goalsConceded: 1, cleanSheets: 1 }, { teamRow: rows[0], rows, fixtures, teamRemaining: 4 });
    expect(k.projCleanSheets).toBeGreaterThan(1);
    expect(k.projCleanSheets).toBeLessThan(5);
    const t = projectTeam(rows[0], { rows, fixtures, totalGames: 6 });
    expect(t.matches).toHaveLength(4);
    expect(t.expPoints).toBeGreaterThan(6);
    expect(t.expPoints).toBeLessThanOrEqual(18);
  });

  it('poissonQuantile', () => {
    expect(poissonQuantile(0, 0.9)).toBe(0);
    expect(poissonQuantile(10, 0.5)).toBeGreaterThanOrEqual(9);
    expect(poissonQuantile(10, 0.5)).toBeLessThanOrEqual(10);
  });
});

describe('monteCarloForecast', () => {
  const values = Array.from({ length: 200 }, (_, i) => 100 * Math.exp(0.001 * i + 0.01 * Math.sin(i)));
  it('yüzdelikler sıralı ve son fiyatın etrafında', () => {
    const f = monteCarloForecast(values, 30);
    expect(f.p5).toBeLessThan(f.median);
    expect(f.median).toBeLessThan(f.p95);
    expect(f.p10).toBeLessThanOrEqual(f.p25);
    expect(f.probUp).toBeGreaterThan(0.3);
    expect(f.probUp).toBeLessThan(1);
  });
  it('yetersiz veride null döner; döviz iş günü sayar', () => {
    expect(monteCarloForecast([1, 2, 3], 7)).toBeNull();
    expect(stepsForDays(365, 'fx')).toBe(252);
    expect(stepsForDays(30, 'coin')).toBe(30);
  });
});

describe('FHS senaryo modeli', async () => {
  const { calibrate, forecastBand, prepareModel } = await import('../utils/forecast');
  const { mulberry32, gaussian } = await import('../utils/random');
  // Oynaklık rejimi değişen sentetik seri (sakin -> çalkantılı)
  const rand = mulberry32(42);
  const values = [100];
  for (let i = 1; i < 400; i++) values.push(values[i - 1] * Math.exp(0.0003 + (i < 300 ? 0.004 : 0.02) * gaussian(rand)));

  it('güncel oynaklığı izler: çalkantılı dönemde aralık genişler', () => {
    const calm = prepareModel(values.slice(0, 300));
    const wild = prepareModel(values);
    expect(wild.sigma).toBeGreaterThan(calm.sigma * 2);
  });

  it('bant adım adım genişler ve medyan son fiyatın yakınında başlar', () => {
    const band = forecastBand(values, 10);
    expect(band).toHaveLength(10);
    expect(band[9].high - band[9].low).toBeGreaterThan(band[0].high - band[0].low);
    expect(Math.abs(band[0].median / values.at(-1) - 1)).toBeLessThan(0.02);
  });

  it('kalibrasyon: %80 aralık gerçekleşmelerin makul bir kısmını kapsar', () => {
    const c = calibrate(values, 5, { every: 4, sims: 400 });
    expect(c.tests).toBeGreaterThan(20);
    expect(c.coverage).toBeGreaterThan(0.6);
    expect(c.coverage).toBeLessThan(0.97);
  });
});
