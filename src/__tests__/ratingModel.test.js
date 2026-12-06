import { describe, expect, it } from 'vitest';
import { blendPriors, fitRatings, outcomeProbabilities, predictWithRatings, priorsFromStandings, rollingBacktest, scorePrediction, simulateWithRatings } from '../utils/ratingModel';
import { mulberry32, samplePoisson } from '../utils/random';
import { simulateSeasonWithModel } from '../utils/seasonSimulator';
import { kingOdds, projectKeeperWithModel, projectPlayerWithModel, teamRemainingGoals } from '../utils/playerModel';

// Bilinen güçlerle sentetik bir lig üret: model bu güçleri geri bulabilmeli
const TRUE = { A: [0.45, 0.35], B: [0.2, 0.1], C: [0, 0], D: [-0.2, -0.15], E: [-0.4, -0.3], F: [0.1, -0.25] };
function synthLeague(rounds = 6, seed = 3) {
  const rand = mulberry32(seed);
  const ids = Object.keys(TRUE);
  const matches = [];
  let date = Date.UTC(2026, 7, 1);
  for (let r = 0; r < rounds; r++) {
    for (const h of ids) for (const a of ids) {
      if (h === a) continue;
      const l1 = Math.exp(0.1 + 0.25 + TRUE[h][0] - TRUE[a][1]);
      const l2 = Math.exp(0.1 + TRUE[a][0] - TRUE[h][1]);
      matches.push({ home: h, away: a, hg: samplePoisson(l1, rand), ag: samplePoisson(l2, rand), date: (date += 3600_000 * 30) });
    }
  }
  return matches;
}

describe('fitRatings (Dixon-Coles)', () => {
  const matches = synthLeague();
  const r = fitRatings(matches);

  it('takım güçlerini doğru sıralar ve ev avantajını bulur', () => {
    const atk = Object.entries(r.teams).sort((a, b) => b[1].att - a[1].att).map(([id]) => id);
    expect(atk.slice(0, 2)).toEqual(['A', 'B']);
    expect(atk.at(-1)).toBe('E');
    expect(r.teams.A.def).toBeGreaterThan(r.teams.E.def);
    expect(r.home).toBeGreaterThan(0.1);
    expect(r.home).toBeLessThan(0.45);
  });

  it('olasılıklar toplamı 1, güçlü ev sahibi favori', () => {
    const p = predictWithRatings(r, 'A', 'E');
    expect(p.probs.home + p.probs.draw + p.probs.away).toBeCloseTo(1, 6);
    expect(p.probs.home).toBeGreaterThan(0.6);
    expect(p.pct.home + p.pct.draw + p.pct.away).toBe(100);
  });

  it('önsel, veri azken tahmini geçen sezona yaklaştırır; bilinmeyen takım zayıf başlar', () => {
    const few = matches.slice(0, 6);
    const priors = { A: { att: -0.3, def: -0.3 }, B: { att: 0.3, def: 0.3 } };
    const rp = fitRatings(few, { priors });
    expect(rp.teams.B.att).toBeGreaterThan(rp.teams.A.att - 0.05);
    expect(predictWithRatings(rp, 'ZZZ', 'B').probs.away).toBeGreaterThan(0.4);
  });

  it('priorsFromStandings ve blendPriors', () => {
    const p1 = priorsFromStandings([{ teamId: 'X', played: 10, gf: 20, ga: 5 }, { teamId: 'Y', played: 10, gf: 10, ga: 20 }]);
    expect(p1.X.att).toBeGreaterThan(0);
    expect(p1.Y.def).toBeLessThan(0);
    const b = blendPriors({ X: { att: 0.2, def: 0.2 } }, { X: { att: 0, def: 0 }, Z: { att: 0.4, def: 0.4 } });
    expect(b.X.att).toBeCloseTo(0.14);
    expect(b.Z.att).toBeLessThan(0.4); // iki sezon önceki takım yeni çıkan önseline yaklaşır
  });

  it('skor metrikleri ve kalibrasyon özeti', () => {
    const s = scorePrediction({ home: 0.6, draw: 0.25, away: 0.15 }, 2, 0);
    expect(s.hit).toBe(1);
    expect(s.rps).toBeCloseTo(((0.6 - 1) ** 2 + (0.85 - 1) ** 2) / 2, 6);
    const bt = rollingBacktest(matches, { weeks: 4, minTrain: 30 });
    expect(bt.matches).toBeGreaterThan(10);
    expect(bt.rps).toBeLessThan(bt.baselineRps); // model taban çizgisinden iyi
  });

  it('Dixon-Coles ρ düşük skor olasılıklarını değiştirir', () => {
    const a = outcomeProbabilities(1.2, 1.0, 0);
    const b = outcomeProbabilities(1.2, 1.0, -0.15);
    expect(b.probs.draw).toBeGreaterThan(a.probs.draw);
  });
});

describe('sezon simülasyonu (parametre belirsizliği dahil)', () => {
  const matches = synthLeague(5);
  const r = fitRatings(matches);
  const rows = Object.keys(TRUE).map((id, i) => ({ teamId: id, rank: i + 1, played: 10, points: 15, gd: 0, zone: i === 0 ? 'Champions League' : i === 5 ? 'Relegation' : null }));
  const fixtures = synthLeague(1, 9).map((m) => ({ home: { id: m.home }, away: { id: m.away } }));

  it('olasılık toplamları tutarlı ve güçlü takım favori', () => {
    const sim = simulateSeasonWithModel({ rows, fixtures, ratings: r, sims: 1500 });
    expect(sim.teams.reduce((a, t) => a + t.title, 0)).toBeCloseTo(1, 6);
    expect(sim.teams[0].teamId).toBe('A');
    expect(sim.teams.find((t) => t.teamId === 'A').title).toBeLessThan(0.99); // aşırı kesin değil
  });

  it('deterministik', () => {
    expect(simulateWithRatings({ rows, fixtures, ratings: r, sims: 200 }).sum).toEqual(simulateWithRatings({ rows, fixtures, ratings: r, sims: 200 }).sum);
  });
});

describe('oyuncu modeli', () => {
  const r = fitRatings(synthLeague());
  it('takım xG ve gol payına göre projeksiyon; aralık tutarlı', () => {
    const remainingGoals = teamRemainingGoals(r, 'A', { remaining: 20 });
    expect(remainingGoals).toBeGreaterThan(20);
    const p = projectPlayerWithModel({ goals: 12, assists: 3, appearances: 14 }, { played: 14, remaining: 20, goals: 30, remainingGoals });
    expect(p.projGoals).toBeGreaterThan(12);
    expect(p.goalsRange[0]).toBeLessThanOrEqual(p.projGoals);
    expect(p.goalsRange[1]).toBeGreaterThanOrEqual(p.projGoals);
    expect(p.goalShare).toBeLessThan(12 / 30); // pay küçültülür
  });

  it('krallık olasılıkları toplamı 1', () => {
    const players = [
      { id: '1', goals: 12, assists: 2, appearances: 14, team: { id: 'A' } },
      { id: '2', goals: 9, assists: 1, appearances: 14, team: { id: 'E' } },
    ];
    const info = (id) => ({ played: 14, remaining: 20, goals: 28, remainingGoals: teamRemainingGoals(r, id, { remaining: 20 }) });
    const odds = kingOdds(players, info, { sims: 2000 });
    expect(odds['1'] + odds['2']).toBeCloseTo(1, 6);
    expect(odds['1']).toBeGreaterThan(odds['2']);
  });

  it('kaleci: güçlü savunma daha çok gol yememe', () => {
    const k = { appearances: 10, saves: 30, goalsConceded: 8, cleanSheets: 3 };
    const strong = projectKeeperWithModel(k, { ratings: r, teamId: 'A', teamRow: { played: 10 }, remaining: 10 });
    const weak = projectKeeperWithModel(k, { ratings: r, teamId: 'E', teamRow: { played: 10 }, remaining: 10 });
    expect(strong.projCleanSheets).toBeGreaterThan(weak.projCleanSheets);
  });
});
