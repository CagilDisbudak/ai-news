import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Clock, ExternalLink, Headphones, Loader2, Minus, Pause, Play, Plus, SkipBack, SkipForward, Sparkles, Square } from 'lucide-react';
import ShareButtons from '../components/ShareButtons';
import BookmarkButton from '../components/BookmarkButton';
import SmartImage from '../components/SmartImage';
import NewsCard from '../components/NewsCard';
import ReadingProgress from '../components/ReadingProgress';
import VideoPlayer from '../components/VideoPlayer';
import { PageSpinner } from '../components/Skeletons';
import { categoryLabel, LANGUAGE_LABELS } from '../config/feeds';
import { useNews } from '../context/NewsContext';
import { FONT_SCALES, usePreferences } from '../context/PreferencesContext';
import { useItemTranslation, useTranslationMap } from '../context/TranslationContext';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useSpeech, { SPEECH_RATES } from '../hooks/useSpeech';
import { voiceLabel } from '../utils/speechText';
import { fetchFullArticle } from '../services/articleService';
import { translateHtml, translateText } from '../services/translateService';
import { cleanTitle, findRelated, SENTIMENT_META } from '../utils/news';
import { sanitizeArticleHtml } from '../utils/sanitize';
import { digestArticle, joinBlocks } from '../utils/summarize';
import { formatDate, timeAgo } from '../utils/format';

const SPEECH_LANG = { tr: 'tr-TR', en: 'en-US', de: 'de-DE', fr: 'fr-FR' };
// "Almanca" -> "Almancadan", "İngilizce" -> "İngilizceden" (son ünlüye göre)
const fromLanguage = (name) => `${name}${/[eiöü][^aeıioöuü]*$/i.test(name) ? 'den' : 'dan'}`;

/** Temizlenmiş HTML'den paragraf metinlerini çıkarır (özet ve sesli okuma için). */
function extractParagraphs(html) {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const selector = 'p, li, h2, h3, h4, blockquote';
  const blocks = [...doc.body.querySelectorAll(selector)]
    // <blockquote><p>…</p></blockquote> gibi iç içe yapılarda yalnızca en içteki blok alınır
    .filter((el) => !el.querySelector(selector))
    .map((el) => el.textContent.replace(/\s+/g, ' ').trim())
    .filter((t) => t.length > 25);
  if (blocks.length) return [...new Set(blocks)];
  const text = doc.body.textContent.replace(/\s+/g, ' ').trim();
  return text ? [text] : [];
}

const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform || navigator.userAgent);
const isWindows = typeof navigator !== 'undefined' && /Win/.test(navigator.platform || navigator.userAgent);
const isEdge = typeof navigator !== 'undefined' && /Edg\//.test(navigator.userAgent);

/** Cihazda yalnızca robotik ses varsa daha doğal sesin nasıl açılacağını söyler */
function VoiceTip({ speech }) {
  if (!speech.lowQualityVoice) return null;
  let tip = 'Daha doğal bir ses için cihazınızın ayarlarından Türkçe "gelişmiş" sesi indirebilirsiniz.';
  if (isMac)
    tip = 'Daha doğal ses için: Sistem Ayarları › Erişilebilirlik › Sesli İçerik › Sistem Sesi › Sesleri Yönet… › Türkçe bölümünden "Yelda" sesinin gelişmiş (Enhanced) sürümünü indirip sayfayı yenileyin.';
  else if (isWindows && !isEdge) tip = 'Microsoft Edge tarayıcısında doğal Türkçe sesler (Emel, Ahmet) hazır gelir; aynı sayfayı Edge ile açabilirsiniz.';
  return <p className="basis-full text-[11px] text-gray-600 dark:text-gray-400 leading-snug max-w-xl">{tip}</p>;
}

function ListenControls({ speech, onPlay, minutes }) {
  if (!speech.supported) return null;
  if (speech.state === 'idle') {
    return (
      <button type="button" onClick={onPlay} className="btn-accent !min-h-[40px] !px-4" title="Haberi sesli dinle">
        <Headphones size={15} /> Sesli dinle{minutes ? ` · ${minutes} dk` : ''}
      </button>
    );
  }
  const btn = 'w-9 h-9 inline-flex items-center justify-center hover:bg-black/10 disabled:opacity-30';
  const nextRate = SPEECH_RATES[(SPEECH_RATES.indexOf(speech.rate) + 1) % SPEECH_RATES.length] ?? 1;
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Sesli okuma">
      <div className="inline-flex items-center border-2 border-black bg-hl text-ink">
        <button type="button" onClick={speech.prev} disabled={speech.index === 0} className={btn} aria-label="Önceki cümle" title="Önceki cümle">
          <SkipBack size={14} />
        </button>
        <button
          type="button"
          onClick={speech.state === 'playing' ? speech.pause : speech.resume}
          className={btn}
          aria-label={speech.state === 'playing' ? 'Duraklat' : 'Devam et'}
        >
          {speech.state === 'playing' ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button type="button" onClick={speech.next} className={btn} aria-label="Sonraki cümle" title="Sonraki cümle">
          <SkipForward size={14} />
        </button>
        <span className="relative w-16 h-9 inline-flex items-center justify-center text-[11px] font-bold tabular border-x border-black/20" aria-live="off">
          {speech.index + 1}/{speech.total}
          <span className="absolute left-0 bottom-0 h-[3px] bg-black/70" style={{ width: `${Math.round(speech.progress * 100)}%` }} aria-hidden="true" />
        </span>
        <button
          type="button"
          onClick={() => speech.setRate(nextRate)}
          className={`${btn} !w-12 text-[11px] font-bold tabular`}
          aria-label={`Okuma hızı ${speech.rate} kat, değiştir`}
          title="Okuma hızı"
        >
          {String(speech.rate).replace('.', ',')}×
        </button>
        <button type="button" onClick={speech.stop} className={btn} aria-label="Durdur">
          <Square size={13} />
        </button>
      </div>
      {speech.voices.length > 1 && (
        <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-gray-600 dark:text-gray-400">
          <span className="kicker !text-[10px]">Ses</span>
          <select
            value={speech.voice?.voiceURI || ''}
            onChange={(e) => speech.setVoice(e.target.value)}
            className="input !w-auto !min-h-[36px] !py-0 !px-2 text-xs max-w-[200px]"
          >
            {speech.voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {voiceLabel(v)}
              </option>
            ))}
          </select>
        </label>
      )}
      <VoiceTip speech={speech} />
    </div>
  );
}

/**
 * Özet cümlelerinden birini metin içinde bulup fosforlu kalemle işaretler.
 * Haberin ilk cümlesi (zaten büyük ilk harfle vurgulu) atlanır; cümle tek bir metin
 * düğümünde bulunamazsa (bağlantı, kalın yazı arasına bölünmüşse) sıradakine geçilir.
 */
function markKeySentence(html, sentences) {
  if (!html || !sentences?.length || typeof DOMParser === 'undefined') return { html, marked: false };
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstChild;
  const firstBlock = root.querySelector('p');
  for (const sentence of sentences) {
    const needle = sentence.replace(/…$/, '').replace(/\s+/g, ' ').trim();
    if (needle.length < 40) continue;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue.replace(/\s+/g, ' ');
      const at = text.indexOf(needle);
      if (at === -1 || text.length !== node.nodeValue.length) continue;
      if (firstBlock && firstBlock.contains(node) && text.slice(0, at).trim() === '') break; // ilk cümle
      const after = node.splitText(at);
      after.splitText(needle.length);
      const span = doc.createElement('span');
      span.className = 'mark';
      after.parentNode.replaceChild(span, after);
      span.appendChild(after);
      return { html: root.innerHTML, marked: true };
    }
  }
  return { html, marked: false };
}

const NewsDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { items, byId, status } = useNews();
  const { shield, bookmarks, markRead, fontScale, changeFontScale, autoTranslate } = usePreferences();
  const articleRef = useRef(null);
  const speech = useSpeech();

  // Akıştan düşmüş ama kaydedilmiş haberler de açılabilsin
  const article = byId.get(id) || bookmarks.find((b) => b.id === id) || null;
  const itemTranslation = useItemTranslation(article);
  const translationMap = useTranslationMap();
  const isForeign = Boolean(article?.lang && article.lang !== 'tr');

  // Okuma modu: haberin tamamı kaynağından
  const [full, setFull] = useState({ status: 'idle', data: null, error: '' });
  // Çeviri: kullanıcı orijinali görmek isteyebilir veya otomatik çeviri kapalıyken elle açabilir
  const [wantTranslation, setWantTranslation] = useState(null); // null = tercihe uy
  const [translation, setTranslation] = useState({ key: null, status: 'idle', title: '', html: '', error: '' });

  const { stop: stopSpeech } = speech;
  useEffect(() => stopSpeech, [id, stopSpeech]);

  useEffect(() => {
    if (article) markRead(article.id);
  }, [article, markRead]);

  const rssHtml = useMemo(() => sanitizeArticleHtml(article?.contentHtml || ''), [article?.contentHtml]);
  const activeHtml = full.data?.html || rssHtml;
  const sourceKey = article ? `${article.id}:${full.data ? 'full' : 'rss'}` : null;
  const translateOn = isForeign && (wantTranslation ?? autoTranslate);

  // Yabancı haber: içerik yapısı korunarak (paragraf, başlık, görsel) Türkçeye çevrilir.
  // İstenen kaynak ref'te tutulur: state'i bağımlılığa koymak efekti yeniden tetikleyip
  // süren çeviriyi iptal ederdi.
  const requestedKey = useRef(null);
  useEffect(() => {
    if (!translateOn || !article || requestedKey.current === sourceKey) return;
    const key = sourceKey;
    requestedKey.current = key;
    setTranslation({ key, status: 'loading', title: '', html: '', error: '' });
    (async () => {
      try {
        const [title, html] = await Promise.all([
          itemTranslation?.title ? Promise.resolve(itemTranslation.title) : translateText(article.title, { from: article.lang }),
          activeHtml
            ? translateHtml(activeHtml, { from: article.lang })
            : translateText(article.summary || '', { from: article.lang }).then((t) => `<p>${t}</p>`),
        ]);
        if (requestedKey.current === key) {
          setTranslation({ key, status: 'ready', title, html: sanitizeArticleHtml(html, { keepImages: key.endsWith(':full') }), error: '' });
        }
      } catch (err) {
        if (requestedKey.current === key) {
          requestedKey.current = null; // kullanıcı tekrar deneyebilsin
          setTranslation({ key, status: 'error', title: '', html: '', error: err?.message || 'Çeviri başarısız oldu.' });
        }
      }
    })();
  }, [translateOn, article, sourceKey, activeHtml, itemTranslation]);

  const showTranslated = translateOn && translation.key === sourceKey && translation.status === 'ready';
  const displayHtml = showTranslated ? translation.html : activeHtml;
  const paragraphs = useMemo(() => extractParagraphs(displayHtml), [displayHtml]);
  const plainText = useMemo(() => (paragraphs.length ? paragraphs.join(' ') : article?.summary || ''), [paragraphs, article?.summary]);

  const baseTitle = showTranslated ? translation.title : translateOn && itemTranslation?.title ? itemTranslation.title : article?.title || '';
  const displayTitle = shield ? cleanTitle(baseTitle) : baseTitle;
  useDocumentTitle(displayTitle || null);

  // "Ne oldu?" cümlesi + onu tekrar etmeyen özet maddeleri
  const summaryText = useMemo(() => (paragraphs.length ? joinBlocks(paragraphs) : article?.summary || ''), [paragraphs, article?.summary]);
  const brief = useMemo(
    () => (article ? digestArticle(summaryText, { title: baseTitle }) : { lead: null, points: [], teaser: false, unanswered: false }),
    [article, summaryText, baseTitle]
  );
  const summaryPoints = brief.points;
  // Kısa, sıradan haberde "ne oldu?" metnin kendisidir; tekrar göstermeye gerek yok
  const showLead = Boolean(brief.lead) && (brief.teaser || summaryText.length >= 600);

  const keySentences = useMemo(() => (brief.lead ? [brief.lead, ...summaryPoints] : summaryPoints), [brief.lead, summaryPoints]);
  const { html: markedHtml, marked: keyMarked } = useMemo(() => markKeySentence(displayHtml, keySentences), [displayHtml, keySentences]);

  const loadFull = useCallback(
    async ({ silent = false } = {}) => {
      if (!article?.link) return;
      setFull({ status: 'loading', data: null, error: '' });
      try {
        const data = await fetchFullArticle(article.link);
        setFull({ status: 'ready', data, error: '' });
      } catch (err) {
        setFull({ status: 'error', data: null, error: err?.message || 'Haberin tamamı alınamadı.', silent });
      }
    },
    [article?.link]
  );

  // Clickbait başlık ("Ne kadar?", "Bakın kim") ve akıştaki kısa metin cevabı vermiyor:
  // cevabı bulmak için haberin tamamını kendiliğinden getir (haber başına bir kez)
  const autoFullFor = useRef(null);
  useEffect(() => {
    if (!article || article.video || full.status !== 'idle' || !brief.unanswered) return;
    if (autoFullFor.current === article.id) return;
    autoFullFor.current = article.id;
    loadFull({ silent: true });
  }, [article, full.status, brief.unanswered, loadFull]);

  const related = useMemo(() => (article ? findRelated(items, article, 3) : []), [items, article]);
  const nextArticle = useMemo(() => {
    if (!article) return null;
    const idx = items.findIndex((i) => i.id === article.id);
    return idx >= 0 ? items[idx + 1] || null : null;
  }, [items, article]);

  if (!article && status === 'loading') return <PageSpinner label="Haber hazırlanıyor..." />;

  if (!article) {
    return (
      <div className="wrap py-24 text-center max-w-xl mx-auto">
        <h1 className="font-serif font-extrabold text-4xl md:text-5xl tracking-[-0.02em] mb-4 text-black dark:text-white">Haber bulunamadı</h1>
        <p className="font-serif text-lg text-gray-700 dark:text-gray-400 mb-8">
          Bu haber güncel akışta artık yer almıyor olabilir. Kaynaklar yalnızca son haberlerini yayınlar; ilginizi çeken haberleri kaydederek daha sonra da
          okuyabilirsiniz.
        </p>
        <Link to="/" className="btn-primary">
          Ana sayfaya dön
        </Link>
      </div>
    );
  }

  const sentiment = SENTIMENT_META[(translateOn && itemTranslation?.sentiment) || article.sentiment] || SENTIMENT_META.neutral;
  const tags = translateOn && itemTranslation?.tags?.length ? itemTranslation.tags : article.tags;
  const isShortContent = !full.data && plainText.length < 700;
  const primaryVideo = article.video || full.data?.videos?.[0] || null;
  const extraVideos = (full.data?.videos || []).filter((v) => v !== primaryVideo).slice(0, 1);
  const readMinutes = Math.max(article.readingTime || 1, Math.round(plainText.split(/\s+/).length / 200));
  const byline = (() => {
    const b = full.data?.byline || article.author;
    // Kaynak adıyla aynıysa ("NTV NTV") tekrar etme
    return b && b.trim().toLowerCase() !== article.sourceName.toLowerCase() ? b : null;
  })();

  const handleListen = () => {
    const lang = showTranslated ? 'tr-TR' : SPEECH_LANG[article.lang] || 'tr-TR';
    // Bloklar ayrı gider: başlık ve ara başlıklar kendi cümlesi olarak, durakla okunur
    speech.speak([displayTitle, ...(paragraphs.length ? paragraphs : [plainText])], lang);
  };

  return (
    <>
      <ReadingProgress targetRef={articleRef} />
      <article ref={articleRef}>
        <header className="wrap pt-8 lg:pt-12">
          <div className="max-w-[980px]">
            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
                className="inline-flex items-center gap-1.5 kicker min-h-[32px] hover:opacity-70 transition-opacity"
              >
                <ArrowLeft size={15} /> Geri
              </button>
              <span className="w-px h-4 bg-gray-300 dark:bg-gray-700" aria-hidden="true" />
              <Link to={`/?kategori=${encodeURIComponent(article.category)}`} className="kicker bg-black text-white dark:bg-white dark:text-black px-2 py-1.5 hover:opacity-80">
                {categoryLabel(article.category)}
              </Link>
              <span className="kicker text-gray-700 dark:text-gray-400">{article.sourceName}</span>
              <span className="w-6 h-0.5 bg-black dark:bg-gray-300" aria-hidden="true" />
              <time className="kicker text-gray-700 dark:text-gray-400" dateTime={article.publishedAt ? new Date(article.publishedAt).toISOString() : undefined} title={timeAgo(article.publishedAt)}>
                {formatDate(article.publishedAt, true)}
              </time>
              <span className="w-6 h-0.5 bg-black dark:bg-gray-300" aria-hidden="true" />
              <span className="kicker text-gray-700 dark:text-gray-400 inline-flex items-center gap-1">
                <Clock size={12} /> {readMinutes} dk okuma
              </span>
            </div>

            <h1 className="mt-6 font-serif font-extrabold text-[36px] sm:text-[52px] lg:text-[68px] leading-[0.98] tracking-[-0.028em] text-black dark:text-white text-balance">
              {displayTitle}
            </h1>
            {showLead ? (
              <div className="mt-6 max-w-[860px] border-l-4 border-hl pl-4 sm:pl-5">
                <div className="kicker !text-[11px] text-gray-700 dark:text-gray-400 inline-flex items-center gap-1.5">
                  <Sparkles size={12} aria-hidden="true" /> Ne oldu?
                </div>
                <p className="mt-1.5 font-serif text-[21px] sm:text-[25px] leading-snug text-black dark:text-white">{brief.lead}</p>
                {brief.unanswered && full.status === 'loading' && (
                  <p className="mt-2 text-[13px] text-gray-600 dark:text-gray-400 inline-flex items-center gap-1.5" role="status">
                    <Loader2 size={13} className="animate-spin" /> Başlığın cevabı haberin tamamında aranıyor…
                  </p>
                )}
                {brief.unanswered && full.status === 'ready' && (
                  <p className="mt-2 text-[13px] text-gray-600 dark:text-gray-400">Başlıktaki sorunun net cevabı haber metninde yer almıyor.</p>
                )}
              </div>
            ) : brief.unanswered && full.status === 'loading' ? (
              <p className="mt-6 text-[14px] text-gray-700 dark:text-gray-400 inline-flex items-center gap-2" role="status">
                <Loader2 size={14} className="animate-spin" /> Başlık asıl bilgiyi saklıyor; cevap haberin tamamında aranıyor…
              </p>
            ) : null}
            {byline && <p className="mt-5 font-serif italic text-lg text-gray-700 dark:text-gray-400">{byline}</p>}
          </div>

          {/* Araç çubuğu */}
          <div className="mt-8 py-3 border-t-2 border-b border-black dark:border-gray-200 border-b-gray-200 dark:border-b-dark-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              {isForeign ? (
                <div role="group" aria-label="Metin dili" className="inline-flex border-2 border-black dark:border-gray-200">
                  <button
                    type="button"
                    onClick={() => setWantTranslation(true)}
                    aria-pressed={translateOn}
                    className={`min-h-[40px] px-3.5 text-[13px] font-bold transition-colors ${translateOn ? 'bg-black text-white dark:bg-white dark:text-black' : 'hover:bg-gray-100 dark:hover:bg-gray-800'}`}
                  >
                    {translateOn && translation.status === 'loading' ? 'Çevriliyor…' : 'Türkçe (çeviri)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWantTranslation(false)}
                    aria-pressed={!translateOn}
                    className={`min-h-[40px] px-3.5 text-[13px] font-bold transition-colors ${!translateOn ? 'bg-black text-white dark:bg-white dark:text-black' : 'hover:bg-gray-100 dark:hover:bg-gray-800'}`}
                  >
                    {LANGUAGE_LABELS[article.lang] || article.lang.toUpperCase()} (orijinal)
                  </button>
                </div>
              ) : null}
              <span className="inline-flex items-center gap-1.5 text-[13px] text-gray-700 dark:text-gray-400">
                <span className={`w-2 h-2 ${sentiment.dot}`} aria-hidden="true" /> {sentiment.label} haber
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <ListenControls speech={speech} onPlay={handleListen} minutes={readMinutes} />
              {full.status !== 'ready' && (
                <button
                  type="button"
                  onClick={() => loadFull()}
                  disabled={full.status === 'loading'}
                  className="btn-outline"
                  title="Haberin tamamını kaynağından okuma modunda getir (görseller ve videolar dahil)"
                >
                  {full.status === 'loading' ? <Loader2 size={14} className="animate-spin" /> : <BookOpen size={14} />} Tamamını oku
                </button>
              )}
              <div className="inline-flex items-center border-[1.5px] border-black dark:border-gray-200" role="group" aria-label="Yazı boyutu">
                <button type="button" className="w-10 h-10 inline-flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30" onClick={() => changeFontScale(-1)} disabled={fontScale === FONT_SCALES[0]} aria-label="Yazıyı küçült">
                  <Minus size={14} />
                </button>
                <span className="font-serif font-bold text-[15px] px-1 select-none" aria-hidden="true">Aa</span>
                <button type="button" className="w-10 h-10 inline-flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30" onClick={() => changeFontScale(1)} disabled={fontScale === FONT_SCALES[FONT_SCALES.length - 1]} aria-label="Yazıyı büyüt">
                  <Plus size={14} />
                </button>
              </div>
              <BookmarkButton item={article} size={19} className="w-10 h-10 justify-center" />
            </div>
          </div>
        </header>

        <figure className="wrap mt-8">
          {primaryVideo ? (
            <div className="max-w-[980px]">
              <VideoPlayer video={primaryVideo} poster={article.image} title={displayTitle} sourceUrl={article.link} />
            </div>
          ) : (
            <SmartImage src={article.image} fallback={article.fallbackImage} alt={article.title} eager className="w-full aspect-[16/9] lg:aspect-[12/5] halftone" />
          )}
          <figcaption className="mt-2 text-xs text-gray-600 dark:text-gray-400">
            {primaryVideo ? `Video: ${article.sourceName}` : article.isStockImage ? 'Temsili görsel' : `Görsel: ${article.sourceName}`}
          </figcaption>
        </figure>

        <div className="wrap mt-10 lg:mt-12 pb-16">
          <div className="grid lg:grid-cols-[200px_minmax(0,680px)_200px] justify-center gap-x-12">
            {/* Künye */}
            <aside aria-label="Haber künyesi" className="hidden lg:flex flex-col gap-5 self-start sticky top-24 pt-2 border-t-2 border-black dark:border-gray-200">
              <div>
                <div className="kicker !text-[11px] text-gray-600 dark:text-gray-400">Kaynak</div>
                <div className="mt-1.5 font-bold text-[15px]">{article.sourceName}</div>
              </div>
              {isForeign && (
                <div>
                  <div className="kicker !text-[11px] text-gray-600 dark:text-gray-400">Çeviri</div>
                  <div className="mt-1.5 font-bold text-[15px]">{showTranslated ? `${LANGUAGE_LABELS[article.lang] || article.lang.toUpperCase()} → Türkçe` : 'Orijinal metin'}</div>
                </div>
              )}
              <div>
                <div className="kicker !text-[11px] text-gray-600 dark:text-gray-400">Metin</div>
                <div className="mt-1.5 font-bold text-[15px]">{full.data ? 'Okuma modu, tam metin' : isShortContent ? 'Yayıncı özeti' : 'Yayıncı akışı'}</div>
              </div>
              <div>
                <div className="kicker !text-[11px] text-gray-600 dark:text-gray-400">Duygu</div>
                <div className="mt-1.5 font-bold text-[15px]">{sentiment.label}</div>
              </div>
              {keyMarked && (
                <p className="flex gap-2.5 text-[13px] leading-snug text-gray-700 dark:text-gray-400">
                  <span className="shrink-0 w-3.5 h-3.5 mt-0.5 bg-hl border-[1.5px] border-black" aria-hidden="true" />
                  <span><strong className="text-black dark:text-white">Anahtar cümle.</strong> AI, metinde haberin özünü taşıyan cümleyi işaretledi.</span>
                </p>
              )}
            </aside>

            <div className="min-w-0">
              {(translation.status === 'error' && translateOn) || (full.status === 'error' && !full.silent) ? (
                <p role="alert" className="mb-6 text-sm font-semibold text-accent-600 dark:text-accent-400 border-l-0 border-t-2 border-accent-500 bg-accent-50 dark:bg-accent-700/10 px-4 py-3">
                  {full.status === 'error' ? full.error : translation.error}
                </p>
              ) : null}

              {summaryPoints.length > 0 && (
                <section aria-label="Yapay zeka özeti" className="mb-10 bg-black text-white dark:bg-dark-card dark:border dark:border-dark-border p-5 md:p-6">
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <h2 className="hl-chip !text-xs">
                      <Sparkles size={12} aria-hidden="true" /> AI özeti · {summaryPoints.length} madde
                    </h2>
                    <span className="text-xs text-gray-400">Metinden çıkarımsal</span>
                  </div>
                  <ol className="flex flex-col gap-3.5">
                    {summaryPoints.map((point, i) => (
                      <li key={i} className="grid grid-cols-[40px_minmax(0,1fr)] gap-2">
                        <span className="cond font-extrabold text-[28px] leading-none text-hl">{String(i + 1).padStart(2, '0')}</span>
                        <span className="font-serif text-[17px] leading-snug">{point}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {full.status === 'loading' && (
                <div className="mb-8 p-5 bg-gray-50 dark:bg-dark-card flex items-center gap-3 text-sm text-gray-700 dark:text-gray-400" role="status">
                  <Loader2 size={16} className="animate-spin" /> Haberin tamamı {article.sourceName} sitesinden alınıyor…
                </div>
              )}

              {translateOn && translation.status === 'loading' ? (
                <div className="space-y-3" role="status" aria-label="Çevriliyor">
                  {Array.from({ length: 6 }, (_, i) => (
                    <div key={i} className={`skeleton h-4 ${i % 3 === 2 ? 'w-2/3' : 'w-full'}`} />
                  ))}
                </div>
              ) : displayHtml ? (
                <div
                  style={{ fontSize: `${1.25 * fontScale}rem` }}
                  className="prose dark:prose-invert max-w-none font-serif leading-relaxed drop-cap
                             prose-p:my-[0.9em] prose-a:underline-offset-4 prose-img:my-6
                             prose-headings:font-sans prose-headings:font-extrabold prose-headings:uppercase prose-headings:tracking-normal prose-headings:[font-stretch:80%]
                             prose-blockquote:border-black dark:prose-blockquote:border-gray-200 prose-blockquote:font-serif"
                  dangerouslySetInnerHTML={{ __html: markedHtml }}
                />
              ) : (
                <p className="font-serif leading-relaxed text-gray-800 dark:text-gray-200" style={{ fontSize: `${1.25 * fontScale}rem` }}>
                  {showTranslated ? translation.title : article.summary}
                </p>
              )}

              {extraVideos.map((v, i) => (
                <div key={i} className="mt-8">
                  <VideoPlayer video={v} title={`${displayTitle} — video`} sourceUrl={article.link} />
                </div>
              ))}

              {full.data && (
                <p className="mt-8 p-4 bg-gray-50 dark:bg-dark-card text-sm text-gray-700 dark:text-gray-400 flex items-start gap-2">
                  <BookOpen size={15} className="shrink-0 mt-0.5" />
                  <span>
                    Bu metin <strong className="text-black dark:text-white">{full.data.siteName || article.sourceName}</strong> sitesinden okuma modu ile alındı
                    {showTranslated && LANGUAGE_LABELS[article.lang] ? ` ve ${fromLanguage(LANGUAGE_LABELS[article.lang])} çevrildi` : ''}.{' '}
                    <a href={article.link} target="_blank" rel="noopener noreferrer" className="font-bold text-black dark:text-white underline decoration-2 underline-offset-2">
                      Orijinal sayfa ↗
                    </a>
                  </span>
                </p>
              )}

              {isShortContent && full.status !== 'loading' && (
                <div className="mt-12 pt-6 border-t-2 border-black dark:border-gray-200">
                  <h2 className="kicker !text-[15px] mb-2">Haberin devamı</h2>
                  <p className="font-serif text-lg text-gray-700 dark:text-gray-400 mb-5">
                    Yayıncı bu haberin yalnızca özetini paylaşıyor. Tamamını görseller ve videolarla birlikte burada okuma modunda açabilir ya da kaynağında okuyabilirsiniz.
                  </p>
                  <div className="flex gap-3 flex-wrap">
                    <button type="button" onClick={loadFull} className="btn-accent">
                      <BookOpen size={14} /> Tamamını burada oku
                    </button>
                    <a href={article.link} target="_blank" rel="noopener noreferrer" className="btn-outline">
                      {article.sourceName} sitesinde oku <ExternalLink size={13} />
                    </a>
                  </div>
                </div>
              )}

              {tags.length > 0 && (
                <div className="mt-10 flex flex-wrap gap-2">
                  {tags.map((tag) => (
                    <Link key={tag} to={`/?q=${encodeURIComponent(tag)}`} className="chip">
                      #{tag}
                    </Link>
                  ))}
                </div>
              )}

              <div className="mt-8 pt-6 border-t-2 border-black dark:border-gray-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
                <ShareButtons title={displayTitle} url={article.link || window.location.href} />
                {!isShortContent && (
                  <a href={article.link} target="_blank" rel="noopener noreferrer" className="btn-primary">
                    Haberin orijinali <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </div>
            <div className="hidden lg:block" aria-hidden="true" />
          </div>
        </div>
      </article>

      {nextArticle && (
        <Link to={`/haber/${nextArticle.id}`} className="group block bg-black text-white dark:bg-dark-card dark:border-y dark:border-dark-border">
          <div className="wrap py-10 flex items-center justify-between gap-8">
            <div className="min-w-0">
              <span className="kicker !text-sm text-hl">Sıradaki haber →</span>
              <span className="block mt-3 font-serif font-bold text-[28px] md:text-[40px] leading-[1.06] tracking-[-0.02em] max-w-[860px] group-hover:underline decoration-2 underline-offset-[6px] line-clamp-3">
                {(() => {
                  const t = translationMap[nextArticle.id]?.title || nextArticle.title;
                  return shield ? cleanTitle(t) : t;
                })()}
              </span>
              <span className="block mt-3 text-[13px] text-gray-400">
                {nextArticle.sourceName} · {categoryLabel(nextArticle.category)}
              </span>
            </div>
            <span className="hidden sm:flex shrink-0 w-[72px] h-[72px] bg-hl text-ink items-center justify-center group-hover:translate-x-1 transition-transform" aria-hidden="true">
              <ArrowRight size={30} strokeWidth={2.2} />
            </span>
          </div>
        </Link>
      )}

      {related.length > 0 && (
        <section className="wrap py-14" aria-labelledby="related-title">
          <h2 id="related-title" className="kicker !text-[15px] pb-3 mb-8 border-b-2 border-black dark:border-gray-200">
            İlgili haberler
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {related.map((item) => (
              <NewsCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}
    </>
  );
};

export default NewsDetail;
