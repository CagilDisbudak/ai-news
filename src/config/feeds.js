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
  { url: 'https://www.koinbulteni.com/feed', category: 'kripto', sourceName: 'Koin Bülteni', lang: 'tr' },
  { url: 'https://www.coinkolik.com/feed/', category: 'kripto', sourceName: 'Coinkolik', lang: 'tr' },

  // Otomotiv: haber siteleri + YouTube kanalları (videolar kartta oynatılır)
  { url: 'https://tr.motor1.com/rss/news/all/', category: 'otomotiv', sourceName: 'Motor1 Türkiye', lang: 'tr' },
  { url: 'https://www.otoaktuel.com.tr/rss', category: 'otomotiv', sourceName: 'Otoaktüel', lang: 'tr' },
  { url: 'https://www.ntv.com.tr/otomobil.rss', category: 'otomotiv', sourceName: 'NTV Otomobil', lang: 'tr' },
  { url: 'https://www.sozcu.com.tr/feeds-rss-category-otomotiv', category: 'otomotiv', sourceName: 'Sözcü Otomotiv', lang: 'tr' },
  { url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCrVNGRw7QCtmAWtg2t7hrjg', category: 'otomotiv', sourceName: 'Doğan Kabak', lang: 'tr' },
  { url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCIqHQIw_T5YP5EKxKfUQ8pQ', category: 'otomotiv', sourceName: 'Motor1 Türkiye TV', lang: 'tr' },
  { url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCGoi3UGQQUd5sEndnoDmC6Q', category: 'otomotiv', sourceName: 'OTOPARK.com', lang: 'tr' },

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
  { key: 'otomotiv', label: 'Otomotiv' },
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

const BITCOIN_IMAGE_IDS = [
  'photo-1621504450181-5d356f61d307',
  'photo-1518546305927-5a555bb7020d',
  'photo-1516245834210-c4c142787335',
  'photo-1609554496796-c345a5335ceb',
  'photo-1622630998477-20aa696ecb05',
  'photo-1631603090989-93f9ef6f9d80',
  'photo-1641580529558-a96cf6efbc72',
  'photo-1634704784915-aacf363b021f',
];
const CAR_IMAGE_IDS = [
  'photo-1503376780353-7e6692767b70',
  'photo-1494976388531-d1058494cdd8',
  'photo-1492144534655-ae79c964c9d7',
  'photo-1485291571150-772bcfc10da5',
  'photo-1511919884226-fd3cad34687c',
  'photo-1525609004556-c46c7d6cf023',
  'photo-1542362567-b07e54358753',
  'photo-1552519507-da3b142c6e3d',
  'photo-1580273916550-e323be2ae537',
  'photo-1617788138017-80ad40651399',
];

// Bir kategori tek görsel ya da görsel havuzu olabilir. Havuzda, görseli olmayan her
// haber kendi bağlantısının hash'ine göre sabit bir görsel alır: aynı kaynaktan gelen
// görselsiz haberler (ör. kicker feed'i hiç görsel vermiyor) yan yana aynı kapağı göstermez.
const CATEGORY_IMAGE_IDS = {
  gündem: 'photo-1495020689067-958852a7765e',
  teknoloji: 'photo-1518770660439-4636190af475',
  ekonomi: 'photo-1611974789855-9c2a0a7236a3',
  dünya: 'photo-1526470608268-f674ce90ebd4',
  spor: [
    'photo-1574629810360-7efbbe195018',
    'photo-1431324155629-1a6deb1dec8d',
    'photo-1489944440615-453fc2b6a9a9',
    'photo-1517466787929-bc90951d0974',
    'photo-1518091043644-c1d4457512c6',
    'photo-1522778119026-d647f0596c20',
    'photo-1551958219-acbc608c6377',
    'photo-1560272564-c83b66b1ad12',
    'photo-1579952363873-27f3bade9f55',
  ],
  bilim: 'photo-1462331940025-496dfbfc7564',
  donanım: 'photo-1591488320449-011701bb6704',
  kripto: [...BITCOIN_IMAGE_IDS, 'photo-1640340434855-6084b1f4901c', 'photo-1621761191319-c6fb62004040', 'photo-1639762681485-074b7f938ba0', 'photo-1642104704074-907c0698cbd9'],
  otomotiv: CAR_IMAGE_IDS,
  video: 'photo-1495020689067-958852a7765e',
};

/** Tek görsel ya da havuzdan `seed`e göre kararlı seçim */
export const pickImageId = (ids, seed = '') => {
  if (!Array.isArray(ids)) return ids;
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(h, 31) + seed.charCodeAt(i)) | 0;
  return ids[Math.abs(h) % ids.length];
};

export const categoryImage = (category, width = 800, seed = '') =>
  unsplash(pickImageId(CATEGORY_IMAGE_IDS[category] || CATEGORY_IMAGE_IDS['dünya'], seed), width);

/**
 * Stok görsel havuzunun URL'leri. Ad: "cat:<kategori>" ya da "kw:<KEYWORD_IMAGES sırası>".
 * Tek görselli havuzlarda tek elemanlı liste döner.
 */
export const stockPoolUrls = (name, width = 800) => {
  const [kind, key] = String(name || '').split(/:(.*)/s);
  const ids = kind === 'cat' ? CATEGORY_IMAGE_IDS[key] : kind === 'kw' ? KEYWORD_IMAGES[Number(key)]?.id : null;
  if (!ids) return [];
  return (Array.isArray(ids) ? ids : [ids]).map((id) => unsplash(id, width));
};

// Başlıkta geçen anahtar kelimeye göre daha isabetli stok görsel.
// Kısa kelimeler tam eşleşir ("ai" -> "aile" değil), uzunlar Türkçe eklerle (bkz. containsWord).
// `category` verilen kayıtlar yalnızca o kategoride geçerlidir ("VW Golf" haberi golf sahası almasın).
// Yabancı kaynaklar çeviriden önce işlendiği için spor dalları Almanca/İngilizce adlarıyla da yer alır.
export const KEYWORD_IMAGES = [
  { category: 'spor', words: ['basketbol', 'basketball', 'nba', 'euroleague', 'euroliga'], id: ['photo-1546519638-68e109498ffc', 'photo-1504450758481-7338eba7524a', 'photo-1515523110800-9415d13b84a8'] },
  { category: 'spor', words: ['tenis', 'tennis', 'wimbledon', 'roland garros', 'atp', 'wta'], id: ['photo-1554068865-24cecd4e34b8', 'photo-1595435934249-5df7ed86e1c0'] },
  { category: 'spor', words: ['golf', 'pga'], id: ['photo-1535131749006-b7f58c99034b', 'photo-1587174486073-ae5e5cff23aa'] },
  { category: 'spor', words: ['voleybol', 'volleyball', 'filenin sultanları'], id: 'photo-1612872087720-bb876e2e67d1' },
  { category: 'spor', words: ['nfl', 'super bowl', 'touchdown', 'quarterback'], id: 'photo-1566577739112-5180d4bf9390' },
  { category: 'spor', words: ['atletizm', 'leichtathletik', 'maraton', 'marathon', 'olimpiyat', 'olympia'], id: 'photo-1461896836934-ffe607ba8211' },
  { category: 'spor', words: ['beyzbol', 'baseball', 'mlb'], id: 'photo-1471295253337-3ceaaedca402' },

  { words: ['ekran kartı', 'gpu', 'nvidia', 'rtx', 'gtx', 'radeon'], id: 'photo-1591488320449-011701bb6704' },
  { words: ['işlemci', 'cpu', 'intel', 'amd', 'ryzen', 'snapdragon'], id: 'photo-1555617766-c94804975da3' },
  { words: ['anakart', 'motherboard'], id: 'photo-1518770660439-4636190af475' },
  { words: ['ram', 'bellek', 'ddr5', 'ddr4'], id: 'photo-1541029071515-84cc54f84dc5' },
  { words: ['telefon', 'iphone', 'samsung', 'xiaomi', 'android', 'akıllı telefon'], id: 'photo-1511707171634-5f897ff02aa9' },
  { words: ['laptop', 'dizüstü', 'bilgisayar', 'macbook'], id: 'photo-1496181133206-80ce9b88a853' },
  { words: ['oyun', 'gaming', 'ps5', 'playstation', 'xbox', 'nintendo', 'steam'], id: 'photo-1542751371-adc38448a05e' },
  { words: ['yapay zeka', 'ai', 'chatgpt', 'openai', 'gemini', 'claude', 'yazılım'], id: 'photo-1677442136019-21780ecad995' },
  { words: ['elektrikli araç', 'şarj istasyonu'], id: ['photo-1593941707882-a5bba14938c7', 'photo-1617788138017-80ad40651399'] },
  { words: ['otomobil', 'araba', 'togg', 'tesla', 'otomotiv'], id: CAR_IMAGE_IDS },
  { words: ['uzay', 'nasa', 'gezegen', 'roket', 'astronot', 'artemis', 'mars'], id: 'photo-1451187580459-43490279c0fa' },
  { words: ['ethereum', 'eth'], id: ['photo-1642104704074-907c0698cbd9', 'photo-1605792657660-596af9009e82'] },
  { words: ['bitcoin', 'btc'], id: BITCOIN_IMAGE_IDS },
  { words: ['kripto', 'altcoin', 'blockchain', 'blokzincir'], id: ['photo-1640340434855-6084b1f4901c', 'photo-1621761191319-c6fb62004040', 'photo-1639762681485-074b7f938ba0', ...BITCOIN_IMAGE_IDS] },
  { words: ['altın', 'ons'], id: 'photo-1610375461246-83df859d849d' },
  { words: ['deney', 'laboratuvar', 'bilim insan'], id: 'photo-1532094349884-543bc11b234d' },
];

export const keywordImage = (id, width = 800, seed = '') => unsplash(pickImageId(id, seed), width);
