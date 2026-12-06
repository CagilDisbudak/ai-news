// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { getReply } from '../utils/chatAssistant';
import { buildTeamIndex, detectDay, detectLeague, detectTeams, searchTerms, wikiQuery } from '../utils/assistantEntities';
import { horizonDays } from '../utils/assistantMarket';
import { placeTr } from '../services/knowledgeService';
import { normalizeTr } from '../utils/text';

/* ------------------------------------------------------------------ */
/* Sahte veri                                                          */
/* ------------------------------------------------------------------ */

const row = (leagueId, teamId, name, rank, points, extra = {}) => ({ teamId, name, fullName: extra.fullName || name, rank, points, played: 14, won: 9, drawn: 2, lost: 3, gd: 10 - rank, zone: null, ...extra });
const ROWS = {
  'tur.1': [
    row('tur.1', '432', 'Galatasaray', 1, 35),
    row('tur.1', '3913', 'Trabzonspor', 2, 34),
    row('tur.1', '1895', 'Beşiktaş', 3, 29, { fullName: 'Besiktas' }),
    row('tur.1', '436', 'Fenerbahçe', 5, 24, { fullName: 'Fenerbahce' }),
    row('tur.1', '7914', 'Göztepe', 9, 20, { fullName: 'Goztepe' }),
  ],
  'eng.1': [row('eng.1', '359', 'Arsenal', 1, 31), row('eng.1', '382', 'Manchester City', 2, 27), row('eng.1', '360', 'Man Utd', 19, 11, { fullName: 'Manchester United' })],
  'esp.1': [row('esp.1', '83', 'Barcelona', 1, 45), row('esp.1', '86', 'Real Madrid', 2, 37), row('esp.1', '93', 'Real Sociedad', 6, 22)],
  'ger.1': [row('ger.1', '132', 'Bayern Munich', 2, 26)],
  'ita.1': [row('ita.1', '110', 'Internazionale', 3, 28)],
  'fra.1': [row('fra.1', '160', 'Paris Saint-Germain', 1, 33, { fullName: 'Paris Saint-Germain' })],
};

const ev = (id, leagueId, home, away, { state = 'post', hs = null, as = null, date = Date.now() } = {}) => ({
  id,
  leagueId,
  date,
  state,
  timeKnown: true,
  competition: '',
  home: { id: home[0], name: home[1], score: hs },
  away: { id: away[0], name: away[1], score: as },
});
const GS = ['432', 'Galatasaray'];
const FB = ['436', 'Fenerbahçe'];
const RIZE = ['999', 'Çaykur Rizespor'];

function makeServices(overrides = {}) {
  return {
    standings: vi.fn(async (id) => ({ rows: ROWS[id] || [] })),
    leaders: vi.fn(async (id) => ({
      goals: id === 'eng.1' ? [{ id: '253989', name: 'Erling Haaland', team: { id: '382', name: 'Manchester City' }, goals: 12, assists: 1, appearances: 14 }] : [],
      assists: [],
    })),
    teamSchedule: vi.fn(async (teamId) => ({
      played: [ev('p1', 'tur.1', GS, RIZE, { hs: '3', as: '2', date: Date.now() - 2 * 86400000 }), ev('p0', 'tur.1', FB, GS, { hs: '1', as: '1', date: Date.now() - 40 * 86400000 })].filter(
        (m) => [m.home.id, m.away.id].includes(String(teamId)),
      ),
      live: [],
      upcoming: [ev('n1', 'uefa.champions', ['1', 'AEK Athens'], GS, { state: 'pre', date: Date.now() + 2 * 86400000 }), ev('n2', 'tur.1', FB, GS, { state: 'pre', date: Date.now() + 100 * 86400000 })].filter(
        (m) => [m.home.id, m.away.id].includes(String(teamId)),
      ),
    })),
    matchSummary: vi.fn(async () => ({
      events: [
        { kind: 'goal', teamId: '432', player: 'Barış Alper Yılmaz', minute: "10'" },
        { kind: 'penaltyGoal', teamId: '432', player: 'Barış Alper Yılmaz', minute: "27'" },
        { kind: 'goal', teamId: '999', player: 'Emrecan Bulut', minute: "63'" },
      ],
    })),
    scoreboard: vi.fn(async () => []),
    results: vi.fn(async () => [
      { home: '432', away: '436', hg: 2, ag: 1, date: Date.now() - 50 * 86400000 },
      { home: '436', away: '1895', hg: 1, ag: 1, date: Date.now() - 30 * 86400000 },
      { home: '1895', away: '432', hg: 0, ag: 2, date: Date.now() - 20 * 86400000 },
    ]),
    previousStandings: vi.fn(async () => [[], []]),
    fixtures: vi.fn(async () => []),
    keepers: vi.fn(async () => []),
    history: vi.fn(),
    weather: vi.fn(),
    forecast: vi.fn(async () => null),
    geocode: vi.fn(async () => null),
    earthquakes: vi.fn(async () => []),
    wiki: vi.fn(async () => null),
    ...overrides,
  };
}

const news = [
  { id: 't1', title: 'Trump yeni gümrük vergilerini açıkladı', category: 'dünya', sourceName: 'BBC', sentiment: 'neutral', searchText: normalizeTr('Trump yeni gümrük vergilerini açıkladı'), publishedAt: 3 },
  { id: 'e1', title: 'Merkez Bankası faiz kararını açıkladı', category: 'ekonomi', sourceName: 'Bloomberg HT', sentiment: 'neutral', searchText: normalizeTr('Merkez Bankası faiz kararını açıkladı'), publishedAt: 2 },
  { id: 'k1', title: 'Kartal ilçesinde trafik düzenlemesi', category: 'gündem', sourceName: 'NTV', sentiment: 'neutral', searchText: normalizeTr('Kartal ilçesinde trafik düzenlemesi'), publishedAt: 1 },
];

/* ------------------------------------------------------------------ */
/* Varlık tespiti                                                      */
/* ------------------------------------------------------------------ */

describe('varlık tespiti', () => {
  const index = buildTeamIndex(ROWS);
  const teams = (text, opts) => detectTeams(normalizeTr(text), index, opts).map((t) => t.name);

  it('Türkçe ekler, lakaplar ve kısaltmalar', () => {
    expect(teams('fenerin maçı ne zaman')).toEqual(['Fenerbahçe']);
    expect(teams("Barcelona'nın sıradaki maçı")).toEqual(['Barcelona']);
    expect(teams('Barcelona Real Madrid')).toEqual(['Barcelona', 'Real Madrid']);
    expect(teams('Real Sociedad maçı')).toEqual(['Real Sociedad']);
    expect(teams('man utd kaçıncı')).toEqual(['Man Utd']);
    expect(teams('GS FB derbisi')).toEqual(['Galatasaray', 'Fenerbahçe']);
    expect(teams('PSG maçı')).toEqual(['Paris Saint-Germain']);
    expect(teams('Göztepe')).toEqual(['Göztepe']);
  });

  it('yanlış pozitif yok: "internet" Inter değil, "Kartal" yalnızca futbol bağlamında Beşiktaş', () => {
    expect(teams('internet haberleri')).toEqual([]);
    expect(teams('mu oynuyor')).toEqual([]);
    expect(teams("Kartal'da yangın", { sporty: false })).toEqual([]);
    expect(teams('kartal kazandı mı', { sporty: true })).toEqual(['Beşiktaş']);
  });

  it('lig, gün, arama terimi ve vade', () => {
    expect(detectLeague(normalizeTr("Şampiyonlar Ligi'nde bu hafta"))).toBe('uefa.champions');
    expect(detectLeague(normalizeTr('premier ligde lider kim'))).toBe('eng.1');
    const now = new Date('2026-12-06T12:00:00');
    expect(detectDay(normalizeTr('dün akşamki maçlar'), now)).toMatchObject({ offset: -1, label: 'dün' });
    expect(detectDay(normalizeTr('yarınki maçlar'), now)).toMatchObject({ offset: 1 });
    expect(detectDay(normalizeTr('hafta sonu maçları'), now)).toMatchObject({ label: 'hafta sonu' });
    expect(detectDay(normalizeTr('dünya kupası'), now)).toBeNull();
    expect(searchTerms(normalizeTr('Trump hakkında son haberler'))).toEqual(['trump']);
    expect(searchTerms(normalizeTr('bana bir haber özetle'))).toEqual([]);
    expect(wikiQuery("Türkiye'nin başkenti neresi?")).toBe('Türkiye başkenti');
    expect(horizonDays('dolar yarin ne olur')).toBe(1);
    expect(horizonDays('altin gelecek hafta')).toBe(7);
    expect(horizonDays('euro 3 ay sonra')).toBe(90);
    expect(horizonDays('bitcoin duser mi')).toBe(30);
    expect(placeTr('8 km SW of Sındırgı, Turkey')).toBe('Sındırgı, 8 km güneybatısı (Türkiye)');
  });
});

/* ------------------------------------------------------------------ */
/* Yönlendirme                                                         */
/* ------------------------------------------------------------------ */

describe('getReply: futbol', () => {
  it('"fenerin maçı ne zaman" → Fenerbahçe sıradaki maç', async () => {
    const services = makeServices();
    const r = await getReply('fenerin maçı ne zaman', { services });
    expect(services.teamSchedule).toHaveBeenCalledWith('436');
    expect(r.text).toContain('Sıradaki maç');
    expect(r.context).toMatchObject({ intent: 'teamMatches', teamIds: ['436'] });
  });

  it('"Galatasaray son maç kaç kaç" → son sonuç ve golcüler (sıradaki maç değil)', async () => {
    const r = await getReply('Galatasaray son maçı kaç kaç bitti', { services: makeServices() });
    expect(r.text).toContain('Galatasaray **3-2** Çaykur Rizespor');
    expect(r.text).toContain('Galatasaray kazandı');
    expect(r.text).toContain("Barış Alper Yılmaz 27' (P)");
    expect(r.text).not.toContain('Sıradaki maç');
    expect(r.links[0].href).toBe('/spor/mac/tur.1/p1');
  });

  it('"Beşiktaş kaçıncı sırada" → sıralama, sonra "onun puanı" ve "peki ya Fenerbahçe?"', async () => {
    const services = makeServices();
    const r1 = await getReply('Beşiktaş kaçıncı sırada', { services });
    expect(r1.text).toContain('**3.** sırada');
    expect(r1.text).toContain('Lider Galatasaray ile fark: 6 puan');
    const r2 = await getReply('peki ya Fenerbahçe?', { services, previous: r1.context });
    expect(r2.text).toContain('**Fenerbahçe**');
    expect(r2.text).toContain('**5.** sırada');
  });

  it('lig takip sorusu: "Süper Lig puan durumu" → "peki ya Premier Lig?"', async () => {
    const services = makeServices();
    const r1 = await getReply('Süper Lig puan durumu', { services });
    const r2 = await getReply('peki ya Premier Lig?', { services, previous: r1.context });
    expect(r2.text).toContain('Premier Lig');
    expect(r2.text).toContain('Arsenal');
  });

  it('iki takım → aralarındaki maç; "kim kazanır" → model tahmini', async () => {
    const services = makeServices();
    const h2h = await getReply('Galatasaray Fenerbahçe maçı ne zaman', { services });
    expect(h2h.context.intent).toBe('headToHead');
    expect(h2h.text).toContain('Sıradaki karşılaşma');
    const p = await getReply('Galatasaray Fenerbahçe derbisini kim kazanır', { services });
    expect(p.context.intent).toBe('prediction');
    expect(p.text).toMatch(/Fenerbahçe kazanır: \*\*%\d+/);
    expect(p.text).toContain('bahis tavsiyesi değildir');
  });

  it('oyuncu: "Haaland kaç gol attı"', async () => {
    const r = await getReply('Haaland kaç gol attı', { services: makeServices() });
    expect(r.text).toContain('**Erling Haaland** (Manchester City)');
    expect(r.text).toContain('**12 gol**');
  });

  it('gün: "dün akşamki maçlar" dünün skorlarını ister', async () => {
    const services = makeServices();
    await getReply('dün akşamki maçlar', { services });
    const [league, date] = services.scoreboard.mock.calls[0];
    expect(league).toBe('tur.1');
    expect(new Date().getDate() - date.getDate() === 1 || date < new Date()).toBe(true);
  });
});

describe('getReply: haber, piyasa, bilgi', () => {
  it('"Trump hakkında haberler" arama yapar; "ekonomide neler oluyor" kategoriye gider', async () => {
    const services = makeServices();
    const s = await getReply('Trump hakkında haberler', { news, services });
    expect(s.links[0].href).toBe('/haber/t1');
    const c = await getReply('ekonomide neler oluyor', { news, services });
    expect(c.links[0].href).toBe('/haber/e1');
  });

  it('"Kartal\'da yangın" futbol sanılmaz', async () => {
    const services = makeServices();
    const prev = (await getReply('Beşiktaş kaçıncı sırada', { services })).context;
    const r = await getReply("Kartal'da yangın", { news, services, previous: prev });
    expect(r.context?.intent).not.toBe('teamMatches');
    expect(r.context?.intent).not.toBe('teamStanding');
  });

  it('"dolar yükselir mi" model aralığı verir', async () => {
    // Günlük %0,1 artan seri
    const series = Array.from({ length: 400 }, (_, i) => ({ t: Date.parse('2025-01-01') + i * 86400000, value: 30 * 1.001 ** i * (1 + 0.003 * Math.sin(i)) }));
    const services = makeServices({ history: vi.fn(async () => series) });
    const r = await getReply('dolar yükselir mi', { services });
    expect(services.history).toHaveBeenCalledWith('TRY', '3Y');
    expect(r.text).toContain('Dolar/TL');
    expect(r.text).toMatch(/Yükselme olasılığı: \*\*[<>]?%\d+/);
    expect(r.text).toContain('Yatırım tavsiyesi değildir');
  });

  it('genel bilgi: "Türkiye\'nin başkenti neresi" varlık maddesinden cevap cümlesini seçer', async () => {
    const wiki = vi.fn(async (q) =>
      q === 'Türkiye'
        ? { title: 'Türkiye', description: 'ülke', url: 'https://tr.wikipedia.org/wiki/T%C3%BCrkiye', extract: 'Türkiye kıtalararası bir ülkedir. Ankara, Türkiye\'nin başkenti ve ikinci en kalabalık şehri. İstanbul en kalabalık şehridir.' }
        : { title: 'Dünyanın Başkenti', extract: 'Bir tiyatro oyunu.', url: 'x' },
    );
    const r = await getReply("Türkiye'nin başkenti neresi?", { news, services: makeServices({ wiki }) });
    expect(r.text).toContain("Ankara, Türkiye'nin başkenti");
    expect(r.links[0].href).toMatch(/^https:\/\/tr\.wikipedia\.org/);
  });

  it('son depremler ve yarınki hava', async () => {
    const earthquakes = vi.fn(async () => [{ id: 'q', magnitude: 4.2, place: 'Sındırgı, 8 km güneybatısı (Türkiye)', time: Date.now() - 3600000, depth: 10 }]);
    const q = await getReply('son depremler', { news, services: makeServices({ earthquakes }) });
    expect(q.text).toContain('**M4,2** — Sındırgı');
    const forecast = vi.fn(async () => ({ days: [{ date: '2026-12-06' }, { date: '2026-12-07', desc: 'Hafif yağmur', code: 61, max: 9, min: 4, rainChance: 80, wind: 20 }] }));
    const geocode = vi.fn(async () => ({ lat: 38.4, lon: 27.1, city: 'İzmir' }));
    const w = await getReply("İzmir'de yarın yağmur yağacak mı", { news, services: makeServices({ forecast, geocode }) });
    expect(w.text).toContain('Evet, yağış bekleniyor (olasılık %80)');
    expect(w.text).toContain('**İzmir** — yarın');
  });

  it('"bana bir haber özetle" günün özetini verir', async () => {
    const r = await getReply('bana bir haber özetle', { news, services: makeServices() });
    expect(r.context.intent).toBe('briefing');
    expect(r.text).toContain('Gündemin özeti');
  });
});
