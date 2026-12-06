import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUp, Flame, Globe2, Languages, RefreshCw, Smile, X } from 'lucide-react';
import NewsCard from '../components/NewsCard';
import SearchBar from '../components/SearchBar';
import { HomeSkeleton } from '../components/Skeletons';
import { categoryLabel } from '../config/feeds';
import { useNews } from '../context/NewsContext';
import { usePreferences } from '../context/PreferencesContext';
import { useTranslationMap } from '../context/TranslationContext';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { cleanTitle, searchNews } from '../utils/news';
import { normalizeTr } from '../utils/text';
import { trendingTopics } from '../utils/summarize';
import { timeAgo } from '../utils/format';

const PAGE_SIZE = 12;
const BREAKING_WINDOW = 60 * 60 * 1000;

function BreakingStrip({ items }) {
  const { shield } = usePreferences();
  const translations = useTranslationMap();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (items.length < 2) return undefined;
    const id = setInterval(() => setIndex((i) => (i + 1) % items.length), 6000);
    return () => clearInterval(id);
  }, [items.length]);

  if (items.length === 0) return null;
  const item = items[index % items.length];

  return (
    <div className="mb-8 flex items-stretch border-2 border-accent-500 bg-accent-50 dark:bg-accent-700/10" role="region" aria-label="Son dakika">
      <span className="flex items-center gap-1.5 bg-accent-500 text-white px-3 text-[11px] font-black uppercase tracking-widest shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" /> Son Dakika
      </span>
      <Link key={item.id} to={`/haber/${item.id}`} className="flex-1 min-w-0 px-3 py-2 text-sm font-semibold text-black dark:text-white hover:underline animate-fadeIn truncate">
        {shield ? cleanTitle(translations[item.id]?.title || item.title) : translations[item.id]?.title || item.title}
        <span className="ml-2 text-xs font-normal text-gray-500">{item.sourceName} · {timeAgo(item.publishedAt)}</span>
      </Link>
      {items.length > 1 && (
        <span className="hidden sm:flex items-center px-3 text-[11px] font-mono text-gray-500 shrink-0">
          {(index % items.length) + 1}/{items.length}
        </span>
      )}
    </div>
  );
}

const Home = () => {
  const { items: rawItems, status, error, refresh, refreshing, fetchedAt, failed, pending, applyPending } = useNews();
  const { autoTranslate, toggleAutoTranslate } = usePreferences();
  const translations = useTranslationMap();
  // Çevrilmiş başlık ve özetler de aransın, gündem konularına katılsın
  const items = useMemo(
    () =>
      rawItems.map((i) => {
        const t = translations[i.id];
        return t ? { ...i, title: t.title, searchText: `${i.searchText} ${normalizeTr(`${t.title} ${t.summary}`)}` } : i;
      }),
    [rawItems, translations]
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const category = searchParams.get('kategori') || 'all';
  const source = searchParams.get('kaynak') || 'all';
  const calmMode = searchParams.get('sakin') === '1';
  const language = searchParams.get('dil') || 'all'; // all | tr | yabanci
  const urlQuery = searchParams.get('q') || '';

  useDocumentTitle(category !== 'all' ? `${categoryLabel(category)} Haberleri` : null);

  const setParam = useCallback(
    (key, value) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value && value !== 'all') next.set(key, value);
          else next.delete(key);
          return next;
        },
        { replace: key === 'q' }
      );
    },
    [setSearchParams]
  );

  // Arama kutusu yerel state'te tutulur, URL'e gecikmeli yazılır (her tuşta geçmişe kayıt düşmesin)
  const [query, setQuery] = useState(urlQuery);
  const lastPushed = useRef(urlQuery);
  useEffect(() => {
    if (urlQuery !== lastPushed.current) {
      lastPushed.current = urlQuery;
      setQuery(urlQuery);
    }
  }, [urlQuery]);
  useEffect(() => {
    // Kırpılmış değer karşılaştırılır: "hava " yazarken URL "hava" olunca kutudaki boşluk silinmesin
    const trimmed = query.trim();
    if (trimmed === lastPushed.current) return undefined;
    const t = setTimeout(() => {
      lastPushed.current = trimmed;
      setParam('q', trimmed);
    }, 300);
    return () => clearTimeout(t);
  }, [query, setParam]);
  const deferredQuery = useDeferredValue(query);

  // "/" kısayolu ile aramaya odaklan
  const searchRef = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const inCategory = useMemo(
    () => (category === 'all' ? items : items.filter((i) => i.category === category)),
    [items, category]
  );

  const sources = useMemo(() => [...new Set(inCategory.map((i) => i.sourceName))].sort((a, b) => a.localeCompare(b, 'tr')), [inCategory]);

  const filtered = useMemo(() => {
    let list = inCategory;
    if (source !== 'all') list = list.filter((i) => i.sourceName === source);
    if (language === 'tr') list = list.filter((i) => i.lang === 'tr');
    if (language === 'yabanci') list = list.filter((i) => i.lang !== 'tr');
    if (calmMode) list = list.filter((i) => (translations[i.id]?.sentiment || i.sentiment) !== 'negative');
    return searchNews(list, deferredQuery);
  }, [inCategory, source, language, calmMode, deferredQuery, translations]);

  const trends = useMemo(() => trendingTopics(inCategory, 8), [inCategory]);

  const breaking = useMemo(() => {
    const now = Date.now();
    return items.filter((i) => i.publishedAt && now - i.publishedAt < BREAKING_WINDOW && i.category !== 'bilim').slice(0, 5);
  }, [items]);

  // Sonsuz kaydırma
  const [visible, setVisible] = useState(PAGE_SIZE);
  const filterKey = `${category}|${source}|${language}|${calmMode}|${deferredQuery}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setVisible(PAGE_SIZE);
  }
  const hasMore = visible < filtered.length;
  const sentinelRef = useRef(null);
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setVisible((v) => v + PAGE_SIZE);
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
    // `visible` değişince yeniden kurulur: gözcü hâlâ görünürdeyse (uzun ekranlar) yükleme sürer
  }, [hasMore, filtered.length, visible]);

  const isSearching = deferredQuery.trim().length > 0;
  const showHero = !isSearching && filtered.length > 0;
  const hero = showHero ? filtered[0] : null;
  const gridItems = filtered.slice(showHero ? 1 : 0, visible);
  const hasActiveFilter = category !== 'all' || source !== 'all' || language !== 'all' || calmMode || isSearching;

  const clearFilters = () => {
    setQuery('');
    lastPushed.current = '';
    setSearchParams({}, { replace: false });
  };

  const today = new Date().toLocaleDateString('tr-TR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  return (
    <>
      {/* Başlık */}
      <div className="mb-8 border-b-4 border-black dark:border-white pb-4 flex flex-col md:flex-row md:justify-between md:items-end gap-4">
        <div>
          <h1 className="text-3xl md:text-5xl font-serif font-bold text-black dark:text-white uppercase tracking-tight">
            {category === 'all' ? 'Manşetler' : categoryLabel(category)}
          </h1>
          <p className="text-gray-600 dark:text-gray-400 font-editorial italic mt-2">
            {category === 'all' ? 'Öne çıkan gelişmeler ve derinlemesine analizler.' : `${categoryLabel(category)} dünyasından en güncel gelişmeler.`}
          </p>
        </div>
        <div className="flex flex-col md:items-end gap-1">
          <span className="text-sm font-bold uppercase tracking-widest text-black dark:text-white">{today}</span>
          {fetchedAt && (
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-gray-500 hover:text-black dark:hover:text-white disabled:opacity-60"
              title="Haberleri şimdi yenile"
            >
              <RefreshCw size={11} className={refreshing ? 'animate-spin' : ''} />
              {refreshing ? 'Güncelleniyor…' : `${timeAgo(fetchedAt)} güncellendi`}
            </button>
          )}
        </div>
      </div>

      {/* Arka planda gelen yeni haberler */}
      {pending && (
        <div className="sticky top-14 z-30 flex justify-center mb-4 pointer-events-none">
          <button type="button" onClick={applyPending} className="pointer-events-auto btn-primary shadow-lg animate-slideUp rounded-full">
            <ArrowUp size={14} /> {pending.newCount} yeni haber
          </button>
        </div>
      )}

      {status === 'ready' && <BreakingStrip items={breaking} />}

      {/* Arama ve filtreler */}
      <div className="flex flex-col md:flex-row gap-3 max-w-3xl mx-auto mb-4 items-stretch md:items-start">
        <div className="flex-grow">
          <SearchBar ref={searchRef} value={query} onChange={setQuery} resultCount={filtered.length} />
        </div>
        <div className="md:w-56 flex-shrink-0">
          <label htmlFor="source-filter" className="sr-only">Kaynak</label>
          <select
            id="source-filter"
            value={source}
            onChange={(e) => setParam('kaynak', e.target.value)}
            className="w-full px-4 py-3 border-2 border-black dark:border-white bg-white dark:bg-dark-bg text-black dark:text-white font-editorial text-sm focus:outline-none cursor-pointer"
          >
            <option value="all">Tüm Kaynaklar</option>
            {sources.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-nowrap md:flex-wrap items-center md:justify-center gap-2 mb-10 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
        <button
          type="button"
          onClick={() => setParam('sakin', calmMode ? null : '1')}
          aria-pressed={calmMode}
          className={`chip ${calmMode ? 'active' : ''}`}
          title="Yapay zeka duygu analizine göre olumsuz haberleri gizler"
        >
          <Smile size={13} /> Sakin Mod
        </button>
        <button
          type="button"
          onClick={() => setParam('dil', language === 'yabanci' ? null : 'yabanci')}
          aria-pressed={language === 'yabanci'}
          className={`chip ${language === 'yabanci' ? 'active' : ''}`}
          title="Yalnızca yabancı basın (Almanca, İngilizce) haberleri"
        >
          <Globe2 size={13} /> Yabancı Basın
        </button>
        <button
          type="button"
          onClick={toggleAutoTranslate}
          aria-pressed={autoTranslate}
          className={`chip ${autoTranslate ? 'active' : ''}`}
          title="Yabancı dildeki başlık ve özetleri otomatik Türkçeye çevir"
        >
          <Languages size={13} /> Otomatik Çeviri
        </button>
        {trends.length > 0 && (
          <>
            <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-gray-500 ml-2 shrink-0">
              <Flame size={13} className="text-accent-500" /> Gündemde:
            </span>
            {trends.map((t) => (
              <button key={t.key} type="button" onClick={() => setQuery(t.label)} className={`chip ${query === t.label ? 'active' : ''}`}>
                #{t.label}
              </button>
            ))}
          </>
        )}
        {hasActiveFilter && (
          <button type="button" onClick={clearFilters} className="chip text-accent-600 dark:text-accent-400">
            <X size={13} /> Filtreleri temizle
          </button>
        )}
      </div>

      {failed.length > 0 && status === 'ready' && (
        <p className="text-center text-[11px] font-mono text-gray-500 -mt-6 mb-8">
          Şu an yanıt vermeyen kaynaklar: {failed.join(', ')} (varsa önbellekteki haberleri gösteriliyor)
        </p>
      )}

      {status === 'loading' && <HomeSkeleton />}

      {status === 'error' && (
        <div className="py-16 flex flex-col items-center justify-center text-center border-2 border-black dark:border-white p-10 max-w-2xl mx-auto">
          <h2 className="text-2xl font-serif font-bold mb-4 text-black dark:text-white uppercase">Teknik Bir Aksaklık</h2>
          <p className="text-gray-700 dark:text-gray-300 font-editorial mb-6">{error}</p>
          <button type="button" onClick={refresh} disabled={refreshing} className="btn-primary">
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Tekrar Dene
          </button>
        </div>
      )}

      {status === 'ready' && filtered.length === 0 && (
        <div className="py-20 flex flex-col items-center justify-center text-center">
          <h2 className="text-2xl font-serif font-bold mb-2 text-black dark:text-white">Haber Bulunamadı</h2>
          <p className="text-gray-600 dark:text-gray-400 font-editorial mb-6">
            {isSearching ? `“${deferredQuery}” ile eşleşen haber bulunamadı.` : 'Bu filtrelerle eşleşen bir içerik bulunmuyor.'}
          </p>
          <button type="button" onClick={clearFilters} className="btn-outline">Tüm haberleri göster</button>
        </div>
      )}

      {status === 'ready' && filtered.length > 0 && (
        <>
          {hero && (
            <section aria-label="Manşet" className="mb-12 pb-10 border-b-4 border-black dark:border-white">
              <NewsCard item={hero} variant="hero" />
            </section>
          )}

          <section aria-label="Haber akışı" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
            {gridItems.map((item, index) => (
              <NewsCard key={item.id} item={item} eager={index < 3} />
            ))}
          </section>

          {hasMore ? (
            <div ref={sentinelRef} className="py-12 flex flex-col items-center justify-center">
              <div className="w-8 h-8 border-2 border-gray-300 border-t-black dark:border-gray-700 dark:border-t-white rounded-full animate-spin" />
              <p className="mt-3 text-xs font-mono uppercase tracking-widest text-gray-500">Daha fazla yükleniyor…</p>
            </div>
          ) : (
            filtered.length > PAGE_SIZE && (
              <div className="py-8 text-center border-t-2 border-black dark:border-white mt-12">
                <p className="text-xs font-mono uppercase tracking-widest text-gray-500 mt-4">
                  — Tüm haberler gösterildi ({filtered.length} haber) —
                </p>
              </div>
            )
          )}
        </>
      )}
    </>
  );
};

export default Home;
