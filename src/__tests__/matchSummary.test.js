// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

afterEach(() => vi.unstubAllGlobals());
const sample = JSON.parse(readFileSync(new URL('./fixtures/espn-summary.json', import.meta.url)));

describe('fetchMatchSummary', () => {
  it('ESPN maç özetini sade yapıya çevirir (skor, istatistik, olaylar, kadrolar, form)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(sample), { status: 200 })));
    const { fetchMatchSummary } = await import('../services/sportsService');
    const m = await fetchMatchSummary('tur.1', '401888234');
    expect(m.state).toBe('post');
    expect(m.home.name).toBe('Başakşehir');
    expect(m.away.name).toBe('Fenerbahçe');
    expect(`${m.home.score}-${m.away.score}`).toBe('2-2');
    expect(m.home.stats.possessionPct).toBeCloseTo(34.4);
    expect(m.away.stats.totalShots).toBe(29);
    // Olaylar: kaçan/kurtarılan penaltı, kendi kalesine gol, değişiklik
    const kinds = m.events.map((e) => e.kind);
    expect(kinds).toEqual(expect.arrayContaining(['penaltySaved', 'penaltyMissed', 'ownGoal', 'goal', 'sub', 'yellow']));
    const sub = m.events.find((e) => e.kind === 'sub');
    expect(sub.player).toBeTruthy();
    expect(sub.playerOut).toBeTruthy();
    expect(sub.player).not.toBe(sub.playerOut);
    // Kadrolar: diziliş ve 11 ilk oyuncu
    expect(m.lineups).toHaveLength(2);
    expect(m.lineups[0].formation).toBe('4-2-3-1');
    expect(m.lineups[0].starters).toHaveLength(11);
    expect(m.home.form).toHaveLength(5);
    expect(m.h2h.length).toBeGreaterThan(0);
  });
});

describe('fetchSeasonEvents', () => {
  it('iki takvim yılını tek sezonda birleştirir, sezon dışını eler', async () => {
    const ev = (id, date, state = 'post') => ({
      id,
      date,
      competitions: [{ status: { type: { state, name: state === 'post' ? 'STATUS_FULL_TIME' : 'STATUS_SCHEDULED' } }, competitors: [
        { homeAway: 'home', team: { id: '1', displayName: 'A' }, score: '1' },
        { homeAway: 'away', team: { id: '2', displayName: 'B' }, score: '0' },
      ] }],
    });
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      calls.push(String(url));
      const year = String(url).match(/dates=(\d{4})/)[1];
      const events = year === '2026' ? [ev('old', '2026-03-01T18:00Z'), ev('a', '2026-09-01T18:00Z'), ev('b', '2026-12-20T18:00Z', 'pre')] : [ev('c', '2027-04-01T18:00Z', 'pre'), ev('next', '2027-09-01T18:00Z', 'pre')];
      return new Response(JSON.stringify({ events }), { status: 200 });
    }));
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));
    const { fetchSeasonEvents, fetchSeasonResults, fetchRemainingFixtures } = await import('../services/sportsService');
    const all = await fetchSeasonEvents('eng.1');
    expect(all.map((e) => e.id)).toEqual(['a', 'b', 'c']); // geçen sezon ve gelecek sezon elendi
    expect((await fetchSeasonResults('eng.1')).map((r) => r.id)).toEqual(['a']);
    expect((await fetchRemainingFixtures('eng.1')).map((e) => e.id)).toEqual(['b', 'c']);
    expect(calls.filter((u) => u.includes('limit=1000'))).toHaveLength(2); // yalnızca 2 istek (önbellek)
    vi.useRealTimers();
  });
});
