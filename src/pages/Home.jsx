import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, ArrowUp, RefreshCw, X } from 'lucide-react';
import NewsCard from '../components/NewsCard';
import WeatherWidget from '../components/WeatherWidget';
import { HomeSkeleton } from '../components/Skeletons';
import { categoryLabel, FEEDS } from '../config/feeds';
import { useNews } from '../context/NewsContext';
import { useMarket } from '../context/MarketContext';
import { usePreferences } from '../context/PreferencesContext';
import { useTranslationMap } from '../context/TranslationContext';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { cleanTitle, searchNews } from '../utils/news';
import { normalizeTr } from '../utils/text';
import { trendingTopics } from '../utils/summarize';
import { formatNumber, formatPercent, timeAgo } from '../utils/format';

const PAGE_SIZE = 12;
const BREAKING_WINDOW = 60 * 60 * 1000;
const SOURCE_COUNT = new Set(FEEDS.map((f) => f.sourceName)).size;
const BOARD_KEYS = ['USDTRY', 'EURTRY', 'GAUTRY', 'BTCUSD'];

/** Kare düğmeli aç/kapa (Sakin mod, Yabancı basın, Otomatik çeviri) */
function Switch({ on, onClick, children, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      title={title}
      className={`inline-flex items-center gap-2.5 min-h-[44px] text-[13px] font-semibold transition-colors ${on ? 'text-black dark:text-white' : 'text-gray-700 dark:text-gray-400 hover:text-black dark:hover:text-white'}`}
    >
      <span className={`relative w-[34px] h-[18px] border-[1.5px] border-black dark:border-gray-300 ${on ? 'bg-black dark:bg-hl dark:border-hl' : ''}`} aria-hidden="true">
        <span className={`absolute top-[2px] w-[11px] h-[11px] transition-all ${on ? 'left-[17px] bg-paper dark:bg-ink' : 'left-[2px] bg-black dark:bg-gray-300'}`} />
      </span>
      {children}
    </button>
  );
}

function SectionHead({ children, right, className = '' }) {
  return (
    <div className={`flex items-end justify-between gap-4 min-h-[44px] pb-3 border-b-2 border-black dark:border-gray-200 ${className}`}>
      <h2 className="kicker text-[15px] flex items-center gap-3">{children}</h2>
      {right}
    </div>
  );
}

/** Son bir saatin gelişmeleri: siyah bant, zaman damgalı sütunlar. */
function BreakingBand({ items }) {
  const { shield } = usePreferences();
  const translations = useTranslationMap();
  if (items.length === 0) return null;
  const titleOf = (item) => {
    const t = translations[item.id]?.title || item.title;
    return shield ? cleanTitle(t) : t;
  };

  return (
    <section aria-labelledby="breaking-title" className="bg-black text-white dark:bg-dark-card dark:border-y dark:border-dark-border">
      <div className="wrap py-7 flex flex-col lg:flex-row gap-6 lg:gap-0">
        <div className="lg:w-[180px] lg:pr-6 shrink-0">
          <h2 id="breaking-title" className="kicker !text-[15px] text-accent-400 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-accent-400 animate-pulse" aria-hidden="true" /> Son dakika
          </h2>
          <p className="mt-2 text-[13px] text-gray-400">Son 1 saatte {items.length} gelişme</p>
        </div>
        <ol className="flex-1 min-w-0 grid sm:grid-cols-2 xl:grid-cols-4 gap-y-6">
          {items.map((item, i) => (
            <li key={item.id} className="sm:pl-5 sm:pr-3 sm:border-l border-gray-700">
              <time className={`cond font-extrabold text-[26px] leading-none tabular block ${i === 0 ? 'text-accent-400' : ''}`} dateTime={new Date(item.publishedAt).toISOString()}>
                {new Date(item.publishedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
              </time>
              <Link to={`/haber/${item.id}`} className="block mt-2.5 font-serif font-semibold text-lg leading-snug hover:underline underline-offset-4 line-clamp-3">
                {titleOf(item)}
              </Link>
              <span className="block mt-2 text-xs text-gray-400">
                {item.sourceName}
                {item.lang && item.lang !== 'tr' ? ` · ${item.lang.toUpperCase()}${translations[item.id] ? ' → TR' : ''}` : ''}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Piyasalar + haberlerin duygu dağılımı: gerçek veriden "veri masası" bandı. */
function DataBand({ items }) {
  const { quoteMap } = useMarket();
  const translations = useTranslationMap();
  const board = BOARD_KEYS.map((k) => quoteMap[k]).filter(Boolean);
  const mood = useMemo(() => {
    const counts = { positive: 0, neutral: 0, negative: 0 };
    for (const i of items) counts[translations[i.id]?.sentiment || i.sentiment || 'neutral']++;
    const total = items.length || 1;
    return [
      { key: 'positive', label: 'Pozitif', n: counts.positive, pct: counts.positive / total, bar: 'bg-hl' },
      { key: 'neutral', label: 'Nötr', n: counts.neutral, pct: counts.neutral / total, bar: 'bg-gray-300' },
      { key: 'negative', label: 'Negatif', n: counts.negative, pct: counts.negative / total, bar: 'bg-down' },
    ];
  }, [items, translations]);

  if (board.length === 0 && items.length === 0) return null;

  return (
    <section aria-label="Veri masası" className="dark bg-dark-bg text-gray-100 dark:bg-dark-card">
      <div className="wrap py-10 grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-12">
        {board.length > 0 && (
          <div className="min-w-0">
            <SectionHead right={<Link to="/finans" className="text-[13px] font-bold text-hl hover:underline min-h-[32px] inline-flex items-center">Finans Merkezi →</Link>}>
              Piyasalar
            </SectionHead>
            <div className="grid grid-cols-2 sm:grid-cols-4">
              {board.map((q) => {
                const dir = q.change == null ? 0 : q.change > 0.005 ? 1 : q.change < -0.005 ? -1 : 0;
                const digits = q.value >= 1000 ? 0 : 2;
                return (
                  <Link key={q.key} to="/finans" className="flex flex-col gap-1.5 pt-5 pr-4 group">
                    <span className="kicker !text-xs text-gray-400">{q.label}</span>
                    <span className="cond font-extrabold text-[36px] sm:text-[40px] leading-none tabular group-hover:text-hl transition-colors">
                      {q.unit === '$' ? '$' : ''}
                      {formatNumber(q.value, { maxDigits: digits, minDigits: digits })}
                    </span>
                    {q.change != null && (
                      <span className={`cond font-bold text-[15px] tabular ${dir > 0 ? 'text-hl' : dir < 0 ? 'text-down' : 'text-gray-400'}`}>
                        {dir > 0 ? '▲' : dir < 0 ? '▼' : '•'} {formatPercent(Math.abs(q.change))}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
        {items.length > 0 && (
          <div className="min-w-0">
            <SectionHead right={<span className="text-xs text-gray-400">{items.length} haber · AI duygu analizi</span>}>Gündemin tonu</SectionHead>
            <ul className="mt-5 flex flex-col gap-3.5">
              {mood.map((m) => (
                <li key={m.key} className="grid grid-cols-[80px_minmax(0,1fr)_52px] gap-3.5 items-center">
                  <span className="font-serif font-bold text-[17px]">{m.label}</span>
                  <span className="h-3.5 bg-gray-800" aria-hidden="true">
                    <span className={`block h-3.5 ${m.bar}`} style={{ width: `${Math.max(m.pct * 100, 1)}%` }} />
                  </span>
                  <span className="cond font-extrabold text-[22px] text-right tabular">%{Math.round(m.pct * 100)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-gray-400">Olumsuz haberleri gizlemek için “Sakin mod”u açabilirsiniz.</p>
          </div>
        )}
      </div>
    </section>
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
  const query = useDeferredValue((searchParams.get('q') || '').trim());

  useDocumentTitle(category !== 'all' ? `${categoryLabel(category)} Haberleri` : null);

  const setParam = useCallback(
    (key, value) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (value && value !== 'all') next.set(key, value);
        else next.delete(key);
        return next;
      });
    },
    [setSearchParams]
  );

  // Video sekmesi kategoriden bağımsız tüm videoları gösterir (ör. otomotiv YouTube kanalları)
  const inCategory = useMemo(
    () => (category === 'all' ? items : items.filter((i) => i.category === category || (category === 'video' && i.video))),
    [items, category]
  );
  const sources = useMemo(() => [...new Set(inCategory.map((i) => i.sourceName))].sort((a, b) => a.localeCompare(b, 'tr')), [inCategory]);

  const filtered = useMemo(() => {
    let list = inCategory;
    if (source !== 'all') list = list.filter((i) => i.sourceName === source);
    if (language === 'tr') list = list.filter((i) => i.lang === 'tr');
    if (language === 'yabanci') list = list.filter((i) => i.lang !== 'tr');
    if (calmMode) list = list.filter((i) => (translations[i.id]?.sentiment || i.sentiment) !== 'negative');
    return searchNews(list, query);
  }, [inCategory, source, language, calmMode, query, translations]);

  const trends = useMemo(() => trendingTopics(inCategory, 6), [inCategory]);
  const trendLabels = useMemo(() => trends.map((t) => t.label), [trends]);

  const breaking = useMemo(() => {
    const now = Date.now();
    return items.filter((i) => i.publishedAt && now - i.publishedAt < BREAKING_WINDOW && i.category !== 'bilim').slice(0, 4);
  }, [items]);

  const isSearching = query.length > 0;
  const hasActiveFilter = category !== 'all' || source !== 'all' || language !== 'all' || calmMode || isSearching;

  // Manşet, öne çıkanlar ve yabancı basın aynı haberi tekrar göstermesin
  const layout = useMemo(() => {
    if (isSearching) return { hero: null, featured: [], foreign: [], rest: filtered };
    const [hero, ...others] = filtered;
    const featured = others.slice(0, 3);
    const used = new Set([hero?.id, ...featured.map((i) => i.id)]);
    const foreign = language === 'tr' ? [] : others.filter((i) => !used.has(i.id) && i.lang && i.lang !== 'tr').slice(0, 4);
    foreign.forEach((i) => used.add(i.id));
    return { hero, featured, foreign, rest: filtered.filter((i) => !used.has(i.id)) };
  }, [filtered, isSearching, language]);

  // Sonsuz kaydırma
  const [visible, setVisible] = useState(PAGE_SIZE);
  const filterKey = `${category}|${source}|${language}|${calmMode}|${query}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setVisible(PAGE_SIZE);
  }
  const gridItems = layout.rest.slice(0, visible);
  const hasMore = visible < layout.rest.length;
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
  }, [hasMore, layout.rest.length, visible]);

  const clearFilters = () => setSearchParams({}, { replace: false });
  const today = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const todayShort = new Date().toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric', month: 'long' });

  return (
    <>
      {/* Künye + okuma tercihleri */}
      <div className="border-b border-gray-200 dark:border-dark-border">
        <div className="wrap flex flex-col lg:flex-row lg:items-center justify-between gap-x-6 gap-y-1 py-1.5">
          <div className="flex items-center gap-x-4 min-h-[44px] min-w-0 overflow-hidden whitespace-nowrap">
            <span className="kicker !text-xs text-gray-700 dark:text-gray-300 tracking-[0.08em]">
              <span className="sm:hidden">{todayShort}</span>
              <span className="hidden sm:inline">{today}</span>
            </span>
            <WeatherWidget />
            {fetchedAt && (
              <button
                type="button"
                onClick={refresh}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 kicker !text-xs text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white disabled:opacity-60 min-h-[32px]"
                title={`${timeAgo(fetchedAt)} güncellendi · şimdi yenile`}
              >
                <RefreshCw size={11} className={refreshing ? 'animate-spin' : ''} />
                {refreshing ? 'Güncelleniyor…' : (
                  <>
                    <span className="hidden sm:inline">{SOURCE_COUNT} kaynak · </span>
                    {timeAgo(fetchedAt)}
                    <span className="hidden 2xl:inline"> güncellendi</span>
                  </>
                )}
              </button>
            )}
          </div>
          <div className="flex items-center gap-x-5 flex-nowrap lg:shrink-0 -mx-5 px-5 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar whitespace-nowrap">
            <Switch on={calmMode} onClick={() => setParam('sakin', calmMode ? null : '1')} title="Yapay zeka duygu analizine göre olumsuz haberleri gizler">
              Sakin mod
            </Switch>
            <Switch on={language === 'yabanci'} onClick={() => setParam('dil', language === 'yabanci' ? null : 'yabanci')} title="Yalnızca yabancı basın (Almanca, İngilizce) haberleri">
              Yabancı basın
            </Switch>
            <Switch on={autoTranslate} onClick={toggleAutoTranslate} title="Yabancı dildeki başlık ve özetleri otomatik Türkçeye çevir">
              Otomatik çeviri
            </Switch>
            <label className="inline-flex items-center gap-1.5 min-h-[44px] text-[13px] font-semibold text-gray-700 dark:text-gray-400">
              Kaynak
              <select
                value={source}
                onChange={(e) => setParam('kaynak', e.target.value)}
                className="bg-transparent font-bold text-black dark:text-white focus:outline-none cursor-pointer max-w-[160px]"
              >
                <option value="all">Tümü</option>
                {sources.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>

      {/* Arka planda gelen yeni haberler */}
      {pending && (
        <div className="sticky top-16 z-30 flex justify-center pointer-events-none h-0">
          <button type="button" onClick={applyPending} className="pointer-events-auto btn-accent mt-3 animate-slideUp">
            <ArrowUp size={14} /> {pending.newCount} yeni haber
          </button>
        </div>
      )}

      {(isSearching || hasActiveFilter) && status === 'ready' && (
        <div className="wrap pt-8 flex items-end justify-between gap-4 flex-wrap">
          <div>
            {isSearching ? (
              <h1 className="font-serif font-extrabold text-3xl md:text-5xl tracking-[-0.02em] text-black dark:text-white" aria-live="polite">
                “<span className="mark">{query}</span>” için {filtered.length} sonuç
              </h1>
            ) : (
              <h1 className="font-serif font-extrabold text-3xl md:text-5xl tracking-[-0.02em] text-black dark:text-white">
                {category === 'all' ? 'Seçili haberler' : categoryLabel(category)}
              </h1>
            )}
          </div>
          <button type="button" onClick={clearFilters} className="btn-outline">
            <X size={14} /> Filtreleri temizle
          </button>
        </div>
      )}

      {failed.length > 0 && status === 'ready' && (
        <p className="wrap pt-4 text-[11px] text-gray-600 dark:text-gray-400">
          Şu an yanıt vermeyen kaynaklar: {failed.join(', ')} (varsa önbellekteki haberleri gösteriliyor)
        </p>
      )}

      {status === 'loading' && <HomeSkeleton />}

      {status === 'error' && (
        <div className="wrap py-20">
          <div className="max-w-2xl mx-auto text-center border-t-2 border-black dark:border-gray-200 pt-10">
            <h2 className="font-serif font-extrabold text-4xl mb-4 text-black dark:text-white">Teknik bir aksaklık</h2>
            <p className="text-gray-700 dark:text-gray-300 font-serif text-lg mb-8">{error}</p>
            <button type="button" onClick={refresh} disabled={refreshing} className="btn-primary">
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Tekrar dene
            </button>
          </div>
        </div>
      )}

      {status === 'ready' && filtered.length === 0 && (
        <div className="wrap py-24 flex flex-col items-center justify-center text-center">
          <h2 className="font-serif font-extrabold text-4xl mb-3 text-black dark:text-white">Haber bulunamadı</h2>
          <p className="text-gray-700 dark:text-gray-400 font-serif text-lg mb-8">
            {isSearching ? `“${query}” ile eşleşen haber bulunamadı.` : 'Bu filtrelerle eşleşen bir içerik bulunmuyor.'}
          </p>
          <button type="button" onClick={clearFilters} className="btn-outline">Tüm haberleri göster</button>
        </div>
      )}

      {status === 'ready' && filtered.length > 0 && (
        <>
          {layout.hero && (
            <section aria-label="Manşet" className="wrap pt-10 pb-12 lg:pt-12 lg:pb-14">
              <NewsCard item={layout.hero} variant="hero" highlight={trendLabels} />
            </section>
          )}

          {!isSearching && category === 'all' && <BreakingBand items={breaking} />}

          {layout.featured.length > 0 && (
            <section className="wrap py-12 lg:py-14 grid lg:grid-cols-[240px_minmax(0,1fr)] gap-10 lg:gap-12">
              {trends.length > 0 && (
                <aside aria-labelledby="trends-title">
                  <SectionHead>
                    <span id="trends-title">Gündemde</span>
                  </SectionHead>
                  <ol>
                    {trends.map((t, i) => (
                      <li key={t.key}>
                        <button
                          type="button"
                          onClick={() => setParam('q', t.label)}
                          className="w-full flex items-center gap-3.5 min-h-[56px] border-b border-gray-200 dark:border-dark-border text-left group"
                        >
                          <span className={`cond font-extrabold text-[34px] leading-none w-8 text-center tabular ${i === 0 ? 'bg-hl text-ink' : ''}`}>{i + 1}</span>
                          <span className="font-serif font-bold text-lg leading-tight group-hover:underline underline-offset-4">{t.label}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </aside>
              )}
              <div className={`grid sm:grid-cols-2 xl:grid-cols-3 gap-x-8 gap-y-10 ${trends.length ? '' : 'lg:col-span-2'}`}>
                {layout.featured.map((item, index) => (
                  <NewsCard key={item.id} item={item} eager={index < 3} />
                ))}
              </div>
            </section>
          )}

          {!isSearching && !hasActiveFilter && <DataBand items={inCategory} />}

          {layout.foreign.length > 0 && (
            <section aria-labelledby="foreign-title" className="wrap pt-12 lg:pt-14">
              <SectionHead
                right={
                  <button type="button" onClick={() => setParam('dil', 'yabanci')} className="text-[13px] font-bold inline-flex items-center gap-1 min-h-[32px] hover:underline">
                    Tümü <ArrowRight size={14} />
                  </button>
                }
              >
                <span id="foreign-title">Yabancı basından</span>
                {autoTranslate && <span className="hl-chip">Otomatik çeviri açık</span>}
              </SectionHead>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4">
                {layout.foreign.map((item) => (
                  <div key={item.id} className="py-5 sm:pr-6 border-b lg:border-b-0 lg:border-l lg:first:border-l-0 lg:px-6 lg:first:pl-0 border-gray-200 dark:border-dark-border">
                    <NewsCard item={item} variant="text" />
                  </div>
                ))}
              </div>
            </section>
          )}

          {gridItems.length > 0 && (
            <section aria-label="Haber akışı" className="wrap py-12 lg:py-14">
              {!isSearching && <SectionHead className="mb-8">Haber akışı</SectionHead>}
              <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12 ${isSearching ? 'pt-4' : ''}`}>
                {gridItems.map((item, index) => (
                  <NewsCard key={item.id} item={item} eager={isSearching && index < 3} />
                ))}
              </div>

              {hasMore ? (
                <div ref={sentinelRef} className="py-12 flex flex-col items-center justify-center">
                  <div className="w-8 h-8 border-2 border-gray-300 border-t-black dark:border-gray-700 dark:border-t-hl rounded-full animate-spin" />
                  <p className="mt-3 kicker !text-xs text-gray-600">Daha fazla yükleniyor…</p>
                </div>
              ) : (
                filtered.length > PAGE_SIZE && (
                  <p className="mt-14 pt-6 border-t-2 border-black dark:border-gray-200 text-center kicker !text-xs text-gray-600 dark:text-gray-400">
                    Tüm haberler gösterildi ({filtered.length} haber)
                  </p>
                )
              )}
            </section>
          )}
        </>
      )}
    </>
  );
};

export default Home;
