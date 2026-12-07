import { describe, expect, it } from 'vitest';
import {
  analyzeSentiment, canonicalLink, cleanTitle, detectLanguage, extractImage, extractTags, findRelated, mergeAndSort, normalizeItem, parseFeedDate, searchNews,
} from '../utils/news';

const spor = (name) => ({ category: 'spor', sourceName: name, lang: 'tr' });

describe('parseFeedDate', () => {
  it('rss2json tarihlerini UTC olarak yorumlar (eski 3 saatlik kayma hatası)', () => {
    expect(new Date(parseFeedDate('2026-12-06 08:30:00')).toISOString()).toBe('2026-12-06T08:30:00.000Z');
  });
  it('RFC 822 tarihlerini de anlar, geçersizse null döner', () => {
    expect(new Date(parseFeedDate('Sun, 06 Dec 2026 11:30:00 +0300')).toISOString()).toBe('2026-12-06T08:30:00.000Z');
    expect(parseFeedDate('dün')).toBeNull();
    expect(parseFeedDate(undefined)).toBeNull();
  });
});

describe('extractImage', () => {
  it('rss2json enclosure.link alanını kullanır (eski kod enclosure.url arıyordu)', () => {
    const img = extractImage({ enclosure: { link: 'https://cdn.site.com/a.webp', type: 'image/webp' } }, 'spor');
    expect(img).toEqual({ url: 'https://cdn.site.com/a.webp', isStock: false });
  });
  it("tek tırnaklı ve lazy-load (data-src) img etiketlerini bulur, http'yi https yapar", () => {
    const img = extractImage({ content: "<img src='data:image/gif;base64,xx' data-src='http://x.com/foto.jpg'>" }, 'teknoloji');
    expect(img.url).toBe('https://x.com/foto.jpg');
  });
  it('görsel yoksa başlığa uygun stok görsel seçer', () => {
    const img = extractImage({ title: 'Yeni NVIDIA ekran kartı tanıtıldı' }, 'teknoloji');
    expect(img.isStock).toBe(true);
    expect(img.url).toContain('photo-1591488320449');
  });
  it('"ai" anahtar kelimesi "bayram" gibi kelimelerle eşleşmez', () => {
    const img = extractImage({ title: 'Bayram tatili uzatıldı' }, 'gündem');
    expect(img.url).not.toContain('photo-1677442136019');
  });
  it('görselsiz spor haberleri tek bir kapakta toplanmaz (kicker feed\'i hiç görsel vermiyor)', () => {
    const urls = Array.from({ length: 12 }, (_, i) =>
      extractImage({ title: `Bundesliga Spieltag ${i}`, link: `https://www.kicker.de/haber-${i}/artikel` }, 'spor').url
    );
    expect(new Set(urls).size).toBeGreaterThan(4);
    // Aynı haber her yenilemede aynı görseli alır
    expect(extractImage({ title: 'Bundesliga Spieltag 3', link: 'https://www.kicker.de/haber-3/artikel' }, 'spor').url).toBe(urls[3]);
  });
  it('spor dalına uygun stok görsel seçer, Almanca başlıkta da', () => {
    const tennis = extractImage({ title: 'Zverev scheitert im Tennis-Halbfinale', link: 'a' }, 'spor');
    expect(['photo-1554068865', 'photo-1595435934249'].some((id) => tennis.url.includes(id))).toBe(true);
    const golf = extractImage({ title: 'Woods gibt Golf-Comeback', link: 'b' }, 'spor');
    expect(['photo-1535131749006', 'photo-1587174486073'].some((id) => golf.url.includes(id))).toBe(true);
  });
  it('mergeAndSort, aynı kategorideki görselsiz haberlere ard arda aynı stok kapağı vermez', () => {
    const feed = { category: 'spor', sourceName: 'kicker', lang: 'de' };
    const items = Array.from({ length: 9 }, (_, i) =>
      normalizeItem({ title: `Spielbericht Nummer ${i}`, link: `https://www.kicker.de/x-${i}`, pubDate: `2026-12-06 0${i}:00:00` }, feed)
    );
    const covers = mergeAndSort(items).map((it) => it.image);
    expect(new Set(covers).size).toBe(9);
  });
  it('spor anahtar kelimeleri başka kategorilerde devreye girmez ("VW Golf")', () => {
    const img = extractImage({ title: 'Yeni VW Golf elektrikli versiyonuyla geliyor', link: 'c' }, 'teknoloji');
    expect(img.url).not.toContain('photo-1535131749006');
    expect(img.url).not.toContain('photo-1587174486073');
  });
});

describe('normalizeItem', () => {
  const raw = (i, link) => ({ title: `Haber ${i}`, link, pubDate: '2026-12-06 08:30:00', description: '<p>Açıklama</p>' });

  it('aynı kategorideki farklı kaynaklar için çakışmayan ID üretir (eski "spor-0" hatası)', () => {
    const a = normalizeItem(raw(0, 'https://ajansspor.com/haber/1'), spor('Ajansspor'));
    const b = normalizeItem(raw(0, 'https://aspor.com.tr/haber/1'), spor('ASpor'));
    expect(a.id).not.toBe(b.id);
  });

  it('ID haberin bağlantısından türetilir: yenilemeden sonra aynı haber aynı ID ile kalır', () => {
    const first = normalizeItem(raw(0, 'https://ajansspor.com/haber/1?utm=x'), spor('Ajansspor'));
    const again = normalizeItem(raw(5, 'https://www.ajansspor.com/haber/1'), spor('Ajansspor'));
    expect(first.id).toBe(again.id);
  });

  it('gelecekteki tarihleri şimdiye sabitler', () => {
    const now = Date.UTC(2026, 11, 6, 8, 0, 0);
    const item = normalizeItem({ ...raw(0, 'https://x.com/1'), pubDate: '2026-12-06 12:00:00' }, spor('X'), now);
    expect(item.publishedAt).toBe(now);
  });
});

describe('mergeAndSort / searchNews', () => {
  const items = [
    { id: '1', title: 'İstanbul’da yağmur', publishedAt: 1, searchText: 'istanbul da yagmur' },
    { id: '2', title: 'Bitcoin rekor kırdı', publishedAt: 3, searchText: 'bitcoin rekor kirdi' },
    { id: '1', title: 'İstanbul’da yağmur', publishedAt: 1, searchText: 'istanbul da yagmur' },
    { id: '3', title: 'Bitcoin rekor kırdı', publishedAt: 2, searchText: 'bitcoin rekor kirdi' },
  ];
  it('kopyaları ayıklar ve yeniden eskiye sıralar', () => {
    expect(mergeAndSort(items).map((i) => i.id)).toEqual(['2', '1']);
  });
  it('Türkçe karakter ve büyük/küçük harf duyarsız arar', () => {
    expect(searchNews(items, 'İSTANBUL').length).toBe(2);
    expect(searchNews(items, 'kırdı bitcoin').length).toBe(2);
    expect(searchNews(items, 'img')).toEqual([]);
  });
});

describe('cleanTitle (Clickbait Kalkanı)', () => {
  it('abartılı kalıpları temizler', () => {
    expect(cleanTitle('SON DAKİKA: Merkez Bankası faiz kararını açıkladı! İşte detaylar')).toBe('Merkez Bankası faiz kararını açıkladı.');
    expect(cleanTitle('Görenler şaşkına döndü! Dev köprü tamamlandı')).toBe('Dev köprü tamamlandı');
  });
  it('anlamlı kelimeleri bozmaz', () => {
    expect(cleanTitle('Dikkat çeken açıklama: Yeni yasa onaylandı')).toBe('Dikkat çeken açıklama: Yeni yasa onaylandı');
  });
  it('tamamen büyük harfli başlıkları normal yazıma çevirir', () => {
    expect(cleanTitle('GALATASARAY DERBİDE KAZANDI')).toBe('Galatasaray derbide kazandı');
  });
});

describe('analyzeSentiment / extractTags / detectLanguage', () => {
  it('duygu tonunu bulur', () => {
    expect(analyzeSentiment('Milli sporcu dünya şampiyonu oldu, altın madalya kazandı').key).toBe('positive');
    expect(analyzeSentiment('Fabrikada yangın: 3 kişi yaralı').key).toBe('negative');
    expect(analyzeSentiment('Hatay’da yeni park açıldı').key).toBe('neutral');
    // "kaza" kökü "kazandı"yla, "zam" kökü "zaman"la eşleşmemeli
    expect(analyzeSentiment('Takım deplasmanda kazandı', 'Uzun zaman sonra gelen galibiyet').key).toBe('positive');
    expect(analyzeSentiment('Zincirleme kazada 2 kişi yaralandı').key).toBe('negative');
    expect(analyzeSentiment('Turkcell yeni sponsor oldu', 'Kulüp zaman kaybetmeden açıklama yaptı, selamladı').key).toBe('neutral');
    // "oldu" (aksansız) "öldü" sayılmamalı; "olumlu" "ölüm" sayılmamalı
    expect(analyzeSentiment('Görüşmeler olumlu geçti, anlaşma sağlandı oldu').key).not.toBe('negative');
    expect(analyzeSentiment('Kazada 1 kişi öldü').key).toBe('negative');
  });
  it('varlıkları etiketler', () => {
    expect(extractTags("Galatasaray'ın yıldızı açıklama yaptı", 'Bitcoin piyasası')).toEqual(['Galatasaray', 'Bitcoin']);
    expect(extractTags('Emre Sakçı altın madalya kazandı', 'Yüzücü altın madalya aldı, 2 milyon euro prim')).toEqual([]);
    expect(extractTags('Gram altın rekor kırdı')).toEqual(['Altın']);
  });
  it('dili tespit eder', () => {
    expect(detectLanguage('NASA and its partners are preparing the Artemis mission for the launch')).toBe('en');
    expect(detectLanguage('Bakanlık bu konuda yeni bir açıklama yaptı ve süreç devam ediyor')).toBe('tr');
  });
});

describe('findRelated', () => {
  it('ortak etiket ve kelimeye göre ilgili haber bulur', () => {
    const base = { id: 'a', title: 'Galatasaray transfer bombası', category: 'spor', tags: ['Galatasaray'] };
    const items = [
      base,
      { id: 'b', title: 'Galatasaray transfer için görüşmelere başladı', category: 'spor', tags: ['Galatasaray'], publishedAt: 1 },
      { id: 'c', title: 'Dolar yükseldi', category: 'ekonomi', tags: ['Dolar'], publishedAt: 2 },
    ];
    expect(findRelated(items, base).map((i) => i.id)).toEqual(['b']);
  });
});

describe('canonicalLink', () => {
  it('YouTube videolarını ayırt eder (eski hata: tüm watch?v= videoları tek kimliğe iniyordu)', () => {
    expect(canonicalLink('https://www.youtube.com/watch?v=aaa')).not.toBe(canonicalLink('https://www.youtube.com/watch?v=bbb'));
  });
  it('takip parametrelerini ve parçayı atar, aynı haberi birleştirir', () => {
    const a = canonicalLink('https://www.sporx.com/haber-SXHBQ1?utm_source=icerikPaylas');
    expect(a).toBe('sporx.com/haber-sxhbq1');
    expect(canonicalLink('https://www.kicker.de/x-1/artikel#omrss')).toBe('kicker.de/x-1/artikel');
    expect(canonicalLink('http://site.com/a/?id=5&utm_medium=rss')).toBe(canonicalLink('https://www.site.com/a?id=5'));
  });
  it('farklı kanalların videoları birleştirmede kaybolmaz', () => {
    const feed = { category: 'otomotiv', sourceName: 'Kanal', lang: 'tr' };
    const items = ['a1', 'b2', 'c3'].map((v, i) =>
      normalizeItem({ title: `Video ${i}`, link: `https://www.youtube.com/watch?v=${v}`, pubDate: '2026-12-06 08:30:00' }, feed)
    );
    expect(mergeAndSort(items)).toHaveLength(3);
  });
});
