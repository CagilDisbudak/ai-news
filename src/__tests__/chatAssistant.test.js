import { describe, expect, it, vi } from 'vitest';
import { detectAssets, getReply } from '../utils/chatAssistant';
import { buildQuotes } from '../services/marketService';

const rates = { USD: 1, TRY: 50, EUR: 0.9, GBP: 0.8, BTC: 1 / 45000, XAU: 1 / 3800, GAU: 31.1034768 / 3800 };
const quotes = buildQuotes({ rates, changes: {} });
const market = { rates, quotes, quoteMap: Object.fromEntries(quotes.map((q) => [q.key, q])) };

const news = [
  { id: 'a', title: 'Bitcoin yeni rekor kırdı', category: 'kripto', sourceName: 'UzmanCoin', sentiment: 'positive', tags: ['Bitcoin'], searchText: 'bitcoin yeni rekor kirdi', publishedAt: 2 },
  { id: 'b', title: 'Yapay zeka yarışı hızlandı', category: 'teknoloji', sourceName: 'Webrazzi', sentiment: 'neutral', tags: ['Yapay Zeka'], searchText: 'yapay zeka yarisi hizlandi', publishedAt: 1 },
];

describe('detectAssets', () => {
  it('para birimlerini sırasıyla bulur', () => {
    expect(detectAssets('100 dolar kaç TL')).toEqual(['USD', 'TRY']);
    expect(detectAssets('gram altın ne kadar')).toEqual(['GAU']);
    expect(detectAssets('250 euro kaç lira eder')).toEqual(['EUR', 'TRY']);
    expect(detectAssets("Doların durumu")).toEqual(['USD']);
  });
  it('"yeni" kelimesini Japon Yeni sanmaz', () => {
    expect(detectAssets('yeni haberler neler')).toEqual([]);
  });
});

describe('getReply', () => {
  it('döviz çevirisi yapar', async () => {
    const r = await getReply('100 dolar kaç TL?', { market, news });
    expect(r.text).toContain('5.000');
  });

  it('Türkçe binlik ayıracı anlar', async () => {
    const r = await getReply('1.500 euro kaç lira', { market, news });
    expect(r.text).toMatch(/83\.333/);
  });

  it('fiyat sorusunu yanıtlar', async () => {
    const r = await getReply('Dolar ne kadar?', { market, news });
    expect(r.text).toContain('USD/TRY');
  });

  it('haber araması yapar', async () => {
    const r = await getReply('bitcoin haberleri', { market, news });
    expect(r.links[0].href).toBe('/haber/a');
  });

  it('hava durumunu şehir adıyla sorgular', async () => {
    const geocode = vi.fn(async () => ({ lat: 39.9, lon: 32.8, city: 'Ankara' }));
    const weather = vi.fn(async (loc) => ({ city: loc.city, desc: 'Açık', temp: 5, feelsLike: 2, max: 8, min: -1, wind: 10, humidity: 60 }));
    const forecast = vi.fn(async () => null);
    const r = await getReply("Ankara'da hava nasıl?", { news, services: { geocode, weather, forecast } });
    expect(geocode).toHaveBeenCalledWith('Ankara');
    expect(r.text).toContain('**Ankara**');
  });

  it('puan durumunu getirir', async () => {
    const standings = vi.fn(async () => ({ rows: [{ rank: 1, name: 'Galatasaray', points: 35, played: 14, gd: 14 }] }));
    const r = await getReply('Süper Lig puan durumu', { news, services: { standings } });
    expect(standings).toHaveBeenCalledWith('tur.1');
    expect(r.text).toContain('Galatasaray');
  });

  it('okunan haberi özetler', async () => {
    const article = {
      id: 'x', title: 'Merkez Bankası faizi sabit tuttu', summary: 'Özet', sourceName: 'NTV', category: 'ekonomi',
      contentHtml: '<p>Merkez Bankası bugün politika faizini yüzde 40 seviyesinde sabit tuttu.</p><p>Karar piyasa beklentileriyle uyumlu olarak açıklandı ve kurlar sakin seyretti.</p><p>Ekonomistler faiz indiriminin ilk çeyrekte gündeme gelebileceğini düşünüyor.</p><p>Banka sıkı para politikasının bir süre daha devam edeceğini vurguladı.</p>',
    };
    const r = await getReply('bu haberi özetle', { news, currentArticle: article });
    expect(r.text).toContain('Öne çıkan noktalar');
  });

  it('anlamadığında yardımcı öneriler sunar', async () => {
    const r = await getReply('qwzx', { news, services: { wiki: async () => null } });
    expect(r.suggestions.length).toBeGreaterThan(0);
  });
});

describe('getReply: spor istatistik ve tahmin niyetleri', () => {
  const rows = [
    { teamId: 'A', name: 'Alfa', rank: 1, played: 2, points: 6, gd: 4, gf: 5, ga: 1, zone: 'Champions League' },
    { teamId: 'B', name: 'Beta', rank: 2, played: 2, points: 3, gd: 0, gf: 2, ga: 2, zone: null },
    { teamId: 'C', name: 'Gama', rank: 3, played: 2, points: 0, gd: -4, gf: 1, ga: 5, zone: 'Relegation' },
  ];
  const services = {
    standings: vi.fn(async () => ({ rows })),
    fixtures: vi.fn(async () => [{ home: { id: 'A' }, away: { id: 'B' } }, { home: { id: 'B' }, away: { id: 'C' } }]),
    leaders: vi.fn(async () => ({
      goals: [{ id: '9', name: 'Golcü Ali', team: { id: 'A', name: 'Alfa' }, goals: 5, assists: 1, appearances: 2 }],
      assists: [{ id: '8', name: 'Pasör Veli', team: { id: 'B', name: 'Beta' }, goals: 0, assists: 3, appearances: 2 }],
    })),
    keepers: vi.fn(async () => [{ id: '1', name: 'Kaleci Can', saves: 10, cleanSheets: 1, savePct: 0.8 }]),
  };

  it('gol krallığı', async () => {
    const r = await getReply('Süper Lig gol kralı kim', { services });
    expect(r.text).toContain('Golcü Ali');
    expect(r.links[0].href).toBe('/spor/oyuncu/tur.1/9');
  });
  it('asist krallığı ve kaleciler', async () => {
    expect((await getReply('asist krallığı', { services })).text).toContain('Pasör Veli');
    expect((await getReply('en iyi kaleciler', { services })).text).toContain('Kaleci Can');
  });
  it('şampiyon kim olur: simülasyonla yanıt verir', async () => {
    const r = await getReply('Şampiyon kim olur?', { services });
    expect(r.text).toContain('Alfa');
    expect(r.text).toMatch(/Küme düşme riski/);
    expect(r.links[0].href).toBe('/spor?sekme=tahmin');
  });
});
