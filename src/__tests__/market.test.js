import { describe, expect, it } from 'vitest';
import { buildQuotes, cross, TROY_OUNCE_GRAMS } from '../services/marketService';
import { computeStats, createProjection, rsi } from '../utils/indicators';

const goldUsd = 3800;
const snapshot = {
  rates: { USD: 1, TRY: 50, EUR: 0.9, GBP: 0.8, BTC: 1 / 45000, XAU: 1 / goldUsd, GAU: TROY_OUNCE_GRAMS / goldUsd },
  changes: { FX_TRY: 1, FX_EUR: 0, BTC: 2, XAU: 1, GAU: 1 },
  updatedAt: 0,
};

describe('cross / buildQuotes', () => {
  it('çapraz kurları doğru hesaplar', () => {
    expect(cross(snapshot.rates, 'USD', 'TRY')).toBe(50);
    expect(cross(snapshot.rates, 'EUR', 'TRY')).toBeCloseTo(55.555, 2);
    expect(cross(snapshot.rates, 'BTC', 'USD')).toBeCloseTo(45000);
  });

  it('gram altın TL fiyatını ons ve dolar kurundan türetir', () => {
    const q = Object.fromEntries(buildQuotes(snapshot).map((x) => [x.key, x]));
    expect(q.GAUTRY.value).toBeCloseTo((goldUsd / TROY_OUNCE_GRAMS) * 50, 4);
    // Ons +%1 ve dolar/TL +%1 -> gram altın TL ≈ +%2.01
    expect(q.GAUTRY.change).toBeCloseTo(2.01, 2);
    expect(q.BTCUSD.change).toBeCloseTo(2, 6);
    expect(q.USDTRY.change).toBeCloseTo(1, 6);
  });
});

describe('indicators', () => {
  it('RSI 0-100 aralığında; sürekli yükselişte 100', () => {
    const up = Array.from({ length: 30 }, (_, i) => 100 + i);
    expect(rsi(up)).toBe(100);
    const zigzag = Array.from({ length: 30 }, (_, i) => 100 + (i % 2 ? 1 : -1));
    const v = rsi(zigzag);
    expect(v).toBeGreaterThan(30);
    expect(v).toBeLessThan(70);
  });

  it('projeksiyon son noktadan sonra başlar ve 1Y için boş döner', () => {
    const history = Array.from({ length: 30 }, (_, i) => ({ t: i * 86400000, value: 10 + i * 0.1 }));
    const proj = createProjection(history, '1M');
    expect(proj).toHaveLength(5);
    expect(proj[0].t).toBeGreaterThan(history.at(-1).t);
    expect(proj[0].band[0]).toBeLessThanOrEqual(proj[0].forecast);
    expect(createProjection(history, '1Y')).toEqual([]);
    expect(computeStats(history.map((p) => p.value)).change).toBeCloseTo(29, 0);
  });
});

describe('mergeSnapshots', () => {
  it('yeni veride eksik kalan varlıklar için son bilinen değeri korur', async () => {
    const { mergeSnapshots } = await import('../services/marketService');
    const prev = { rates: { TRY: 50, BTC: 1 / 45000 }, changes: { BTC: 2 }, updatedAt: 1 };
    const next = { rates: { TRY: 51 }, changes: {}, updatedAt: 2 };
    const merged = mergeSnapshots(prev, next);
    expect(merged.rates).toEqual({ TRY: 51, BTC: 1 / 45000 });
    expect(merged.changes.BTC).toBe(2);
    expect(merged.updatedAt).toBe(2);
  });
});
