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
| 🔮 **Tahmin motorları**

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

Sağ alttaki asistan sitenin bütün veri kaynaklarına bağlıdır:

- **Haber:** "son haberler", "Bitcoin hakkında", "gündemde ne var?"; haber sayfasında "özetle" veya "benzer haberler"
- **Piyasa:** "100 dolar kaç TL?", "1.500 euro kaç lira", "gram altın ne kadar?"
- **Spor:** "Süper Lig puan durumu", "gol krallığı", "Galatasaray maçı ne zaman?", "Premier Lig şampiyon kim olur?"
- **Hava:** "İzmir hava durumu"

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

> **Not:** Reklam engelleyici veya ağ filtresi bir kaynağı engellerse (ör. ESPN), uygulama aynı veriyi otomatik olarak okuyucu vekil üzerinden alır.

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
