import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Play, Sparkles } from 'lucide-react';
import SmartImage from './SmartImage';
import BookmarkButton from './BookmarkButton';
import ShareButtons from './ShareButtons';
import { categoryLabel } from '../config/feeds';
import { cleanTitle, SENTIMENT_META } from '../utils/news';
import { summarize } from '../utils/summarize';
import { stripHtml, decodeEntities } from '../utils/text';
import { timeAgo, formatDate } from '../utils/format';
import { usePreferences } from '../context/PreferencesContext';
import { useItemTranslation } from '../context/TranslationContext';

/** Başlıkta geçen ilk gündem konusunu fosforlu kalemle işaretler (gerçek konu çıkarımına dayanır). */
function MarkedTitle({ title, terms }) {
  const parts = useMemo(() => {
    if (!terms?.length || !title) return null;
    const lower = title.toLocaleLowerCase('tr-TR');
    for (const term of terms) {
      const t = term.toLocaleLowerCase('tr-TR');
      if (t.length < 3) continue;
      const at = lower.indexOf(t);
      if (at === -1) continue;
      // Kelime başında olmalı ("ai" -> "aile" eşleşmesin)
      if (at > 0 && /[\p{L}\p{N}]/u.test(lower[at - 1])) continue;
      // Türkçe ekleriyle birlikte kelimenin sonuna kadar işaretle ("Bitcoin'in")
      let end = at + t.length;
      while (end < title.length && /[\p{L}\p{N}'’]/u.test(title[end])) end++;
      return [title.slice(0, at), title.slice(at, end), title.slice(end)];
    }
    return null;
  }, [title, terms]);

  if (!parts) return title;
  return (
    <>
      {parts[0]}
      <span className="mark">{parts[1]}</span>
      {parts[2]}
    </>
  );
}

function Sentiment({ item, translated, className = '' }) {
  const s = SENTIMENT_META[translated?.sentiment || item.sentiment] || SENTIMENT_META.neutral;
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span className={`w-2 h-2 ${s.dot}`} aria-hidden="true" />
      {s.label}
    </span>
  );
}

function LangChip({ item, translated }) {
  if (!item.lang || item.lang === 'tr') return null;
  return (
    <span
      className="hl-chip !text-[10px] !px-1.5 !py-[3px]"
      title={translated ? `${item.lang.toUpperCase()} dilinden otomatik çevrildi` : 'Yabancı dilde; haber sayfasında Türkçeye çevrilebilir'}
    >
      {item.lang.toUpperCase()}
      {translated ? ' → TR' : ''}
    </span>
  );
}

function PlayOverlay({ size = 'md' }) {
  const dim = size === 'lg' ? 'w-16 h-16' : size === 'sm' ? 'w-8 h-8' : 'w-12 h-12';
  return (
    <span className="absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden="true">
      <span className={`${dim} bg-black text-white flex items-center justify-center group-hover:bg-hl group-hover:text-ink transition-colors`}>
        <Play size={size === 'sm' ? 13 : size === 'lg' ? 26 : 20} fill="currentColor" className="ml-0.5" />
      </span>
    </span>
  );
}

function Time({ item, className = '' }) {
  return (
    <time dateTime={item.publishedAt ? new Date(item.publishedAt).toISOString() : undefined} title={formatDate(item.publishedAt, true)} className={className}>
      {timeAgo(item.publishedAt)}
    </time>
  );
}

function useCardText(item) {
  const { shield, readIds } = usePreferences();
  const translated = useItemTranslation(item);
  const baseTitle = translated?.title || item.title;
  return {
    translated,
    title: shield ? cleanTitle(baseTitle) : baseTitle,
    summary: translated?.summary || item.summary,
    isRead: readIds.has(item.id),
    href: `/haber/${item.id}`,
  };
}

/** Manşet: dev başlık, AI özeti kartı ve uzun görsel. */
function HeroCard({ item, highlight }) {
  const { translated, title, summary, href } = useCardText(item);
  // Özet maddeleri yalnızca Türkçe tam metin yeterince uzunsa (yabancı metnin özeti yabancı dilde olurdu)
  const points = useMemo(() => {
    if (item.lang && item.lang !== 'tr') return [];
    const text = decodeEntities(stripHtml(item.contentHtml || ''));
    return text.length >= 600 ? summarize(text, { title: item.title, count: 3, maxLength: 180 }) : [];
  }, [item]);

  return (
    <article className="group relative grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-8 lg:gap-12">
      <div className="flex flex-col min-w-0">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="kicker">{categoryLabel(item.category)}</span>
          <span className="w-6 h-0.5 bg-black dark:bg-gray-200" aria-hidden="true" />
          <span className="kicker text-gray-700 dark:text-gray-400">{item.sourceName}</span>
          <span className="w-6 h-0.5 bg-black dark:bg-gray-200" aria-hidden="true" />
          <Time item={item} className="kicker text-gray-700 dark:text-gray-400" />
          {item.lang && item.lang !== 'tr' && (
            <span className="hl-chip">{translated ? `${item.lang.toUpperCase()} → Türkçe` : item.lang.toUpperCase()}</span>
          )}
        </div>
        <h2 className="mt-5 font-serif font-extrabold text-[40px] sm:text-[54px] xl:text-[68px] leading-[0.98] tracking-[-0.028em] text-black dark:text-white text-balance">
          <Link to={href} className="hover:underline decoration-2 underline-offset-[6px]">
            <MarkedTitle title={title} terms={highlight} />
          </Link>
        </h2>
        {summary && (
          <p className="mt-5 font-serif italic text-xl md:text-[23px] leading-snug text-gray-700 dark:text-gray-300 max-w-[640px] line-clamp-4 text-pretty">{summary}</p>
        )}

        {points.length >= 2 && (
          <section aria-label="Yapay zeka özeti" className="mt-7 bg-black text-white dark:bg-dark-card dark:border dark:border-dark-border p-5 md:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h3 className="hl-chip !text-xs">
                <Sparkles size={12} aria-hidden="true" /> AI özeti
              </h3>
              <span className="text-xs text-gray-400">{points.length} madde · metinden çıkarımsal</span>
            </div>
            <ol className="grid gap-5 sm:grid-cols-3">
              {points.map((p, i) => (
                <li key={i} className="flex flex-col gap-2">
                  <span className="cond font-extrabold text-[28px] leading-none text-hl">{String(i + 1).padStart(2, '0')}</span>
                  <span className="font-serif text-base leading-snug line-clamp-5">{p}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        <div className="mt-5 flex items-center justify-between gap-3 text-xs text-gray-600 dark:text-gray-400">
          <div className="flex items-center gap-3 flex-wrap">
            <span>{item.video ? 'Video' : `${item.readingTime} dk okuma`}</span>
            <Sentiment item={item} translated={translated} />
          </div>
          <div className="flex items-center gap-4">
            <BookmarkButton item={item} size={18} withLabel />
            <ShareButtons title={title} url={item.link || window.location.href} compact />
          </div>
        </div>
      </div>

      <Link to={href} className="relative block aspect-[4/3] lg:aspect-auto lg:min-h-[340px]" tabIndex={-1} aria-hidden="true">
        <SmartImage src={item.image} fallback={item.fallbackImage} alt="" eager className="!absolute inset-0 halftone" imgClassName="group-hover:scale-[1.02] transition-transform duration-700" />
        {item.video && <PlayOverlay size="lg" />}
        <span className="absolute left-0 bottom-0 kicker !text-[10px] bg-black text-white px-2 py-1.5">Görsel · {item.sourceName}</span>
      </Link>
    </article>
  );
}

function NewsCard({ item, variant = 'default', eager = false, highlight }) {
  const { translated, title, summary, isRead, href } = useCardText(item);

  if (variant === 'hero') return <HeroCard item={item} highlight={highlight} />;

  if (variant === 'compact') {
    return (
      <article className="group relative grid grid-cols-[minmax(0,1fr)_80px] gap-4 py-4 border-b border-gray-200 dark:border-dark-border last:border-b-0">
        <div className="min-w-0 flex flex-col gap-1.5">
          <span className="kicker !text-[11px] text-gray-600 dark:text-gray-400 flex items-center gap-2">
            {item.sourceName} · <Time item={item} />
            <LangChip item={item} translated={translated} />
          </span>
          <h3 className={`font-serif font-semibold text-[17px] leading-snug text-black dark:text-white line-clamp-3 group-hover:underline underline-offset-2 ${isRead ? 'opacity-60' : ''}`}>
            <Link to={href} className="after:absolute after:inset-0">{title}</Link>
          </h3>
        </div>
        <div className="relative w-20 h-20">
          <SmartImage src={item.image} fallback={item.fallbackImage} alt="" className="w-20 h-20 halftone" />
          {item.video && <PlayOverlay size="sm" />}
        </div>
      </article>
    );
  }

  if (variant === 'text') {
    return (
      <article className="group relative flex flex-col gap-2.5">
        <span className="kicker !text-xs text-gray-600 dark:text-gray-400 flex items-center gap-2">
          {item.sourceName}
          <LangChip item={item} translated={translated} />
        </span>
        <h3 className={`font-serif font-bold text-[21px] leading-tight text-black dark:text-white group-hover:underline decoration-2 underline-offset-4 ${isRead ? 'opacity-60' : ''}`}>
          <Link to={href} className="after:absolute after:inset-0">{title}</Link>
        </h3>
        <Time item={item} className="text-xs text-gray-600 dark:text-gray-400" />
      </article>
    );
  }

  return (
    <article className={`group relative flex flex-col h-full gap-3 ${isRead ? 'opacity-70 hover:opacity-100 transition-opacity' : ''}`}>
      <div className="relative">
        <SmartImage src={item.image} fallback={item.fallbackImage} alt="" eager={eager} className="aspect-[4/3] halftone" imgClassName="group-hover:scale-[1.03] transition-transform duration-700" />
        {item.video && <PlayOverlay />}
        <span className="absolute left-0 bottom-0 kicker !text-[10px] bg-black text-white px-2 py-1.5">{categoryLabel(item.category)}</span>
        {isRead && <span className="absolute top-0 right-0 kicker !text-[10px] bg-paper text-ink px-2 py-1.5">Okundu</span>}
      </div>
      <span className="kicker text-gray-700 dark:text-gray-400 flex items-center gap-2 flex-wrap">
        {item.sourceName} — <Time item={item} />
        <LangChip item={item} translated={translated} />
      </span>
      <h3 className="font-serif font-bold text-[24px] sm:text-[26px] leading-[1.1] tracking-[-0.012em] text-black dark:text-white group-hover:underline decoration-2 underline-offset-4 text-balance">
        <Link to={href} className="after:absolute after:inset-0">{title}</Link>
      </h3>
      {summary && <p className="font-serif text-base leading-normal text-gray-700 dark:text-gray-300 line-clamp-3">{summary}</p>}
      <div className="mt-auto pt-3 flex items-center justify-between gap-2 border-t border-gray-200 dark:border-dark-border text-xs text-gray-600 dark:text-gray-400">
        <div className="flex items-center gap-3 min-w-0">
          <span className="whitespace-nowrap">{item.video ? 'Video' : `${item.readingTime} dk`}</span>
          <Sentiment item={item} translated={translated} />
          {item.tags?.[0] && (
            <Link to={`/?q=${encodeURIComponent((translated?.tags?.[0]) || item.tags[0])}`} onClick={(e) => e.stopPropagation()} className="relative z-10 truncate font-semibold hover:text-black dark:hover:text-white">
              #{(translated?.tags?.[0]) || item.tags[0]}
            </Link>
          )}
        </div>
        <div className="relative z-10 flex items-center gap-3 shrink-0">
          <BookmarkButton item={item} />
          <ShareButtons title={title} url={item.link || window.location.href} compact />
        </div>
      </div>
    </article>
  );
}

export default memo(NewsCard);
