<div align="center">

# 🗞️ The AI News

**Yapay zeka destekli, editoryal tasarımlı yeni nesil haber portalı**

19 kaynaktan canlı haberler · Almanca ve İngilizce haberlerin otomatik Türkçe çevirisi · okuma modu ve videolar<br/>
canlı piyasa verileri ve Monte Carlo senaryoları · spor istatistikleri ve sezon sonu tahminleri

[![Canlı Demo](https://img.shields.io/badge/Canlı_Demo-cagildisbudak.github.io%2Fai--news-000000?style=for-the-badge)](https://cagildisbudak.github.io/ai-news/)

![React](https://img.shields.io/badge/React_18-20232A?logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-0F172A?logo=tailwindcss&logoColor=38BDF8)
![Vitest](https://img.shields.io/badge/testler-Vitest-6E9F18?logo=vitest&logoColor=white)
![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-yellow.svg)

<img src="docs/media/home.gif" alt="The AI News ana sayfa: manşetler, son dakika şeridi, gündem etiketleri ve karanlık tema" width="860" />

</div>

---

## İçindekiler

- [Öne Çıkanlar](#-öne-çıkanlar)
- [Haber Deneyimi](#️-haber-deneyimi)
- [Çok Dilli Haberler ve Otomatik Çeviri](#-çok-dilli-haberler-ve-otomatik-çeviri)
- [Okuma Modu ve Videolar](#-okuma-modu-ve-videolar)
- [Spor Merkezi ve Tahminler](#-spor-merkezi-ve-tahminler)
- [Finans Merkezi](#-finans-merkezi)
- [AI Asistan](#-ai-asistan)
- [Teknik Yapı](#️-teknik-yapı)
- [Kurulum](#-kurulum)
- [Lisans](#-lisans)

---

## ✨ Öne Çıkanlar

| | |
| --- | --- |
| 📰 **19 kaynak** | NTV, BBC Türkçe, Bloomberg HT, Webrazzi, Tagesschau, Der Spiegel, DW, heise, kicker, NASA ve daha fazlası |
| 🌍 **Otomatik çeviri** | Almanca ve İngilizce haberler akışta ve haber sayfasında Türkçe görünür; orijinaline tek tıkla dönülür |
| 📖 **Okuma modu** | Yalnızca özet paylaşan kaynaklarda haberin tamamı görselleri ve videolarıyla birlikte burada açılır |
| ⚽ **Spor analitiği** | 9 lig: canlı skorlar, puan durumu, gol/asist krallığı, kaleciler, takım ve oyuncu sayfaları |
| 🔮 **Tahmin motorları** | Geriye dönük test edilmiş Dixon-Coles maç modeli, 4.000 sezon simülasyonu, oyuncu projeksiyonları, FHS finans senaryoları |
| 🤖 **AI asistan** | "Fener'in maçı ne zaman?", "dolar yükselir mi?", "son depremler" gibi sorulara canlı veriyle yanıt; takip sorularını hatırlar |
| ⚡ **Sunucusuz** | API anahtarı veya backend gerekmez; GitHub Pages üzerinde statik olarak çalışır |

---

## 🗞️ Haber Deneyimi

- **Manşet düzeni:** son dakika şeridi, gündemdeki konular ve sonsuz kaydırma
- **Akıllı arama:** Türkçe karakter ve büyük/küçük harf duyarsız; çevrilmiş metinlerde de arar (`/` kısayolu)
- **Paylaşılabilir filtreler:** kategori, kaynak, dil ve arama URL'de tutulur (`#/?kategori=dünya&dil=yabanci`)
- **AI özeti:** uzun haberlerde 3 maddelik çıkarımsal özet (Türkçe kök bulma ile TextRank benzeri)
- **Duygu analizi ve Sakin Mod:** her habere Pozitif/Nötr/Negatif etiketi; olumsuz haberleri gizleyebilirsiniz
- **Clickbait Kalkanı:** "SON DAKİKA:", "İşte detaylar", "Görenler şaşkına döndü" gibi kalıpları sadeleştirir
- **Sesli dinleme:** Web Speech API ile Türkçe, Almanca veya İngilizce okuma
- **Kişisel:** haber kaydetme, okundu işareti, yazı boyutu ayarı, karanlık tema
- **Dayanıklılık:** önbellek sayesinde anında açılış, çevrimdışı uyarısı, otomatik yenileme ("5 yeni haber" bildirimi)

<div align="center">
<img src="docs/media/mobile.png" alt="Mobil görünüm: ana sayfa, sezon tahmini ve finans merkezi" width="760" />
</div>

---

## 🌍 Çok Dilli Haberler ve Otomatik Çeviri

Almanca (Tagesschau, Der Spiegel, Deutsche Welle, heise online, kicker) ve İngilizce (NASA) kaynaklar akışta doğrudan Türkçe görünür.

- **Toplu çeviri:** onlarca başlık ve özet tek istekte çevrilir; kaynak dil otomatik tespit edilir
- **Yapıyı koruyan makale çevirisi:** paragraflar, ara başlıklar, listeler ve görsel altyazıları ayrı ayrı çevrilir; görseller ve videolar yerinde kalır
- **Türkçe analiz:** duygu analizi ve etiketler, çeviriden sonra Türkçe metin üzerinden yeniden hesaplanır
- **Kalıcı önbellek:** aynı metin bir daha çevrilmez
- **Kontrol sizde:** "Otomatik Çeviri" ve "Yabancı Basın" filtreleri; haber sayfasında "Orijinal" düğmesi

<div align="center">
<img src="docs/media/translate.gif" alt="Almanca haberlerin otomatik Türkçe çevirisi, çevirinin açılıp kapatılması ve çevrilmiş haber sayfası" width="800" />
</div>

---

## 📖 Okuma Modu ve Videolar

- **Okuma modu:** "Tamamını oku" düğmesi haberin kaynağındaki tam metni getirir. Asıl makale; menüler, reklamlar ve diğer gürültüden **Mozilla Readability** (Firefox Okuma Modu'nun algoritması) ile ayıklanır ve DOMPurify ile temizlenir.
- **Videolar:**
  - Sayfadaki HLS (m3u8), MP4 ve YouTube videoları otomatik bulunur
  - HLS akışları Safari'de yerel olarak, diğer tarayıcılarda hls.js ile oynatılır
  - **Video** kategorisi DW Türkçe, Euronews Türkçe ve TRT Haber'in son videolarını gizlilik dostu YouTube oynatıcısıyla sunar
- Okuma modu içeriği her zaman kaynak adı ve orijinal sayfa bağlantısıyla gösterilir.

<div align="center">
<img src="docs/media/reader-video.gif" alt="Okuma modu: haberin tamamı ve içindeki videonun oynatılması" width="800" />
</div>

---

## ⚽ Spor Merkezi ve Tahminler

**9 lig:** Süper Lig, Şampiyonlar Ligi, Avrupa Ligi, Konferans Ligi, Premier Lig, La Liga, Bundesliga, Serie A, Ligue 1

- **Maçlar:** canlı skorlar (30 sn'de bir yenilenir), gol ve kart dakikaları, son 5 maç formu
- **Maç detayı:** her maça tıklayınca takım renkli skor tabelası (ilk yarı skoru, xG, goller ve kırmızı kartlar), maç akışı (gol, kart, penaltı, değişiklik), hücum / pas / savunma / disiplin gruplarında takım istatistikleri, sahada diziliş görünümü (forma renkleri, gol, asist, kart ve oyundan çıkış dakikası), puan durumu kesiti, son 5 maç, aralarındaki maçlar, modelin maç öncesi tahmini, ESPN videoları ve maç raporu; anlatım ESPN kalıplarından doğrudan Türkçeye çevrilir. Canlı maçlar otomatik yenilenir
- **Baskı grafiği ve xG akışı:** 2 dakikalık dilimlerde hangi takımın baskı kurduğu (rakip yarı sahadaki dokunuşlar ve şutların gol beklentisi) ve birikimli xG basamakları; canlı maçta oynanmamış süre ayrı gösterilir
- **Isı haritası ve şut haritası:** takım ya da tek tek oyuncu için maç içi ısı haritası (her aksiyonun saha koordinatından Gauss çekirdek yoğunluğu), oyuncunun pas yönleri, ortalama pozisyonlar, xG büyüklüğünde şut haritası ve takımların gol beklentisi; 1. yarı / 2. yarı / son 15 dakika filtresi, canlı maçta otomatik yenileme. Premier Lig, La Liga, Bundesliga, Serie A, Ligue 1 ve Avrupa kupalarında çalışır (ESPN Süper Lig için koordinat yayınlamıyor)
- **Puan durumu:** Şampiyonlar Ligi, Avrupa ve küme düşme bölgeleri renkli
- **Oyuncu istatistikleri:** gol krallığı, asist krallığı, kaleciler (kurtarış, kurtarış oranı, gol yemediği maç)
- **Takım sayfaları:** kadro ve oyuncu istatistikleri, sakatlar, son maçlar, kalan her maç için kazanma olasılığı
- **Oyuncu sayfaları:** dakika, şut, pas, top kapma, kalecilik istatistikleri; 90 dakika başına değerler

**Tahmin motorları**

| Model | Yöntem |
| --- | --- |
| Takım gücü | Zaman ağırlıklı **Dixon-Coles Poisson regresyonu**: her maçın skorundan ev/deplasman ayrımıyla hücum ve savunma gücü; son maçlar daha ağırlıklı; geçen iki sezondan önsel; saha avantajı ve düşük skor düzeltmesi (ρ) veriden |
| Maç tahmini | Kazanma olasılıkları, beklenen goller (xG), 2.5 üst/alt, karşılıklı gol, olası skorlar |
| Sezon sonu | Kalan tüm maçlar 4.000 kez simüle edilir; her simülasyonda takım güçleri **belirsizlikleriyle yeniden örneklenir** (aşırı kesin olasılıklar yok) |
| Krallıklar | Oyuncunun takım gollerindeki payı (Gamma-Poisson küçültme) × takımın kalan maçlardaki beklenen golleri × forma şansı |
| Kaleciler | Kalan her maçta rakibin beklenen golünden gol yememe olasılığı |

**Doğrulama:** Modeller 6 ligde (Süper Lig, Premier Lig, La Liga, Bundesliga, Serie A, Ligue 1) iki sezonluk gerçek maçlarla **haftalık geriye dönük test** edildi. Her hafta yalnızca öncesindeki verilerle eğitildi ve sonraki haftanın maçlarını tahmin etti.

| Ölçüt (2.582 maç) | Taban çizgisi | Önceki model | **Yeni model** |
| --- | --- | --- | --- |
| RPS (düşük iyi) | 0,2308 | 0,2082 | **0,2021** |
| Log kaybı | 1,078 | 1,010 | **0,993** |
| İsabet (en olası sonuç) | %43,8 | %50,2 | **%51,3** |
| Sezon başı RPS (ilk 7 hafta) | 0,2292 | 0,2195 | **0,2064** |

| Sezon sonu tahmini (geçen sezonun ¼, ½, ¾ noktalarından) | Önceki | **Yeni** |
| --- | --- | --- |
| Puan hatası (ortalama) | 4,78 | **4,55** |
| Şampiyonluk Brier | 0,0082 | **0,0060** |
| Küme düşme Brier | 0,0690 | **0,0620** |

Olasılıklar kalibre: model bir takıma %60–70 favori dediği maçların %67'sini, %80–90 dediklerinin %85'ini o takım kazandı. Sitede her lig için bu sezonun son haftalarındaki canlı isabet de gösteriliyor.

<div align="center">
<img src="docs/media/sports.gif" alt="Spor merkezi: canlı maçlar, AI tahmin, puan durumu, gol krallığı, sezon tahmini ve takım sayfası" width="800" />
</div>

---

## 📈 Finans Merkezi

- **Anlık kotasyonlar:** USD, EUR ve GBP/TRY, **gram altın**, ons altın, gümüş, Bitcoin, Ethereum; günlük ve 24 saatlik değişimle
- **Grafik:** gerçek geçmiş veri (1H–1Y), trend projeksiyonu ve %95 güven bandı
- **AI teknik analiz:** RSI(14), hareketli ortalamalar, volatilite
- **AI senaryo tahmini:** **Filtrelenmiş tarihsel simülasyon** (EWMA/GARCH oynaklık, gerçek şokların yeniden örneklenmesi, anlamlılığa göre küçültülen trend ve trend belirsizliği). 7/30/90/180 gün için medyan, %80 aralık, yükselme olasılığı, iyi ve kötü senaryolar. Grafikte de model medyanı ve %80 bandı gösterilir.
- **Kalibrasyon:** Döviz kurlarında 3 yıllık testte %80 aralıklar gerçekleşmelerin %80–83'ünü kapsadı (önceki modelde %83–90, gereğinden genişti). USD/TRY'de 21 günlük kayıp (pinball) %20 azaldı. Panel, seçilen varlıkta kendi geçmiş testini canlı gösterir.
- **Dönüştürücü:** 160+ para birimi, altın ve kripto; Türkçe (`1.250,50`) ve İngilizce (`1,250.50`) sayı biçimleri

<div align="center">
<img src="docs/media/finance.gif" alt="Finans merkezi: kotasyonlar, grafik aralıkları ve Monte Carlo senaryo tahmini" width="800" />
</div>

---

## 🤖 AI Asistan

Sağ alttaki asistan sitenin bütün veri kaynaklarına bağlıdır. API anahtarı gerektirmez: soruyu niyet ve varlıklara (takım, lig, oyuncu, gün, para birimi, şehir) ayırır, yanıtı canlı veriden üretir ve önceki soruyu hatırlar ("Süper Lig puan durumu" → "peki ya Premier Lig?", "Fener'in maçı ne zaman" → "onun puanı kaç?").

- **Haber:** "gündemin özeti", "Trump hakkında haberler", "ekonomide neler oluyor"; haber sayfasında "özetle" veya "benzer haberler"
- **Piyasa:** "100 dolar kaç TL?", "1.500 euro kaç lira", "dolar yükselir mi?", "altın yıl sonu ne olur?" (Monte Carlo olasılık aralığı)
- **Futbol:** altı ana ligin bütün takımları, lakaplar ve Türkçe eklerle ("Fener'in", "Barcelona'nın", "GS", "PSG"): son maç ve golcüler, sıradaki maç (Avrupa kupaları dahil), sıralama, iki takımın karşılaşması, "derbiyi kim kazanır?" model tahmini, "Haaland kaç gol attı?", "dünkü maçlar", gol krallığı, sezon sonu tahmini
- **Hava:** "İzmir'de yarın yağmur var mı?"
- **Deprem ve genel bilgi:** "son depremler" (USGS), "Türkiye'nin başkenti neresi?", "kuantum bilgisayar nedir?" (Türkçe Vikipedi)

<div align="center">
<img src="docs/media/assistant.gif" alt="AI asistan: döviz çevirisi, sezon sonu tahmini ve hava durumu yanıtları" width="800" />
</div>

---

## 🛠️ Teknik Yapı

| Katman | Teknoloji |
| --- | --- |
| Arayüz | React 18, React Router (HashRouter), Tailwind CSS + Typography |
| Grafik | Recharts (yalnızca Finans sayfasında yüklenir) |
| Okuma modu | Mozilla Readability, hls.js (ikisi de yalnızca gerektiğinde yüklenir) |
| Güvenlik | DOMPurify ile HTML temizleme (XSS koruması) |
| Kalite | Vitest (100+ birim testi, canlı API duman testleri), ESLint 9, GitHub Actions |

```
src/
├── config/        # Haber kaynakları ve kategoriler
├── context/       # Haber, piyasa, tercih ve çeviri durumu
├── services/      # RSS/Atom, piyasa, ESPN, hava, çeviri, okuma modu istemcileri
├── utils/         # Haber işleme, özetleme, maç/sezon/oyuncu tahminleri, finans senaryoları, asistan
├── hooks/         # useAsync, useWeather, useSpeech, useDocumentTitle
├── components/    # Navbar, NewsCard, VideoPlayer, ChatWidget, spor bileşenleri…
└── pages/         # Home, NewsDetail, Finance, Sports, Team, Player, Saved, NotFound
```

### Veri Kaynakları (anahtarsız)

| Alan | Kaynak |
| --- | --- |
| Haberler | rss2json; başarısız olursa ham RSS/Atom tarayıcıda ayrıştırılır |
| Çeviri | Google Translate istemci uç noktası; yedek: MyMemory |
| Okuma modu / yedek erişim | Jina Reader (doğrudan erişilemeyen kaynaklar için vekil) |
| Piyasa | ExchangeRate-API, Frankfurter (ECB), CoinGecko, Gold-API |
| Spor | ESPN |
| Hava | Open-Meteo, BigDataCloud |

> **Not:** Reklam engelleyici veya ağ filtresi bir kaynağı engellerse (ör. ESPN), uygulama aynı veriyi otomatik olarak okuyucu vekil üzerinden alır; vekilin hız sınırına takılmamak için istekler sıraya alınır ve sezonun tüm maçları yıl bazında tek istekte çekilir.

---

## 🚀 Kurulum

```bash
git clone https://github.com/CagilDisbudak/ai-news.git
cd ai-news
npm install
npm run dev        # http://localhost:5173/ai-news/
```

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Üretim derlemesi (`dist/`) |
| `npm run preview` | Derlemeyi yerelde önizleme |
| `npm run lint` | ESLint |
| `npm test` | Birim testleri |
| `npm run test:live` | Gerçek API'lere bağlanan duman testi (ağ gerektirir) |
| `npm run check` | Lint + test + build |
| `npm run deploy` | Kontrollerden geçerse GitHub Pages'e yayınlar |

---

## ⚖️ Yasal Uyarı

- Finans projeksiyonları, senaryo tahminleri ve maç/sezon tahminleri istatistiksel modellerdir; **yatırım veya bahis tavsiyesi değildir**.
- Haber içerikleri ve okuma modunda gösterilen metinler ilgili yayıncılara aittir ve kaynak bağlantısıyla sunulur.

## 📄 Lisans

[MIT](LICENSE) © 2026 Cagil Disbudak

<div align="center"><sub><i>Bilgi prestijdir.</i> 📰</sub></div>
