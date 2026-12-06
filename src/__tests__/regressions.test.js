// Bağımsız kod incelemesinde bulunan hatalar için regresyon testleri
import { describe, expect, it, vi } from 'vitest';
import { detectAssets, getReply } from '../utils/chatAssistant';
import { parseLocaleNumber } from '../utils/format';
import { cleanTitle } from '../utils/news';
import { containsWord, normalizeTr } from '../utils/text';
import { buildQuotes } from '../services/marketService';

const rates = { USD: 1, TRY: 50, EUR: 0.9, GBP: 0.8, BTC: 1 / 45000, XAU: 1 / 3800, GAU: 31.1034768 / 3800, XAG: 1 / 46 };
const quotes = buildQuotes({ rates, changes: { FX_TRY: 1 } });
const market = { rates, quotes, quoteMap: Object.fromEntries(quotes.map((q) => [q.key, q])) };

const services = () => ({
  geocode: vi.fn(async (name) => (['Isparta', 'İstanbul', 'Gümüşhane'].includes(name) ? { lat: 1, lon: 1, city: name } : null)),
  weather: vi.fn(async (loc) => ({ city: loc.city, desc: 'Açık', temp: 1, feelsLike: 0, max: 2, min: -1, wind: 5, humidity: 50 })),
  scoreboard: vi.fn(async () => []),
  standings: vi.fn(async () => ({ rows: [{ rank: 1, name: 'Galatasaray', points: 35, played: 14, gd: 14 }] })),
});

describe('sohbet: para birimi eşleşmesi kelimeleri yutmaz', () => {
  it.each([
    ['Altınordu maç sonucu', []],
    ['Gümüşhane', []],
    ['Europa League', []],
    ['Eurovision ne zaman', []],
    ['doların yükselişi', ['USD']],
    ['altına yatırım', ['GAU']],
  ])('%s', (text, expected) => {
    expect(detectAssets(text)).toEqual(expected);
  });

  it('hava ve spor soruları fiyat yanıtına düşmez', async () => {
    const s = services();
    expect((await getReply("İstanbul'da hava sıfırın altında mı?", { market, services: s })).text).toContain('hava durumu');
    expect((await getReply('Gümüşhane hava durumu', { market, services: s })).text).toContain('**Gümüşhane**');
    await getReply('Altınordu maç sonucu', { market, services: s });
    expect(s.scoreboard).toHaveBeenCalled();
    await getReply('Europa League maçları', { market, services: s });
    expect(s.scoreboard).toHaveBeenLastCalledWith('uefa.europa', expect.any(Date));
  });
});

describe('sohbet: önek eşleşmesi niyetleri ele geçirmez', () => {
  it('"TSK" teşekkür, "zirvesi" puan durumu, "özellikle" yardım sayılmaz', async () => {
    expect((await getReply('TSK operasyonu', { market, services: services() })).text).not.toContain('Rica ederim');
    // "zirvesi" puan durumu sorusu değildir (takım dizini bile yüklenmemeli)
    const s = services();
    const nato = await getReply('NATO zirvesi hakkında', { market, services: s, news: [] });
    expect(s.standings).not.toHaveBeenCalled();
    expect(nato.text).not.toContain('puan durumu');
    expect((await getReply('Özellikle dolar ne kadar', { market, services: s })).text).toContain('USD/TRY');
    expect((await getReply('Deprem yardım kampanyası başladı', { market, services: s, news: [] })).text).not.toContain('Neler yapabilirim');
  });

  it('"Süper Lig lideri" yine puan durumunu getirir', async () => {
    const s = services();
    await getReply('Süper Lig lideri kim', { services: s });
    expect(s.standings).toHaveBeenCalledWith('tur.1');
  });

  it('"kilo" bin çarpanı sayılmaz; Türkçe binlik ayracı anlaşılır', async () => {
    expect((await getReply('5 kilo gümüş kaç TL', { market })).text).toMatch(/\*\*5 Ons gümüş\*\*/);
    expect((await getReply('10.000 dolar kaç TL', { market })).text).toContain('500.000');
  });

  it('"-ta/-de" ile biten şehir adları kırpılmadan aranır', async () => {
    const s = services();
    await getReply('Isparta hava durumu', { services: s });
    expect(s.geocode).toHaveBeenNthCalledWith(1, 'Isparta');
  });
});

describe('parseLocaleNumber', () => {
  it.each([
    ['10.000', 10000],
    ['1.250.000', 1250000],
    ['1.250,50', 1250.5],
    ['1,250.50', 1250.5],
    ['12,5', 12.5],
    ['1.5', 1.5],
    ['0.001', 0.001],
    ['1000', 1000],
    ['', null],
    ['1.2.3', null],
  ])('%s -> %s', (input, expected) => {
    expect(parseLocaleNumber(input)).toBe(expected);
  });
});

describe('Clickbait Kalkanı kısaltmaları bozmaz', () => {
  it('başlık içindeki büyük harfli kısaltmalar korunur', () => {
    expect(cleanTitle('NVIDIA hisseleri rekor kırdı')).toBe('NVIDIA hisseleri rekor kırdı');
    expect(cleanTitle('TÜBİTAK ve ASELSAN ortak proje açıkladı')).toBe('TÜBİTAK ve ASELSAN ortak proje açıkladı');
    expect(cleanTitle('TFF PFDK kararlarını açıkladı')).toBe('TFF PFDK kararlarını açıkladı');
  });
});

describe('containsWord (stok görsel anahtar kelimeleri)', () => {
  it.each([
    ['Aile destek paketi', 'ai', false],
    ['Ramazan ayı başladı', 'ram', false],
    ['Ünlü oyuncu açıklama yaptı', 'oyun', false],
    ['Yeni oyunlar duyuruldu', 'oyun', true],
    ["AI'ın geleceği", 'ai', true],
    ['Telefonda yeni özellik', 'telefon', true],
  ])('%s / %s -> %s', (text, word, expected) => {
    expect(containsWord(normalizeTr(text), word)).toBe(expected);
  });
});

describe('piyasa değişimleri', () => {
  it('bilinmeyen değişim 0% olarak gösterilmez', () => {
    expect(market.quoteMap.XAGUSD.change).toBeNull();
    expect(market.quoteMap.GAUTRY.change).toBeNull(); // altın değişimi bilinmiyor
    expect(market.quoteMap.USDTRY.change).toBeCloseTo(1);
  });
});
