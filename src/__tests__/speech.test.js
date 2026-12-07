import { describe, expect, it } from 'vitest';
import { buildSpeechSegments, isHighQualityVoice, normalizeForSpeech, rankVoices, voiceLabel } from '../utils/speechText';

describe('normalizeForSpeech', () => {
  it('yüzde, para birimi ve birimleri konuşma diline çevirir', () => {
    expect(normalizeForSpeech('Enflasyon %39 oldu')).toBe('Enflasyon yüzde 39 oldu');
    expect(normalizeForSpeech('Fiyatı 1.999.000 TL')).toBe('Fiyatı 1.999.000 lira');
    expect(normalizeForSpeech('Ons $3.769 seviyesinde')).toBe('Ons 3.769 dolar seviyesinde');
    expect(normalizeForSpeech('1156 bg güç ve 1500 Nm tork')).toBe('1156 beygir güç ve 1500 newtonmetre tork');
  });
  it('skor ve uzatma dakikasını okunur yapar, sezon yılına dokunmaz', () => {
    expect(normalizeForSpeech('Beşiktaş 6-2 kazandı, gol 90+3. dakikada')).toBe('Beşiktaş 6 2 kazandı, gol 90 artı 3. dakikada');
    expect(normalizeForSpeech('2025-26 sezonu')).toBe('2025-26 sezonu');
  });
  it('emoji, madde işareti ve bağlantıları atar', () => {
    expect(normalizeForSpeech('▪️Sürücüye ceza 🚗 kesildi https://x.com/a #trafik')).toBe('Sürücüye ceza kesildi trafik');
  });
  it('BÜYÜK HARFLİ başlıkları harf harf okutmaz, kısaltmaları korur', () => {
    expect(normalizeForSpeech('SON DAKİKA: ABD ve TBMM')).toBe('Son Dakika: ABD ve TBMM');
  });
  it('Türkçe dışı metinde Türkçe birim çevirisi yapmaz', () => {
    expect(normalizeForSpeech('Inflation 5%', 'en-US')).toBe('Inflation 5%');
  });
});

describe('buildSpeechSegments', () => {
  it('ara başlıklar sonraki cümleye yapışmaz (nokta eklenir)', () => {
    const segs = buildSpeechSegments(['Fabio Miretti’nin gecesi', 'Maçın adamı oldu.']);
    expect(segs.map((s) => s.text)).toEqual(['Fabio Miretti’nin gecesi.', 'Maçın adamı oldu.']);
    expect(segs.map((s) => s.block)).toEqual([0, 1]);
  });
  it('uzun cümleyi virgülü koruyarak, sınırı aşmadan böler', () => {
    const long = Array.from({ length: 12 }, (_, i) => `bu ${i}. bölümdeki uzun açıklama`).join(', ') + '.';
    const segs = buildSpeechSegments([long], 'tr-TR', 120);
    expect(segs.length).toBeGreaterThan(1);
    expect(segs.every((s) => s.text.length <= 168)).toBe(true);
    expect(segs[0].text.endsWith(',')).toBe(true);
  });
});

describe('rankVoices', () => {
  const v = (name, lang, localService = true) => ({ name, lang, localService, voiceURI: name });
  it('doğal/nöral sesleri kompakt sistem sesinin önüne koyar, başka dilleri eler', () => {
    const ranked = rankVoices(
      [v('Yelda', 'tr-TR'), v('Google US English', 'en-US', false), v('Microsoft Emel Online (Natural) - Turkish (Turkey)', 'tr-TR', false), v('Yelda (Enhanced)', 'tr-TR')],
      'tr-TR'
    );
    expect(ranked.map((x) => x.name)).toEqual(['Microsoft Emel Online (Natural) - Turkish (Turkey)', 'Yelda (Enhanced)', 'Yelda']);
    expect(isHighQualityVoice(ranked[0])).toBe(true);
    expect(isHighQualityVoice(ranked[2])).toBe(false);
  });
  it('Android/Chrome alt çizgili dil kodlarını tanır', () => {
    expect(rankVoices([v('Türkçe', 'tr_TR')], 'tr-TR')).toHaveLength(1);
  });
});

describe('voiceLabel', () => {
  it('ses adlarını kısa ve ayırt edilebilir yapar', () => {
    expect(voiceLabel({ name: 'Microsoft Emel Online (Natural) - Turkish (Turkey)' })).toBe('Emel (doğal)');
    expect(voiceLabel({ name: 'Yelda (Enhanced)' })).toBe('Yelda (gelişmiş)');
    expect(voiceLabel({ name: 'Yelda' })).toBe('Yelda');
  });
});
