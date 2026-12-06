import { describe, expect, it } from 'vitest';
import {
  analyzeSentiment, cleanTitle, detectLanguage, extractImage, extractTags, findRelated, mergeAndSort, normalizeItem, parseFeedDate, searchNews,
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
