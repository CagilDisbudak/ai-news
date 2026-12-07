import { describe, expect, it } from 'vitest';
import { digestArticle, headlineAnswer, summarize, trendingTopics } from '../utils/summarize';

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

describe('headlineAnswer (clickbait başlığın cevabı)', () => {
  it('"ne kadar?" başlığında rakamı veren cümleyi seçer, oyalayan girişi atlar', () => {
    const text = [
      'Milyonlarca emeklinin merakla beklediği bayram ikramiyesi için geri sayım sürüyor.',
      'Peki emekliler bayram ikramiyesi olarak ne kadar alacak?',
      'Çalışma ve Sosyal Güvenlik Bakanı yaptığı açıklamada, bayram ikramiyesinin 4 bin liradan 5 bin liraya yükseltildiğini açıkladı.',
      'Ödemelerin bayramdan önce hesaplara yatırılması bekleniyor.',
      'İşte detaylar...',
    ].join(' ');
    const a = headlineAnswer(text, { title: 'Emekliye bayram ikramiyesi ne kadar olacak? Rakam belli oldu' });
    expect(a.teaser).toBe(true);
    expect(a.text).toContain('5 bin liraya');
  });

  it('"bakın kim" başlığında ismi veren cümleyi seçer', () => {
    const text = [
      'Sarı-lacivertlilerde teknik direktörlük koltuğu için beklenen karar çıktı.',
      'Taraftarlar uzun süredir bu haberi bekliyordu.',
      'Kulüp, İtalyan teknik adam Marco Rossi ile 2 yıllık sözleşme imzaladığını KAP’a bildirdi.',
      'Rossi yarın akşam İstanbul’a gelecek.',
    ].join(' ');
    expect(headlineAnswer(text, { title: 'Fenerbahçe’nin yeni hocası belli oldu! Bakın kim geliyor' }).text).toContain('Marco Rossi');
  });

  it('"nedeni ortaya çıktı" başlığında sebebi veren cümleyi seçer', () => {
    const text = [
      'Türkiye’nin en büyük market zincirlerinden biri dikkat çeken bir karar aldı.',
      'Sosyal medyada gündem olan karar sonrası müşteriler şaşkınlık yaşadı.',
      'Şirket, bazı ton balığı ürünlerini Tarım ve Orman Bakanlığı denetimlerinde etiket hatası tespit edilmesi nedeniyle raflardan kaldırdığını duyurdu.',
      'Ürünlerin bedelleri iade edilecek.',
    ].join(' ');
    expect(headlineAnswer(text, { title: 'Ünlü market zinciri o ürünleri raflardan kaldırdı! Nedeni ortaya çıktı' }).text).toContain('etiket hatası');
  });

  it('video açıklamasındaki selamlama ve "abone olun" cümlelerini atlar', () => {
    const text = [
      'Arkadaşlar herkese merhaba, bugün sizlerle çok merak edilen bir aracı inceliyoruz.',
      'Videoyu beğenmeyi ve kanala abone olmayı unutmayın.',
      'Togg T10F’nin Türkiye satış fiyatı 1 milyon 850 bin TL’den başlıyor.',
      'Aracın menzili 600 kilometreye kadar çıkıyor.',
    ].join(' ');
    expect(headlineAnswer(text, { title: 'Togg T10F fiyatı ne kadar?' }).text).toContain('1 milyon 850 bin');
  });

  it('cevabı iki noktadan sonra veren merak cümleciğini kırpar', () => {
    const text = 'Milyonlarca çalışanın merakla beklediği soru yanıt buldu: Bakan Işıkhan, temmuz ayında asgari ücrete ara zam yapılmayacağını açıkladı. Açıklama sendikalardan tepki aldı.';
    const a = headlineAnswer(text, { title: 'Asgari ücrete ara zam var mı? Bakan açıkladı' });
    expect(a.text.startsWith('Bakan Işıkhan')).toBe(true);
  });

  it('klasik haberde ilk cümleyi korur', () => {
    const a = headlineAnswer(article, { title: 'Merkez Bankası faizi sabit tuttu' });
    expect(a.teaser).toBe(false);
    expect(a.text).toContain('politika faizini');
  });

  it('bilgi taşımayan metinde cevap uydurmaz', () => {
    expect(summarize('Giriş Tarihi: 07 Aralık 2026 - 12:22 Son Güncelleme: 07 Aralık 2026 - 15:31. Kulüp yeni stadyum projesinin ihalesini 12 milyar liraya tamamladı. Projenin 2028 yılında bitmesi ve 52 bin seyirci kapasitesine sahip olması planlanıyor.', { count: 3 }).join(' ')).not.toContain('Giriş Tarihi');
    expect(headlineAnswer('Peki bu işin aslı ne? Detaylar haberimizde sizleri bekliyor. Yorumlarınızı bekliyoruz arkadaşlar!', { title: 'Bakın ne oldu' })).toBeNull();
  });
});

describe('digestArticle', () => {
  it('özet maddeleri "ne oldu?" cümlesini tekrar etmez, soru ve dolgu cümlesi içermez', () => {
    const text = [
      'Milyonlarca emeklinin merakla beklediği bayram ikramiyesi için geri sayım sürüyor.',
      'Peki emekliler bayram ikramiyesi olarak ne kadar alacak?',
      'Çalışma ve Sosyal Güvenlik Bakanı yaptığı açıklamada, bayram ikramiyesinin 4 bin liradan 5 bin liraya yükseltildiğini açıkladı.',
      'Ödemelerin bayramdan önce emeklilerin banka hesaplarına yatırılması bekleniyor.',
      'Düzenleme için kanun teklifinin önümüzdeki hafta Meclis’e sunulacağı belirtildi.',
      'Artışın bütçeye yaklaşık 18 milyar liralık ek yük getireceği hesaplanıyor.',
      'Emekli dernekleri artışı olumlu bulmakla birlikte yetersiz olduğunu savundu.',
    ].join(' ');
    const d = digestArticle(text, { title: 'Emekliye bayram ikramiyesi ne kadar olacak? Rakam belli oldu' });
    expect(d.lead).toContain('5 bin liraya');
    expect(d.points.length).toBe(3);
    expect(d.points.some((p) => p.includes('5 bin liraya'))).toBe(false);
    expect(d.points.some((p) => p.endsWith('?'))).toBe(false);
  });
});

describe('headlineAnswer: "belli oldu" tekrarı', () => {
  it('"İşte maçın hakemi" başlığında hakemi söyleyen cümleyi seçer, "hakemi belli oldu" cümlesini değil', () => {
    const text = [
      "Fenerbahçe'nin UEFA Şampiyonlar Ligi'nin 6. haftasında LASK ile deplasmanda oynayacağı karşılaşmanın hakemi belli oldu.",
      "Fenerbahçe'nin 9 Aralık Çarşamba günü Avusturya temsilcisi LASK ile deplasmanda yapacağı maçta Portekizli hakem Joao Pinheiro düdük çalacak.",
      'Karşılaşmanın dördüncü hakemi ise David Da Silva olacak.',
    ].join(' ');
    expect(headlineAnswer(text, { title: 'İşte LASK Linz-Fenerbahçe maçının hakemi' }).text).toContain('Joao Pinheiro');
  });
});

describe('headlineAnswer: soru sormayan clickbait', () => {
  it('"ortalık karıştı" başlığında olayı anlatan cümleyi seçer, alakasız skor cümlesini değil', () => {
    const text = [
      'Manisa Süper Amatör Lig B Grubu’nda Horozköy Gençlik İhtisasspor ile Turgutluspor arasındaki karşılaşma 1-1 beraberlikle sonuçlandı.',
      'Maçın son dakikalarında saha karıştı.',
      'İki takım oyuncuları arasında çıkan gerginlik artarak devam ederken, Turgutluspor’un başında ikinci maçına çıkan teknik direktör Zeynep Mestan’ın arbedede yere düştüğü görüldü.',
    ].join(' ');
    const a = headlineAnswer(text, { title: 'Zeynep Mestan’ın ikinci maçında ortalık karıştı! Bir anda yerde kaldı' });
    expect(a.text).toContain('yere düştüğü');
  });
});
