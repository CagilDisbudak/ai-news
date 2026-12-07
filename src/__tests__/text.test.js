import { describe, expect, it } from 'vitest';
import { containsWord, decodeEntities, hashString, normalizeTr, splitSentences, stripHtml, truncate } from '../utils/text';

describe('normalizeTr', () => {
  it('Türkçe büyük/küçük harf ve aksanları eşitler', () => {
    expect(normalizeTr('İSTANBUL')).toBe('istanbul');
    expect(normalizeTr('Işık Çağrı Şükrü Öğün')).toBe('isik cagri sukru ogun');
    expect(normalizeTr("Galatasaray'ın")).toBe('galatasaray ın'.replace('ı', 'i'));
  });
});

describe('containsWord', () => {
  it('kelime başında eşleşir, kelime ortasında eşleşmez', () => {
    expect(containsWord(normalizeTr('Yeni program yayında'), 'ram')).toBe(false);
    expect(containsWord(normalizeTr('RAM fiyatları düştü'), 'ram')).toBe(true);
    expect(containsWord(normalizeTr('Bayram tatili'), 'ai')).toBe(false);
    expect(containsWord(normalizeTr('AI destekli asistan'), 'ai')).toBe(true);
  });
});

describe('stripHtml', () => {
  it('etiketleri kaldırır ve boşlukları sadeleştirir', () => {
    expect(stripHtml('<p>Merhaba   <b>dünya</b></p>')).toBe('Merhaba dünya');
  });

  it('zararlı kodu çalıştırmaz (DOMParser inert belge kullanır)', () => {
    window.__xss = false;
    const text = stripHtml('<img src="x" onerror="window.__xss = true"><script>window.__xss = true</script>Metin');
    expect(text).toBe('Metin');
    expect(window.__xss).toBe(false);
  });
});

describe('decodeEntities', () => {
  it('sayısal ve isimli varlıkları çözer', () => {
    expect(decodeEntities('Tom &amp; Jerry &#8217; &quot;x&quot; &#x27;')).toBe('Tom & Jerry ’ "x" \'');
  });
});

describe('splitSentences', () => {
  it('"1. Lig" gibi sıra sayılarında cümleyi bölmez', () => {
    expect(splitSentences("Bursaspor, 1. Lig'de liderliğini sürdürüyor. Takım 4-1 kazandı.")).toEqual([
      "Bursaspor, 1. Lig'de liderliğini sürdürüyor.",
      'Takım 4-1 kazandı.',
    ]);
  });
  it('ondalık sayılarda ve kısaltmalarda bölmez', () => {
    const s = splitSentences('Dolar 34.5 TL oldu. Prof. Dr. Ahmet açıklama yaptı. Piyasa sakin!');
    expect(s).toEqual(['Dolar 34.5 TL oldu.', 'Prof. Dr. Ahmet açıklama yaptı.', 'Piyasa sakin!']);
  });
});

describe('hashString / truncate', () => {
  it('kararlı ve farklı girdilere farklı hash üretir', () => {
    expect(hashString('https://a.com/1')).toBe(hashString('https://a.com/1'));
    expect(hashString('https://a.com/1')).not.toBe(hashString('https://a.com/2'));
  });
  it('kelime ortasından kesmez', () => {
    expect(truncate('bir iki üç dört beş altı', 14)).toBe('bir iki üç…');
  });
});
