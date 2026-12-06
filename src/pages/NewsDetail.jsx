import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, BookOpen, Clock, ExternalLink, Headphones, Languages, Loader2, Minus, Pause, Play, Plus, Sparkles, Square, Tag, Undo2,
} from 'lucide-react';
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
import useSpeech from '../hooks/useSpeech';
import { fetchFullArticle } from '../services/articleService';
import { translateHtml, translateText } from '../services/translateService';
import { cleanTitle, findRelated, SENTIMENT_META } from '../utils/news';
import { sanitizeArticleHtml } from '../utils/sanitize';
import { summarize } from '../utils/summarize';
import { formatDate, timeAgo } from '../utils/format';

const SPEECH_LANG = { tr: 'tr-TR', en: 'en-US', de: 'de-DE', fr: 'fr-FR' };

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

function ListenControls({ speech, onPlay }) {
  if (!speech.supported) return null;
  if (speech.state === 'idle') {
    return (
      <button type="button" onClick={onPlay} className="btn-outline !px-3" title="Haberi sesli dinle">
        <Headphones size={14} /> Dinle
      </button>
    );
  }
  return (
    <div className="inline-flex items-center border-2 border-black dark:border-white">
      <button type="button" onClick={speech.state === 'playing' ? speech.pause : speech.resume} className="icon-btn" aria-label={speech.state === 'playing' ? 'Duraklat' : 'Devam et'}>
        {speech.state === 'playing' ? <Pause size={15} /> : <Play size={15} />}
      </button>
      <span className="text-[10px] font-mono w-10 text-center tabular text-black dark:text-white">{Math.round(speech.progress * 100)}%</span>
      <button type="button" onClick={speech.stop} className="icon-btn" aria-label="Durdur">
        <Square size={13} />
      </button>
    </div>
  );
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

  const summaryPoints = useMemo(() => {
    if (!article || plainText.length < 600) return [];
    return summarize(plainText, { title: baseTitle, count: 3 });
  }, [article, plainText, baseTitle]);

  const related = useMemo(() => (article ? findRelated(items, article, 3) : []), [items, article]);
  const nextArticle = useMemo(() => {
    if (!article) return null;
    const idx = items.findIndex((i) => i.id === article.id);
    return idx >= 0 ? items[idx + 1] || null : null;
  }, [items, article]);

  if (!article && status === 'loading') return <PageSpinner label="Haber hazırlanıyor..." />;

  if (!article) {
    return (
      <div className="py-20 text-center max-w-xl mx-auto">
        <h1 className="text-3xl font-serif font-bold mb-4 text-black dark:text-white uppercase">Haber bulunamadı</h1>
        <p className="font-editorial text-gray-600 dark:text-gray-400 mb-8">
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

  const loadFull = async () => {
    setFull({ status: 'loading', data: null, error: '' });
    try {
      const data = await fetchFullArticle(article.link);
      setFull({ status: 'ready', data, error: '' });
    } catch (err) {
      setFull({ status: 'error', data: null, error: err?.message || 'Haberin tamamı alınamadı.' });
    }
  };

  const handleListen = () => {
    const lang = showTranslated ? 'tr-TR' : SPEECH_LANG[article.lang] || 'tr-TR';
    speech.speak(`${displayTitle}. ${plainText}`, lang);
  };

  return (
    <>
      <ReadingProgress targetRef={articleRef} />
      <article ref={articleRef} className="max-w-3xl mx-auto">
        {/* Araç çubuğu */}
        <div className="flex items-center justify-between gap-3 flex-wrap mb-8 border-b border-black dark:border-white pb-3">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
            className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-black dark:text-white hover:opacity-70 transition-opacity"
          >
            <ArrowLeft size={16} /> Geri
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center border border-gray-300 dark:border-gray-700" role="group" aria-label="Yazı boyutu">
              <button type="button" className="icon-btn !p-1.5" onClick={() => changeFontScale(-1)} disabled={fontScale === FONT_SCALES[0]} aria-label="Yazıyı küçült">
                <Minus size={14} />
              </button>
              <span className="text-[11px] font-bold px-1 text-black dark:text-white select-none" aria-hidden="true">
                Aa
              </span>
              <button type="button" className="icon-btn !p-1.5" onClick={() => changeFontScale(1)} disabled={fontScale === FONT_SCALES[FONT_SCALES.length - 1]} aria-label="Yazıyı büyüt">
                <Plus size={14} />
              </button>
            </div>

            <ListenControls speech={speech} onPlay={handleListen} />

            {isForeign &&
              (translateOn ? (
                <button type="button" onClick={() => setWantTranslation(false)} className="btn-outline !px-3" title="Orijinal metni göster">
                  <Undo2 size={14} /> Orijinal ({article.lang.toUpperCase()})
                </button>
              ) : (
                <button type="button" onClick={() => setWantTranslation(true)} className="btn-primary !px-3 !py-2">
                  <Languages size={14} /> Türkçeye çevir
                </button>
              ))}

            {full.status !== 'ready' && (
              <button
                type="button"
                onClick={loadFull}
                disabled={full.status === 'loading'}
                className="btn-outline !px-3"
                title="Haberin tamamını kaynağından okuma modunda getir (görseller ve videolar dahil)"
              >
                {full.status === 'loading' ? <Loader2 size={14} className="animate-spin" /> : <BookOpen size={14} />} Tamamını oku
              </button>
            )}

            <BookmarkButton item={article} size={18} className="px-2" />
          </div>
        </div>

        {(translation.status === 'error' && translateOn) || full.status === 'error' ? (
          <p role="alert" className="mb-6 text-sm text-accent-600 dark:text-accent-400 border border-accent-400 bg-accent-50 dark:bg-accent-700/10 px-4 py-2">
            {full.status === 'error' ? full.error : translation.error}
          </p>
        ) : null}

        <header className="mb-10 text-center border-b-2 border-black dark:border-white pb-8">
          <div className="text-xs font-bold uppercase tracking-widest text-gray-500 mb-6 flex flex-wrap items-center justify-center gap-3">
            <Link to={`/?kategori=${encodeURIComponent(article.category)}`} className="bg-black text-white dark:bg-white dark:text-black px-2 py-1 hover:opacity-80">
              {categoryLabel(article.category)}
            </Link>
            <span className={`px-2 py-1 border ${sentiment.className}`}>{sentiment.label} haber</span>
            {isForeign && (
              <span className="flex items-center gap-1 bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400 px-2 py-1 border border-yellow-200 dark:border-yellow-800">
                <Sparkles size={10} />
                {showTranslated
                  ? `${LANGUAGE_LABELS[article.lang] || article.lang.toUpperCase()} dilinden çevrildi`
                  : translateOn && translation.status === 'loading'
                    ? 'Çevriliyor…'
                    : `Orijinal dil: ${LANGUAGE_LABELS[article.lang] || article.lang.toUpperCase()}`}
              </span>
            )}
          </div>

          <h1 className="text-3xl md:text-5xl font-serif font-black text-black dark:text-white leading-tight mb-6 text-balance">{displayTitle}</h1>

          {tags.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2 mb-6">
              {tags.map((tag) => (
                <Link
                  key={tag}
                  to={`/?q=${encodeURIComponent(tag)}`}
                  className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-widest text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black px-3 py-1 rounded-full transition-colors"
                >
                  <Tag size={8} /> {tag}
                </Link>
              ))}
            </div>
          )}

          <div className="flex items-center justify-center gap-x-4 gap-y-2 text-sm font-editorial italic text-gray-600 dark:text-gray-400 flex-wrap">
            <span className="not-italic font-sans font-bold uppercase tracking-widest text-xs text-black dark:text-white">{article.sourceName}</span>
            {(() => {
              const byline = full.data?.byline || article.author;
              // Kaynak adıyla aynıysa ("NTV NTV") tekrar etme
              return byline && byline.trim().toLowerCase() !== article.sourceName.toLowerCase() ? <span>{byline}</span> : null;
            })()}
            <time dateTime={article.publishedAt ? new Date(article.publishedAt).toISOString() : undefined} title={timeAgo(article.publishedAt)}>
              {formatDate(article.publishedAt, true)}
            </time>
            <span className="flex items-center gap-1 not-italic font-mono text-xs">
              <Clock size={12} /> {Math.max(article.readingTime, Math.round(plainText.split(/\s+/).length / 200))} dk okuma
            </span>
          </div>
        </header>

        <figure className="mb-10">
          {primaryVideo ? (
            <VideoPlayer video={primaryVideo} poster={article.image} title={displayTitle} sourceUrl={article.link} />
          ) : (
            <SmartImage src={article.image} fallback={article.fallbackImage} alt={article.title} eager className="w-full aspect-[16/9]" />
          )}
          <figcaption className="text-right text-xs font-serif italic text-gray-500 mt-2">
            {primaryVideo ? `Video: ${article.sourceName}` : article.isStockImage ? 'Temsili görsel' : `Görsel: ${article.sourceName}`}
          </figcaption>
        </figure>

        {summaryPoints.length > 0 && (
          <aside className="mb-10 border-l-4 border-black dark:border-white bg-gray-50 dark:bg-dark-card p-6" aria-label="Yapay zeka özeti">
            <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-black dark:text-white mb-4">
              <Sparkles size={14} /> AI Özeti · 3 Maddede
            </h2>
            <ul className="space-y-3 font-editorial text-gray-800 dark:text-gray-200 leading-relaxed">
              {summaryPoints.map((point, i) => (
                <li key={i} className="flex gap-3">
                  <span className="font-serif font-black text-lg leading-6 text-black dark:text-white">{i + 1}.</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[10px] uppercase tracking-widest text-gray-500">Metinden çıkarımsal olarak otomatik oluşturuldu.</p>
          </aside>
        )}

        {full.status === 'loading' && (
          <div className="mb-8 p-5 border border-gray-200 dark:border-dark-border flex items-center gap-3 text-sm text-gray-600 dark:text-gray-400" role="status">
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
            style={{ fontSize: `${1.125 * fontScale}rem` }}
            className="prose dark:prose-invert max-w-none font-editorial leading-loose drop-cap
                       prose-a:text-black dark:prose-a:text-white prose-a:underline-offset-4 prose-img:my-6
                       prose-headings:font-serif prose-headings:font-bold prose-blockquote:border-black dark:prose-blockquote:border-white"
            dangerouslySetInnerHTML={{ __html: displayHtml }}
          />
        ) : (
          <p className="font-editorial leading-loose text-gray-800 dark:text-gray-200" style={{ fontSize: `${1.125 * fontScale}rem` }}>
            {showTranslated ? translation.title : article.summary}
          </p>
        )}

        {extraVideos.map((v, i) => (
          <div key={i} className="mt-8">
            <VideoPlayer video={v} title={`${displayTitle} — video`} sourceUrl={article.link} />
          </div>
        ))}

        {full.data && (
          <p className="mt-8 text-xs text-gray-500 border-t border-gray-200 dark:border-dark-border pt-3 flex items-center gap-2">
            <BookOpen size={12} /> Okuma modu: içerik {full.data.siteName || article.sourceName} sitesinden alındı.{' '}
            <a href={article.link} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              Orijinal sayfa
            </a>
          </p>
        )}

        {isShortContent && full.status !== 'loading' && (
          <div className="mt-12 p-6 bg-gray-50 border border-gray-200 dark:bg-dark-card dark:border-dark-border text-center">
            <h2 className="text-lg font-serif font-bold text-black dark:text-white mb-2 uppercase">Haberin Devamı</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 font-editorial mb-4">
              Yayıncı bu haberin yalnızca özetini paylaşıyor. Tamamını görseller ve videolarla birlikte burada okuma modunda açabilir ya da kaynağında
              okuyabilirsiniz.
            </p>
            <div className="flex justify-center gap-3 flex-wrap">
              <button type="button" onClick={loadFull} className="btn-primary">
                <BookOpen size={14} /> Tamamını burada oku
              </button>
              <a href={article.link} target="_blank" rel="noopener noreferrer" className="btn-outline">
                {article.sourceName} sitesinde oku <ExternalLink size={13} />
              </a>
            </div>
          </div>
        )}

        <div className="mt-14 pt-8 border-t-2 border-black dark:border-white flex flex-col sm:flex-row items-center justify-between gap-6">
          <ShareButtons title={displayTitle} url={article.link || window.location.href} />
          {!isShortContent && (
            <a href={article.link} target="_blank" rel="noopener noreferrer" className="btn-primary">
              Haberin orijinali <ExternalLink size={13} />
            </a>
          )}
        </div>

        {nextArticle && (
          <Link
            to={`/haber/${nextArticle.id}`}
            className="group mt-10 flex items-center justify-between gap-4 border-2 border-black dark:border-white p-5 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors"
          >
            <div className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 group-hover:text-gray-300 dark:group-hover:text-gray-600">Sıradaki haber</span>
              <span className="block font-serif font-bold text-lg leading-snug truncate">
                {(() => {
                  const t = translationMap[nextArticle.id]?.title || nextArticle.title;
                  return shield ? cleanTitle(t) : t;
                })()}
              </span>
            </div>
            <ArrowRight size={20} className="shrink-0 group-hover:translate-x-1 transition-transform" />
          </Link>
        )}
      </article>

      {related.length > 0 && (
        <section className="max-w-6xl mx-auto mt-20" aria-label="İlgili haberler">
          <h2 className="text-2xl font-serif font-bold uppercase tracking-tight text-black dark:text-white border-b-4 border-black dark:border-white pb-3 mb-8">İlgili Haberler</h2>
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
