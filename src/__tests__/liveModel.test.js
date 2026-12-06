import { describe, expect, it } from 'vitest';
import { liveProbabilities, parseMinute, remainingShare, winProbabilityTimeline } from '../utils/liveModel';
import { outcomeProbabilities } from '../utils/ratingModel';

const base = { lambdaHome: 1.6, lambdaAway: 1.0 };

describe('parseMinute', () => {
  it.each([
    ["67'", '', 67],
    ["45'+2'", '', 47],
    ["90'+6'", '', 96],
    [null, 'STATUS_HALFTIME', 45],
    [null, '', null],
  ])('%s %s -> %s', (clock, status, expected) => {
    expect(parseMinute(clock, status)).toBe(expected);
  });
});

describe('liveProbabilities', () => {
  it('olasılıklar toplamı 1; başlama anında maç öncesi tahmine çok yakın', () => {
    const p = liveProbabilities({ ...base, minute: 0, homeGoals: 0, awayGoals: 0 });
    expect(p.probs.home + p.probs.draw + p.probs.away).toBeCloseTo(1, 6);
    const pre = outcomeProbabilities(base.lambdaHome, base.lambdaAway, 0);
    expect(p.probs.home).toBeCloseTo(pre.probs.home, 2);
  });

  it('öndeki takım maç sonuna doğru neredeyse kesin kazanır, geride kalan şansını kaybeder', () => {
    const early = liveProbabilities({ ...base, minute: 20, homeGoals: 0, awayGoals: 1 });
    const late = liveProbabilities({ ...base, minute: 88, homeGoals: 0, awayGoals: 1 });
    expect(late.probs.away).toBeGreaterThan(early.probs.away);
    expect(late.probs.away).toBeGreaterThan(0.85);
    expect(late.probs.home).toBeLessThan(0.05);
  });

  it('gollerin maç sonunda sıklaşması: son 20 dakika, ilk 20 dakikadan daha fazla gol taşır', () => {
    const first20 = 1 - remainingShare(20);
    const last20 = remainingShare(74);
    expect(last20).toBeGreaterThan(first20);
  });

  it('kırmızı kart eksik kalan takımın olasılığını düşürür', () => {
    const normal = liveProbabilities({ ...base, minute: 30, homeGoals: 0, awayGoals: 0 });
    const red = liveProbabilities({ ...base, minute: 30, homeGoals: 0, awayGoals: 0, homeReds: 1 });
    expect(red.probs.home).toBeLessThan(normal.probs.home);
    expect(red.remaining.away).toBeGreaterThan(normal.remaining.away);
  });

  it('isabetli şut baskısı kalan gol beklentisini artırır (sınırlı ölçüde)', () => {
    const calm = liveProbabilities({ ...base, minute: 60, homeGoals: 0, awayGoals: 0, homeSot: 1, awaySot: 1 });
    const siege = liveProbabilities({ ...base, minute: 60, homeGoals: 0, awayGoals: 0, homeSot: 10, awaySot: 1 });
    expect(siege.remaining.home).toBeGreaterThan(calm.remaining.home);
    expect(siege.statAdjust.home).toBeLessThanOrEqual(1.35);
  });

  it('sıradaki gol olasılıkları toplamı 1', () => {
    const p = liveProbabilities({ ...base, minute: 70, homeGoals: 1, awayGoals: 1 });
    expect(p.nextGoal.home + p.nextGoal.away + p.nextGoal.none).toBeCloseTo(1, 6);
    expect(p.nextGoal.home).toBeGreaterThan(p.nextGoal.away);
  });
});

describe('winProbabilityTimeline', () => {
  it('gol anında olasılık sıçrar ve son dakika sonucu yansıtır', () => {
    const events = [
      { kind: 'goal', minute: "30'", teamId: 'H' },
      { kind: 'red', minute: "55'", teamId: 'A' },
      { kind: 'ownGoal', minute: "80'", teamId: 'H' },
    ];
    const { points, markers } = winProbabilityTimeline({ ...base, events, homeId: 'H', upTo: 94 });
    expect(points).toHaveLength(95);
    expect(markers).toHaveLength(3);
    expect(points[30].home - points[29].home).toBeGreaterThan(0.15);
    expect(points[94].home).toBeGreaterThan(0.97);
  });
});
