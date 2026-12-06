// Haber kaynakları. `lang` Türkçe dışındaki kaynaklarda otomatik çeviriyi açar.
// Önce rss2json denenir; başarısız olursa ham RSS/Atom okuyucu vekil (Jina) üzerinden
// alınıp tarayıcıda ayrıştırılır (bkz. services/feedParser.js).
export const FEEDS = [
  { url: 'https://www.ntv.com.tr/gundem.rss', category: 'gündem', sourceName: 'NTV', lang: 'tr' },
  { url: 'https://www.bbc.co.uk/turkce/index.xml', category: 'dünya', sourceName: 'BBC Türkçe', lang: 'tr' },
  { url: 'https://www.bloomberght.com/rss', category: 'ekonomi', sourceName: 'Bloomberg HT', lang: 'tr' },
  { url: 'https://webrazzi.com/feed', category: 'teknoloji', sourceName: 'Webrazzi', lang: 'tr' },
  { url: 'https://shiftdelete.net/feed', category: 'teknoloji', sourceName: 'ShiftDelete', lang: 'tr' },
  { url: 'https://www.donanimhaber.com/rss/tum/', category: 'donanım', sourceName: 'Donanım Haber', lang: 'tr' },
  { url: 'https://ajansspor.com/rss', category: 'spor', sourceName: 'Ajansspor', lang: 'tr' },
  { url: 'https://www.aspor.com.tr/rss/anasayfa.xml', category: 'spor', sourceName: 'ASpor', lang: 'tr' },
  { url: 'https://www.sporx.com/_xml/rss.php', category: 'spor', sourceName: 'Sporx', lang: 'tr' },
  { url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss', category: 'bilim', sourceName: 'NASA', lang: 'en' },
  { url: 'https://uzmancoin.com/feed/', category: 'kripto', sourceName: 'UzmanCoin', lang: 'tr' },

  // Almanca kaynaklar (otomatik Türkçe çeviri)
  { url: 'https://www.tagesschau.de/xml/rss2/', category: 'dünya', sourceName: 'Tagesschau', lang: 'de', country: 'DE' },
  { url: 'https://rss.dw.com/xml/rss-de-all', category: 'dünya', sourceName: 'Deutsche Welle', lang: 'de', country: 'DE' },
  { url: 'https://www.spiegel.de/schlagzeilen/index.rss', category: 'dünya', sourceName: 'Der Spiegel', lang: 'de', country: 'DE' },
  { url: 'https://www.heise.de/rss/heise-atom.xml', category: 'teknoloji', sourceName: 'heise online', lang: 'de', country: 'DE' },
  { url: 'https://newsfeed.kicker.de/news/aktuell', category: 'spor', sourceName: 'kicker', lang: 'de', country: 'DE' },

  // Video haber kanalları (YouTube)
  { url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCpi_jv70749NkAmkdugyiPQ', category: 'video', sourceName: 'DW Türkçe', lang: 'tr' },
  { url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UC7nLr-rPOKYhRE4wRZoLxkg', category: 'video', sourceName: 'Euronews Türkçe', lang: 'tr' },
  { url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCBgTP2LOFVPmq15W-RH-WXA', category: 'video', sourceName: 'TRT Haber', lang: 'tr' },
];

// Ham feed'den alınan en fazla haber (bazı feed'ler 100+ haber döndürüyor)
export const MAX_ITEMS_PER_FEED = 15;

export const LANGUAGE_LABELS = { tr: 'Türkçe', en: 'İngilizce', de: 'Almanca', fr: 'Fransızca' };

export const CATEGORIES = [
  { key: 'all', label: 'Tümü' },
  { key: 'gündem', label: 'Gündem' },
  { key: 'dünya', label: 'Dünya' },
  { key: 'ekonomi', label: 'Ekonomi' },
  { key: 'teknoloji', label: 'Teknoloji' },
  { key: 'donanım', label: 'Donanım' },
  { key: 'spor', label: 'Spor' },
  { key: 'bilim', label: 'Bilim' },
  { key: 'kripto', label: 'Kripto' },
  { key: 'video', label: 'Video' },
];

export const CATEGORY_LABELS = Object.fromEntries(
  CATEGORIES.filter((c) => c.key !== 'all').map((c) => [c.key, c.label])
);

export const categoryLabel = (key) => CATEGORY_LABELS[key] || (key ? key[0].toLocaleUpperCase('tr-TR') + key.slice(1) : 'Genel');

const unsplash = (id, w) => `https://images.unsplash.com/${id}?auto=format&fit=crop&q=80&w=${w}`;

const CATEGORY_IMAGE_IDS = {
  gündem: 'photo-1495020689067-958852a7765e',
  teknoloji: 'photo-1518770660439-4636190af475',
  ekonomi: 'photo-1611974789855-9c2a0a7236a3',
  dünya: 'photo-1526470608268-f674ce90ebd4',
  spor: 'photo-1574629810360-7efbbe195018',
  bilim: 'photo-1462331940025-496dfbfc7564',
  donanım: 'photo-1591488320449-011701bb6704',
  kripto: 'photo-1621504450181-5d356f61d307',
  video: 'photo-1495020689067-958852a7765e',
};

export const categoryImage = (category, width = 800) =>
  unsplash(CATEGORY_IMAGE_IDS[category] || CATEGORY_IMAGE_IDS['dünya'], width);

// Başlıkta geçen anahtar kelimeye göre daha isabetli stok görsel.
// Kısa kelimeler tam eşleşir ("ai" -> "aile" değil), uzunlar Türkçe eklerle (bkz. containsWord).
export const KEYWORD_IMAGES = [
  { words: ['ekran kartı', 'gpu', 'nvidia', 'rtx', 'gtx', 'radeon'], id: 'photo-1591488320449-011701bb6704' },
  { words: ['işlemci', 'cpu', 'intel', 'amd', 'ryzen', 'snapdragon'], id: 'photo-1555617766-c94804975da3' },
  { words: ['anakart', 'motherboard'], id: 'photo-1518770660439-4636190af475' },
  { words: ['ram', 'bellek', 'ddr5', 'ddr4'], id: 'photo-1541029071515-84cc54f84dc5' },
  { words: ['telefon', 'iphone', 'samsung', 'xiaomi', 'android', 'akıllı telefon'], id: 'photo-1511707171634-5f897ff02aa9' },
  { words: ['laptop', 'dizüstü', 'bilgisayar', 'macbook'], id: 'photo-1496181133206-80ce9b88a853' },
  { words: ['oyun', 'gaming', 'ps5', 'playstation', 'xbox', 'nintendo', 'steam'], id: 'photo-1542751371-adc38448a05e' },
  { words: ['yapay zeka', 'ai', 'chatgpt', 'openai', 'gemini', 'claude', 'yazılım'], id: 'photo-1677442136019-21780ecad995' },
  { words: ['otomobil', 'araba', 'togg', 'tesla', 'elektrikli araç'], id: 'photo-1593941707882-a5bba14938c7' },
  { words: ['uzay', 'nasa', 'gezegen', 'roket', 'astronot', 'artemis', 'mars'], id: 'photo-1451187580459-43490279c0fa' },
  { words: ['bitcoin', 'kripto', 'ethereum', 'btc'], id: 'photo-1621504450181-5d356f61d307' },
  { words: ['altın', 'ons'], id: 'photo-1610375461246-83df859d849d' },
  { words: ['deney', 'laboratuvar', 'bilim insan'], id: 'photo-1532094349884-543bc11b234d' },
];

export const keywordImage = (id, width = 800) => unsplash(id, width);
