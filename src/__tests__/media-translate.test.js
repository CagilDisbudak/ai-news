import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseFeedXml } from '../services/feedParser';
import { detectLanguage, extractVideo, normalizeItem } from '../utils/news';
import { extractVideos } from '../services/articleService';

afterEach(() => vi.unstubAllGlobals());

const RSS = `<?xml version="1.0"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:media="http://search.yahoo.com/mrss/" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel><title>Tagesschau</title>
<item>
  <title>Seeleute im Persischen Golf: Keine Aussicht auf Heimkehr</title>
  <link>https://www.tagesschau.de/ausland/a-100.html</link>
  <guid>abc</guid>
  <pubDate>Sun, 06 Dec 2026 13:00:40 +0100</pubDate>
  <dc:creator>Max Muster</dc:creator>
  <description>Tausende Seeleute sitzen auf Schiffen fest.</description>
  <content:encoded><![CDATA[<p>Die Lage ist für die Seeleute und ihre Familien sehr schwierig.</p>]]></content:encoded>
  <enclosure url="https://img.example/a.jpg" type="image/jpeg"/>
</item></channel></rss>`;

const ATOM = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
<entry>
  <id>yt:video:dQw4w9WgXcQ</id>
  <yt:videoId>dQw4w9WgXcQ</yt:videoId>
  <title>Gündem özeti</title>
  <link rel="alternate" href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"/>
  <published>2026-12-06T10:00:00+00:00</published>
  <media:group><media:description>Günün öne çıkan gelişmeleri.</media:description><media:thumbnail url="https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"/></media:group>
</entry></feed>`;

describe('parseFeedXml', () => {
  it('RSS 2.0 öğelerini rss2json biçimine çevirir', () => {
    const [item] = parseFeedXml(RSS);
    expect(item.title).toContain('Seeleute');
    expect(item.author).toBe('Max Muster');
    expect(item.content).toContain('<p>Die Lage');
    expect(item.enclosure).toEqual({ link: 'https://img.example/a.jpg', type: 'image/jpeg' });
    const n = normalizeItem(item, { category: 'dünya', sourceName: 'Tagesschau', lang: 'de' });
    expect(n.lang).toBe('de');
    expect(new Date(n.publishedAt).toISOString()).toBe('2026-12-06T12:00:40.000Z');
    expect(n.image).toBe('https://img.example/a.jpg');
  });

  it('YouTube Atom kayıtlarını video olarak tanır', () => {
    const [entry] = parseFeedXml(ATOM);
    expect(entry.videoId).toBe('dQw4w9WgXcQ');
    expect(entry.description).toBe('Günün öne çıkan gelişmeleri.');
    const n = normalizeItem(entry, { category: 'video', sourceName: 'DW Türkçe', lang: 'tr' });
    expect(n.video).toEqual({ provider: 'youtube', id: 'dQw4w9WgXcQ' });
    expect(n.image).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  });

  it('bozuk XML hata verir', () => {
    expect(() => parseFeedXml('<rss><item>')).toThrow();
  });
});

describe('video ve dil tespiti', () => {
  it('YouTube bağlantısı, gömülü iframe ve video dosyası', () => {
    expect(extractVideo({ link: 'https://youtu.be/abcdefghijk' })).toEqual({ provider: 'youtube', id: 'abcdefghijk' });
    expect(extractVideo({ content: '<iframe src="https://www.youtube.com/embed/abcdefghijk?x=1"></iframe>' }).id).toBe('abcdefghijk');
    expect(extractVideo({ enclosure: { link: 'http://cdn.x/v.mp4', type: 'video/mp4' } })).toEqual({ provider: 'file', url: 'https://cdn.x/v.mp4', type: 'video/mp4' });
    expect(extractVideo({ enclosure: { link: 'https://cdn.x/a.jpg', type: 'image/jpeg' } })).toBeNull();
  });

  it('Almancayı tanır', () => {
    expect(detectLanguage('Die Bundesregierung hat am Mittwoch ein neues Gesetz für den Klimaschutz beschlossen und es wird bald gelten')).toBe('de');
    expect(detectLanguage('The government has approved a new law and it will take effect in the spring')).toBe('en');
    expect(detectLanguage('Hükümet bu hafta yeni bir yasa için çalışma başlattı ve süreç devam ediyor')).toBe('tr');
  });

  it('okuma modunda sayfadaki videoları bulur (og:video, YouTube, HLS)', () => {
    const raw = `<html><head><meta property="og:video" content="https://www.youtube.com/embed/zzzzzzzzzzz"></head>
      <body><div data-src="https:\\/\\/cdn.tv\\/video\\/playlist.m3u8?st=a\\u0026e=1"></div></body></html>`;
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    const videos = extractVideos(raw, doc);
    expect(videos[0]).toEqual({ provider: 'youtube', id: 'zzzzzzzzzzz' });
  });
});

describe('translateTexts', () => {
  it('toplu çevirir, sırayı korur, önbelleğe alır', async () => {
    globalThis.localStorage?.clear?.();
    const { translateTexts } = await import('../services/translateService');
    const fetchMock = vi.fn(async (_url, init) => {
      const qs = new URLSearchParams(init.body).getAll('q');
      return new Response(JSON.stringify(qs.map((q) => [`TR:${q}`, 'de'])), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const out = await translateTexts(['Hallo Welt', '', 'Guten Morgen']);
    expect(out).toEqual(['TR:Hallo Welt', '', 'TR:Guten Morgen']);
    expect(fetchMock).toHaveBeenCalledTimes(1); // tek istek
    await translateTexts(['Hallo Welt']);
    expect(fetchMock).toHaveBeenCalledTimes(1); // önbellekten
  });

  it('uzun metni cümle sınırlarından bölüp birleştirir', async () => {
    const { splitForTranslation } = await import('../services/translateService');
    const long = Array.from({ length: 80 }, (_, i) => `Das ist der Satz Nummer ${i} in diesem langen Text.`).join(' ');
    const pieces = splitForTranslation(long, 500);
    expect(pieces.length).toBeGreaterThan(5);
    expect(pieces.every((p) => p.length <= 500)).toBe(true);
    expect(pieces.join(' ')).toBe(long);
  });

  it('HTML çevirisinde yapı ve görseller korunur', async () => {
    const { translateHtml } = await import('../services/translateService');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => {
        const qs = new URLSearchParams(init.body).getAll('q');
        return new Response(JSON.stringify(qs.map((q) => `TR(${q})`)), { status: 200 });
      })
    );
    const html = await translateHtml('<h2>Titel</h2><p>Erster Absatz.</p><figure><img src="https://x/a.jpg"><figcaption>Bild</figcaption></figure><ul><li>Punkt</li></ul>', { from: 'de' });
    expect(html).toContain('<h2>TR(Titel)</h2>');
    expect(html).toContain('<p>TR(Erster Absatz.)</p>');
    expect(html).toContain('<img src="https://x/a.jpg">');
    expect(html).toContain('<figcaption>TR(Bild)</figcaption>');
    expect(html).toContain('<li>TR(Punkt)</li>');
  });
});

describe('translateHtml düz metin', () => {
  it('etiketsiz metni paragrafa sarıp çevirir', async () => {
    const { translateHtml } = await import('../services/translateService');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => new Response(JSON.stringify(new URLSearchParams(init.body).getAll('q').map((q) => `TR(${q})`)), { status: 200 }))
    );
    const html = await translateHtml('Nach der Freistellung von <b>Thomas Wörle</b> hat Münster reagiert.', { from: 'de' });
    expect(html).toBe('<p>TR(Nach der Freistellung von Thomas Wörle hat Münster reagiert.)</p>');
  });
});
