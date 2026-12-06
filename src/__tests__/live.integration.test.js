// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';

// Node'da RSS/Atom ayrıştırıcı için DOMParser (tarayıcıda yerleşik)
globalThis.DOMParser ??= new JSDOM().window.DOMParser;
import { fetchAllNews } from '../services/newsService';
import { buildQuotes, fetchHistory, fetchMarketSnapshot } from '../services/marketService';
import { fetchScoreboard, fetchStandings } from '../services/sportsService';
import { fetchWeather, DEFAULT_LOCATION } from '../services/weatherService';
import { predictMatch, describePrediction } from '../utils/matchPredictor';
import { trendingTopics, summarize } from '../utils/summarize';
import { stripHtml } from '../utils/text';
import { cleanTitle } from '../utils/news';

describe("Canlı API duman testi (ağ gerektirir)", () => {
  it('haberler', async () => {
    const { items, failed } = await fetchAllNews();
    const ids = new Set(items.map((i) => i.id));
    const bySource = {};
    for (const i of items) bySource[i.sourceName] = (bySource[i.sourceName] || 0) + 1;
    const stock = {};
    for (const i of items) if (!i.isStockImage) stock[i.sourceName] = (stock[i.sourceName] || 0) + 1;
    console.log('TOPLAM', items.length, 'benzersiz id', ids.size, 'başarısız', failed);
    console.log('kaynak başına', bySource);
    console.log('diller', items.reduce((a, i) => ({ ...a, [i.lang]: (a[i.lang] || 0) + 1 }), {}), 'video', items.filter((i) => i.video).length);
    console.log('gerçek görselli', stock);
    console.log('dil EN:', items.filter((i) => i.lang === 'en').map((i) => i.sourceName).slice(0, 3));
    console.log('duygu', items.reduce((a, i) => ({ ...a, [i.sentiment]: (a[i.sentiment] || 0) + 1 }), {}));
    console.log('trend', trendingTopics(items, 8).map((t) => t.label));
    console.log('en yeni 3', items.slice(0, 3).map((i) => `${new Date(i.publishedAt).toISOString()} ${i.sourceName}: ${i.title}`));
    const long = items.find((i) => stripHtml(i.contentHtml).length > 1500);
    if (long) console.log('ÖZET', long.title, summarize(stripHtml(long.contentHtml), { title: long.title, count: 3 }));
    const shouty = items.filter((i) => cleanTitle(i.title) !== i.title).slice(0, 5).map((i) => [i.title, cleanTitle(i.title)]);
    console.log('kalkan örnekleri', shouty);
    expect(ids.size).toBe(items.length);
    expect(items.length).toBeGreaterThan(40);
  }, 90000);

  it('piyasa', async () => {
    const snap = await fetchMarketSnapshot();
    console.log(buildQuotes(snap).map((q) => `${q.label}=${q.value.toFixed(3)} (${q.change?.toFixed(2)}%)`).join(' | '));
    for (const code of ['TRY', 'EUR', 'XAU', 'BTC']) {
      const h = await fetchHistory(code, '1M');
      console.log(code, 'geçmiş nokta', h.length, h.at(-1));
      expect(h.length).toBeGreaterThan(5);
    }
  }, 60000);

  it('spor + tahmin', async () => {
    const events = await fetchScoreboard('tur.1', new Date());
    console.log(events.map((e) => `${e.state} ${e.statusLabel ?? ''} ${e.clock ?? ''} ${e.home.name} ${e.home.score}-${e.away.score} ${e.away.name} [${e.home.form}/${e.away.form}]`));
    const { rows, name } = await fetchStandings('tur.1');
    console.log(name, rows.slice(0, 3).map((r) => `${r.rank}.${r.name} ${r.points}p ${r.gf}:${r.ga} zone=${r.zone}`));
    const top = rows[0];
    const bottom = rows.at(-1);
    const p = predictMatch({ home: bottom, away: top, rows });
    console.log(describePrediction(p, bottom.name, top.name), p.pct);
    const ucl = await fetchStandings('uefa.champions');
    console.log('UCL', ucl.name, ucl.rows.length);
    expect(rows.length).toBeGreaterThan(10);
  }, 60000);

  it('hava', async () => {
    const w = await fetchWeather({ ...DEFAULT_LOCATION, city: null });
    console.log(w);
    expect(w.temp).toBeTypeOf('number');
  }, 30000);
});

describe('Canlı: oyuncu istatistikleri ve sezon tahmini (ağ gerektirir)', async () => {
  const sports = await import('../services/sportsService');
  const sim = await import('../utils/seasonSimulator');

  it.each(['tur.1', 'eng.1'])('%s', async (league) => {
    const [{ rows }, fixtures, leaders, keepers] = await Promise.all([
      sports.fetchStandings(league),
      sports.fetchRemainingFixtures(league),
      sports.fetchLeaders(league),
      sports.fetchKeepers(league, { limit: 5 }),
    ]);
    const total = sports.totalLeagueGames(league, rows.length);
    const t0 = Date.now();
    const result = sim.simulateSeason({ rows, fixtures, totalGames: total, sims: 4000 });
    console.log(`${league}: ${rows.length} takım, ${total} maç/takım, kalan fikstür ${result.fixtures}, sanal ${result.virtualGames}, süre ${Date.now() - t0}ms`);
    console.log(result.teams.slice(0, 5).map((t) => `${t.name}: ${t.points}p -> ${t.expPoints.toFixed(1)} [${t.pointsLow}-${t.pointsHigh}] şamp %${(t.title * 100).toFixed(1)} avrupa %${(t.europe * 100).toFixed(0)}`).join('\n'));
    console.log('düşme:', result.teams.slice(-3).map((t) => `${t.name} %${(t.relegation * 100).toFixed(0)}`).join(', '));
    const info = (id) => {
      const r = rows.find((x) => String(x.teamId) === String(id));
      return r ? { played: r.played, remaining: total - r.played } : null;
    };
    const odds = sim.goldenBootOdds(leaders.goals, info);
    console.log('gol kralı:', leaders.goals.slice(0, 4).map((p) => `${p.name} (${p.team.name}) ${p.goals}g -> ${sim.projectPlayer(p, { teamPlayed: info(p.team.id)?.played, teamRemaining: info(p.team.id)?.remaining }).projGoals.toFixed(1)} %${((odds[p.id] || 0) * 100).toFixed(0)}`).join(' | '));
    console.log('kaleciler:', keepers.map((k) => `${k.name} ${k.saves}kurt %${Math.round((k.savePct || 0) * 100)} CS:${k.cleanSheets}`).join(' | '));
    expect(result.teams.reduce((a, t) => a + t.title, 0)).toBeCloseTo(1, 4);
    expect(leaders.goals.length).toBeGreaterThan(10);
  }, 120000);

  it('takım ve oyuncu sayfası verisi', async () => {
    const roster = await sports.fetchRoster('tur.1', '432');
    const fixtures = await sports.fetchTeamFixtures('tur.1', '432');
    const top = [...roster.athletes].sort((a, b) => b.stats.goals - a.stats.goals)[0];
    const athlete = await sports.fetchAthlete('tur.1', top.id);
    console.log(roster.team.name, roster.athletes.length, 'oyuncu; kalan maç', fixtures.length, 'ilk:', fixtures[0]?.home.name, '-', fixtures[0]?.away.name);
    console.log('oyuncu:', athlete.name, athlete.positionName, athlete.age, athlete.nationality, 'gol', athlete.stats.totalGoals, 'dk', athlete.stats.minutes, 'teamId', athlete.teamId);
    expect(roster.athletes.length).toBeGreaterThan(15);
    expect(athlete.teamId).toBe('432');
  }, 60000);
});
