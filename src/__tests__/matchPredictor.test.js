import { describe, expect, it } from 'vitest';
import { describePrediction, formPoints, predictMatch } from '../utils/matchPredictor';

const rows = [
  { teamId: '1', played: 14, gf: 33, ga: 10 }, // güçlü
  { teamId: '2', played: 14, gf: 12, ga: 30 }, // zayıf
  { teamId: '3', played: 14, gf: 20, ga: 20 },
  { teamId: '4', played: 14, gf: 20, ga: 20 },
];

describe('predictMatch', () => {
  it('olasılıkların toplamı 1, yüzdelerin toplamı 100', () => {
    const r = predictMatch({ home: rows[0], away: rows[1], rows });
    expect(r.probs.home + r.probs.draw + r.probs.away).toBeCloseTo(1, 6);
    expect(r.pct.home + r.pct.draw + r.pct.away).toBe(100);
  });

  it('güçlü takımı favori gösterir ve deterministiktir (eski Math.random hatası)', () => {
    const a = predictMatch({ home: rows[0], away: rows[1], rows });
    const b = predictMatch({ home: rows[0], away: rows[1], rows });
    expect(a.probs.home).toBeGreaterThan(0.6);
    expect(a).toEqual(b);
  });

  it('eşit takımlarda ev sahibi avantajı vardır', () => {
    const r = predictMatch({ home: rows[2], away: rows[3], rows });
    expect(r.probs.home).toBeGreaterThan(r.probs.away);
  });

  it('yorum metni favoriyle tutarlıdır', () => {
    const r = predictMatch({ home: rows[1], away: rows[0], rows });
    const text = describePrediction(r, 'Zayıf FK', 'Güçlü SK');
    expect(text).toMatch(/Güçlü SK tarafını/);
  });

  it('veri yoksa bunu belirtir', () => {
    const r = predictMatch({ home: null, away: null, rows: [] });
    expect(r.hasData).toBe(false);
    expect(describePrediction(r, 'A', 'B')).toMatch(/lig verisi bulunamadı/);
  });
});

describe('formPoints', () => {
  it('form dizisinden maç başı puan hesaplar', () => {
    expect(formPoints('WWDLW')).toBeCloseTo(2);
    expect(formPoints('')).toBeNull();
  });
});
