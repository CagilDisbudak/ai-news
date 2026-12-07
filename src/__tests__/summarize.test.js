import { describe, expect, it } from 'vitest';
import { summarize, trendingTopics } from '../utils/summarize';

const article = [
  'Merkez Bankası bugün politika faizini yüzde 40 seviyesinde sabit tuttu.',
  'Karar, piyasa beklentileriyle uyumlu olarak açıklandı.',
  'Hava bugün İstanbul’da parçalı bulutlu geçti ve öğleden sonra hafif rüzgar esti.',
  'Banka, enflasyondaki düşüş eğilimi belirginleşene kadar sıkı para politikasının süreceğini vurguladı.',
  'Ekonomistler, faiz indiriminin ilk çeyrekte gündeme gelebileceğini düşünüyor.',
  'Toplantı metninde enflasyon beklentilerindeki iyileşmeye dikkat çekildi ve faiz patikasının veriye bağlı olacağı belirtildi.',
].join(' ');

describe('summarize', () => {
  it('istenen sayıda cümleyi metindeki sırasıyla döner ve alakasız cümleyi elemeye çalışır', () => {
    const points = summarize(article, { title: 'Merkez Bankası faizi sabit tuttu', count: 3 });
    expect(points).toHaveLength(3);
    expect(points[0]).toContain('politika faizini');
    expect(points.join(' ')).not.toContain('parçalı bulutlu');
    const order = points.map((p) => article.indexOf(p.replace(/…$/, '')));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('kısa metinde olduğu gibi döner', () => {
    expect(summarize('Tek ve yeterince uzun bir cümle burada yer alıyor efendim.', { count: 3 })).toHaveLength(1);
  });
});

describe('trendingTopics', () => {
  it('başlıklarda sık geçen özel isimleri öne çıkarır', () => {
    const items = [
      { title: "Son dakika: Arda Güler'den müthiş gol" },
      { title: 'Real Madrid kazandı, Arda Güler yıldızlaştı' },
      { title: 'Arda Güler için dev teklif' },
      { title: 'Dolar güne yükselişle başladı' },
    ];
    const topics = trendingTopics(items, 3);
    expect(topics[0].label).toBe('Arda Güler');
  });
});

describe('trendingTopics: kaynak adları', () => {
  it('başlıktaki kanal adı ve alan adı gündem konusu sayılmaz', () => {
    const items = [1, 2, 3].map((i) => ({ title: `Yeni Dacia Striker incelemesi ${i} | OTOPARK.com`, sourceName: 'OTOPARK.com' }));
    const keys = trendingTopics(items).map((t) => (t.label || t).toString().toLocaleLowerCase('tr-TR'));
    expect(keys).not.toContain('otopark');
    expect(keys).not.toContain('com');
    expect(keys).toContain('dacia striker');
  });
});
