import { memo } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Languages, Play, Tag } from 'lucide-react';
import SmartImage from './SmartImage';
import BookmarkButton from './BookmarkButton';
import ShareButtons from './ShareButtons';
import { categoryLabel } from '../config/feeds';
import { cleanTitle, SENTIMENT_META } from '../utils/news';
import { timeAgo, formatDate } from '../utils/format';
import { usePreferences } from '../context/PreferencesContext';
import { useItemTranslation } from '../context/TranslationContext';

function Meta({ item, className = '' }) {
  return (
    <div className={`flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-widest text-black dark:text-white ${className}`}>
      <span className="truncate">{item.sourceName}</span>
      <time dateTime={item.publishedAt ? new Date(item.publishedAt).toISOString() : undefined} title={formatDate(item.publishedAt, true)} className="text-gray-500 font-medium normal-case tracking-normal shrink-0">
        {timeAgo(item.publishedAt)}
      </time>
    </div>
  );
}

function Badges({ item, translated }) {
  const sentiment = SENTIMENT_META[translated?.sentiment || item.sentiment] || SENTIMENT_META.neutral;
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 border ${sentiment.className}`}>{sentiment.label}</span>
      {item.video ? (
        <span className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400 font-mono">
          <Play size={10} aria-hidden="true" /> Video
        </span>
      ) : (
        <span className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400 font-mono">
          <Clock size={11} aria-hidden="true" /> {item.readingTime} dk
        </span>
      )}
      {item.lang && item.lang !== 'tr' && (
        <span
          className="flex items-center gap-1 text-[10px] font-bold uppercase text-gray-500 border border-gray-300 dark:border-gray-700 px-1.5 py-0.5"
          title={translated ? `${item.lang.toUpperCase()} dilinden otomatik çevrildi` : 'Yabancı dilde; haber sayfasında Türkçeye çevrilebilir'}
        >
          <Languages size={10} aria-hidden="true" /> {item.lang.toUpperCase()}
          {translated && ' → TR'}
        </span>
      )}
    </div>
  );
}

function Tags({ tags }) {
  if (!tags?.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Etiketler">
      {tags.map((tag) => (
        <li key={tag}>
          <Link
            to={`/?q=${encodeURIComponent(tag)}`}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black px-2 py-0.5 rounded-full transition-colors"
          >
            <Tag size={8} aria-hidden="true" /> {tag}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PlayOverlay({ size = 'md' }) {
  const dim = size === 'lg' ? 'w-16 h-16' : size === 'sm' ? 'w-7 h-7' : 'w-12 h-12';
  return (
    <span className="absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden="true">
      <span className={`${dim} rounded-full bg-black/70 text-white flex items-center justify-center backdrop-blur-sm group-hover:scale-110 transition-transform`}>
        <Play size={size === 'sm' ? 12 : size === 'lg' ? 28 : 20} fill="currentColor" className="ml-0.5" />
      </span>
    </span>
  );
}

function CategoryBadge({ category }) {
  return (
    <span className="absolute bottom-0 left-0 bg-black text-white dark:bg-white dark:text-black px-3 py-1 text-[10px] font-bold uppercase tracking-widest">
      {categoryLabel(category)}
    </span>
  );
}

/**
 * Tüm kart bir bağlantıdır ("stretched link"), içindeki butonlar ve etiketler
 * z-10 ile üstte kalır. Böylece iç içe <a>/<button> sorunu yaşanmaz.
 */
function NewsCard({ item, variant = 'default', eager = false }) {
  const { shield, readIds } = usePreferences();
  const translated = useItemTranslation(item);
  const baseTitle = translated?.title || item.title;
  const title = shield ? cleanTitle(baseTitle) : baseTitle;
  const summary = translated?.summary || item.summary;
  const tags = translated?.tags?.length ? translated.tags : item.tags;
  const isRead = readIds.has(item.id);
  const href = `/haber/${item.id}`;

  if (variant === 'compact') {
    return (
      <article className="group relative flex gap-3 py-3 border-b border-gray-200 dark:border-dark-border last:border-b-0">
        <div className="relative w-20 h-20 shrink-0">
          <SmartImage src={item.image} fallback={item.fallbackImage} alt="" className="w-20 h-20" />
          {item.video && <PlayOverlay size="sm" />}
        </div>
        <div className="min-w-0 flex flex-col">
          <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500">
            {item.sourceName} · {timeAgo(item.publishedAt)}
          </span>
          <h3 className={`font-serif font-bold leading-snug text-black dark:text-white line-clamp-3 group-hover:underline underline-offset-2 ${isRead ? 'opacity-60' : ''}`}>
            <Link to={href} className="after:absolute after:inset-0">{title}</Link>
          </h3>
        </div>
      </article>
    );
  }

  if (variant === 'hero') {
    return (
      <article className="group relative grid md:grid-cols-5 gap-6 md:gap-8">
        <div className="relative md:col-span-3">
          <SmartImage src={item.image} fallback={item.fallbackImage} alt={title} eager className="aspect-[16/10]" imgClassName="group-hover:scale-[1.02] transition-transform duration-700" />
          {item.video && <PlayOverlay size="lg" />}
        </div>
        <div className="md:col-span-2 flex flex-col justify-center gap-4">
          <Meta item={item} className="border-b border-black dark:border-white pb-2" />
          <Badges item={item} translated={translated} />
          <h2 className="text-3xl md:text-4xl lg:text-[2.6rem] font-serif font-black text-black dark:text-white leading-[1.1] text-balance group-hover:underline decoration-2 underline-offset-4">
            <Link to={href} className="after:absolute after:inset-0">{title}</Link>
          </h2>
          <p className="font-editorial text-gray-700 dark:text-gray-300 leading-relaxed line-clamp-4">{summary}</p>
          <Tags tags={tags} />
          <div className="relative z-10 flex items-center gap-4 pt-1">
            <BookmarkButton item={item} withLabel />
            <ShareButtons title={title} url={item.link || window.location.href} compact />
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className={`group relative flex flex-col h-full ${isRead ? 'opacity-70 hover:opacity-100 transition-opacity' : ''}`}>
      <div className="relative">
        <SmartImage src={item.image} fallback={item.fallbackImage} alt="" eager={eager} className="aspect-[16/10]" imgClassName="group-hover:scale-[1.03] transition-transform duration-700" />
        {item.video && <PlayOverlay />}
        <CategoryBadge category={item.category} />
        {isRead && (
          <span className="absolute top-2 right-2 bg-white/90 dark:bg-black/80 text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 text-black dark:text-white">
            Okundu
          </span>
        )}
      </div>
      <div className="flex flex-col flex-grow gap-2.5 pt-4">
        <Meta item={item} />
        <h3 className="text-xl font-serif font-bold text-black dark:text-white leading-tight group-hover:underline decoration-2 underline-offset-4">
          <Link to={href} className="after:absolute after:inset-0">{title}</Link>
        </h3>
        <p className="text-sm font-editorial text-gray-700 dark:text-gray-300 line-clamp-3 leading-relaxed">{summary}</p>
        <Tags tags={tags} />
        <div className="mt-auto pt-3 flex items-center justify-between border-t border-gray-200 dark:border-dark-border">
          <Badges item={item} translated={translated} />
          <div className="relative z-10 flex items-center gap-3">
            <BookmarkButton item={item} />
            <ShareButtons title={title} url={item.link || window.location.href} compact />
          </div>
        </div>
      </div>
    </article>
  );
}

export default memo(NewsCard);
