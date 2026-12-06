import { useEffect, useMemo, useState } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, ArrowRightLeft, Cpu, Minus, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import ScenarioPanel from '../components/ScenarioPanel';
import NewsCard from '../components/NewsCard';
import { PageSpinner } from '../components/Skeletons';
import { useMarket } from '../context/MarketContext';
import { useNews } from '../context/NewsContext';
import { usePreferences } from '../context/PreferencesContext';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { CHART_ASSETS, cross, fetchHistory } from '../services/marketService';
import { computeStats, describeTechnicals, PROJECTION_STEPS } from '../utils/indicators';
import { forecastBand } from '../utils/forecast';
import useAsync from '../hooks/useAsync';
import { formatNumber, formatPercent, formatTime, parseLocaleNumber } from '../utils/format';

const RANGES = ['1W', '1M', '3M', 'YTD', '1Y'];
const RANGE_TR = { '1W': '1H', '1M': '1A', '3M': '3A', YTD: 'YB', '1Y': '1Y' };
const CARD_TO_CHART = { USDTRY: 'TRY', EURTRY: 'EUR', EURUSD: 'EUR', GBPTRY: 'GBP', GAUTRY: 'XAU', XAUUSD: 'XAU', BTCUSD: 'BTC', ETHUSD: 'ETH' };
const CARD_KEYS = ['USDTRY', 'EURTRY', 'GBPTRY', 'GAUTRY', 'XAUUSD', 'XAGUSD', 'BTCUSD', 'ETHUSD'];

const CUSTOM_NAMES = {
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
  SOL: 'Solana',
  XAU: 'Ons Altın',
  XAG: 'Ons Gümüş',
  GAU: 'Gram Altın',
};
const POPULAR = ['TRY', 'USD', 'EUR', 'GBP', 'GAU', 'XAU', 'XAG', 'BTC', 'ETH', 'SOL', 'CHF', 'JPY', 'CNY', 'RUB', 'SAR', 'AED'];

let displayNames = null;
try {
  displayNames = new Intl.DisplayNames(['tr'], { type: 'currency' });
} catch {
  displayNames = null;
}
const currencyName = (code) => CUSTOM_NAMES[code] || (displayNames ? displayNames.of(code) : code) || code;

function ChangeBadge({ value, suffix = '' }) {
  if (value == null) return <span className="text-[11px] font-mono text-gray-400">—</span>;
  const up = value > 0.005;
  const down = value < -0.005;
  const Icon = up ? TrendingUp : down ? TrendingDown : Minus;
  const color = up ? 'text-green-600 dark:text-green-400' : down ? 'text-red-600 dark:text-red-400' : 'text-gray-400';
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-mono tabular ${color}`}>
      <Icon size={12} /> {formatPercent(value)}
      {suffix}
    </span>
  );
}

function Converter({ rates }) {
  const [amount, setAmount] = useState('1000');
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState('TRY');

  const codes = useMemo(() => {
    const all = Object.keys(rates);
    const popular = POPULAR.filter((c) => all.includes(c));
    const rest = all.filter((c) => !popular.includes(c)).sort();
    return { popular, rest };
  }, [rates]);

  // "10.000", "1.250,50" (TR) ve "1,250.50" (EN) biçimlerinin hepsi desteklenir
  const numeric = parseLocaleNumber(amount) ?? 0;
  const rate = cross(rates, from, to);
  const result = rate == null ? null : numeric * rate;

  const options = (
    <>
      <optgroup label="Popüler">
        {codes.popular.map((c) => (
          <option key={c} value={c}>{c} · {currencyName(c)}</option>
        ))}
      </optgroup>
      <optgroup label="Tüm para birimleri">
        {codes.rest.map((c) => (
          <option key={c} value={c}>{c} · {currencyName(c)}</option>
        ))}
      </optgroup>
    </>
  );

  return (
    <section className="panel p-6" aria-labelledby="converter-title">
      <h2 id="converter-title" className="panel-title mb-5 pb-2 border-b border-gray-200 dark:border-dark-border">Kapsamlı Dönüştürücü</h2>
      <div className="space-y-4">
        <div>
          <label htmlFor="conv-amount" className="block text-[11px] font-mono text-gray-600 dark:text-gray-400 mb-1.5">MİKTAR</label>
          <input
            id="conv-amount"
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
            className="input font-mono text-lg"
            placeholder="0"
          />
          <div className="flex gap-1.5 mt-2">
            {['1', '100', '1000', '10000'].map((v) => (
              <button key={v} type="button" onClick={() => setAmount(v)} className={`chip !px-2 !py-1 ${amount === v ? 'active' : ''}`}>
                {Number(v).toLocaleString('tr-TR')}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div>
            <label htmlFor="conv-from" className="block text-[11px] font-mono text-gray-600 dark:text-gray-400 mb-1.5">KAYNAK</label>
            <select id="conv-from" value={from} onChange={(e) => setFrom(e.target.value)} className="input font-mono text-sm">
              {options}
            </select>
          </div>
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                setFrom(to);
                setTo(from);
              }}
              className="icon-btn border border-gray-300 dark:border-gray-700 rotate-90"
              aria-label="Birimlerin yerini değiştir"
              title="Birimlerin yerini değiştir"
            >
              <ArrowRightLeft size={16} />
            </button>
          </div>
          <div>
            <label htmlFor="conv-to" className="block text-[11px] font-mono text-gray-600 dark:text-gray-400 mb-1.5">HEDEF</label>
            <select id="conv-to" value={to} onChange={(e) => setTo(e.target.value)} className="input font-mono text-sm">
              {options}
            </select>
          </div>
        </div>

        <div className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border p-4 text-center" aria-live="polite">
          <div className="text-xs text-gray-600 dark:text-gray-400 mb-1 font-mono">
            {numeric.toLocaleString('tr-TR')} {currencyName(from)} =
          </div>
          <div className="text-3xl font-serif font-bold text-black dark:text-white break-all tabular">
            {result == null ? '—' : formatNumber(result, { maxDigits: result >= 1000 ? 2 : result >= 1 ? 4 : 8 })}{' '}
            <span className="text-base text-gray-500 dark:text-gray-400">{to}</span>
          </div>
          {rate != null && (
            <div className="mt-2 text-[11px] font-mono text-gray-500">
              1 {from} = {formatNumber(rate, { maxDigits: rate >= 1 ? 4 : 8 })} {to}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function PriceChart({ asset, range, theme }) {
  const [state, setState] = useState({ status: 'loading', data: [], error: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, status: 'loading' }));
    fetchHistory(asset, range, { signal: controller.signal })
      .then((data) => setState({ status: 'ready', data, error: null }))
      .catch((err) => {
        if (!controller.signal.aborted) setState({ status: 'error', data: [], error: err.message });
      });
    return () => controller.abort();
  }, [asset, range, reloadKey]);

  const history = state.data;
  // Projeksiyon modeli uzun geçmişle eğitilir (görüntülenen aralıktan bağımsız; senaryo paneliyle aynı veri)
  const meta = CHART_ASSETS.find((a) => a.code === asset);
  const longRange = meta?.kind === 'fx' ? '3Y' : '1Y';
  const long = useAsync((signal) => fetchHistory(asset, longRange, { signal }), `${asset}:${longRange}`);
  const projection = useMemo(() => {
    const steps = PROJECTION_STEPS[range] ?? 0;
    if (!steps || !history.length || !long.data?.length) return [];
    const last = history[history.length - 1];
    const stepMs = meta?.kind === 'fx' ? (7 / 5) * 86400000 : 86400000; // döviz: iş günü
    return forecastBand(long.data.map((p) => p.value), steps).map((b, i) => ({
      t: last.t + (i + 1) * stepMs,
      forecast: b.median,
      band: [b.low, b.high],
    }));
  }, [history, long.data, range, meta?.kind]);
  const chartData = useMemo(() => {
    if (!history.length) return [];
    const last = history[history.length - 1];
    return [
      ...history.slice(0, -1).map((p) => ({ t: p.t, actual: p.value })),
      // Projeksiyon çizgisi son gerçek noktadan başlasın
      { t: last.t, actual: last.value, ...(projection.length ? { forecast: last.value, band: [last.value, last.value] } : {}) },
      ...projection,
    ];
  }, [history, projection]);

  const stats = useMemo(() => computeStats(history.map((p) => p.value)), [history]);
  const assetMeta = CHART_ASSETS.find((a) => a.code === asset);
  const dark = theme === 'dark';
  const colors = {
    grid: dark ? '#2a2a2a' : '#e5e7eb',
    axis: dark ? '#9ca3af' : '#6b7280',
    line: dark ? '#60a5fa' : '#2563eb',
    forecast: '#16a34a',
    tooltipBg: dark ? '#111' : '#fff',
    tooltipBorder: dark ? '#333' : '#d1d5db',
    tooltipText: dark ? '#fff' : '#111',
  };
  const isMonthly = range === '1Y' || range === 'YTD';
  const fmtDate = (t) =>
    new Date(t).toLocaleDateString('tr-TR', isMonthly ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });

  return (
    <>
      <div className="h-[380px] relative">
        {state.status === 'loading' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/60 dark:bg-dark-card/60">
            <div className="w-8 h-8 border-2 border-gray-300 border-t-black dark:border-gray-700 dark:border-t-white rounded-full animate-spin" />
          </div>
        )}
        {state.status === 'error' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 text-sm text-gray-500 font-mono text-center px-6">
            Geçmiş veri şu an alınamadı ({state.error}).
            <button type="button" className="btn-outline" onClick={() => setReloadKey((k) => k + 1)}>
              <RefreshCw size={13} /> Tekrar dene
            </button>
          </div>
        )}
        {chartData.length > 0 && (
          <ResponsiveContainer width="100%" height={380} initialDimension={{ width: 800, height: 380 }}>
            <ComposedChart data={chartData} margin={{ top: 5, right: 8, left: 0, bottom: 5 }}>
              <defs>
                <linearGradient id="confidenceFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={colors.forecast} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={colors.forecast} stopOpacity={0.05} />
                </linearGradient>
                <linearGradient id="actualFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={colors.line} stopOpacity={0.18} />
                  <stop offset="100%" stopColor={colors.line} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={fmtDate}
                stroke={colors.axis}
                tick={{ fill: colors.axis, fontSize: 11 }}
                tickMargin={10}
                axisLine={false}
                tickLine={false}
                minTickGap={28}
              />
              <YAxis
                domain={['auto', 'auto']}
                stroke={colors.axis}
                tick={{ fill: colors.axis, fontSize: 11 }}
                tickFormatter={(v) => (v >= 10000 ? `${(v / 1000).toFixed(0)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(v >= 10 ? 1 : 3))}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                contentStyle={{ backgroundColor: colors.tooltipBg, border: `1px solid ${colors.tooltipBorder}`, borderRadius: 0 }}
                itemStyle={{ color: colors.tooltipText, fontWeight: 600 }}
                labelStyle={{ color: colors.axis, marginBottom: 4, fontSize: 12 }}
                labelFormatter={(t) => new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}
                formatter={(value, name) => {
                  if (value == null) return ['—', name];
                  if (Array.isArray(value)) return [`${formatNumber(value[0])} – ${formatNumber(value[1])}`, name];
                  return [formatNumber(value), name];
                }}
              />
              <Area type="monotone" dataKey="actual" stroke="none" fill="url(#actualFill)" legendType="none" tooltipType="none" isAnimationActive={false} />
              <Area type="monotone" dataKey="band" stroke="none" fill="url(#confidenceFill)" name="%80 olasılık aralığı" isAnimationActive={false} />
              <Line type="monotone" dataKey="actual" name="Gerçek veri" stroke={colors.line} strokeWidth={2} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
              <Line type="monotone" dataKey="forecast" name="Model medyanı" stroke={colors.forecast} strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
      {/* HTML gösterge: dar ekranda iki satıra kaysa da eksen etiketleriyle çakışmaz */}
      {chartData.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-1 text-[11px]" style={{ color: colors.axis }}>
          <li className="flex items-center gap-1.5">
            <span className="w-4 h-0.5" style={{ backgroundColor: colors.line }} aria-hidden="true" /> Gerçek veri
          </li>
          {chartData.some((d) => d.forecast != null) && (
            <>
              <li className="flex items-center gap-1.5">
                <span className="w-4 border-t-2 border-dashed" style={{ borderColor: colors.forecast }} aria-hidden="true" /> Model medyanı
              </li>
              <li className="flex items-center gap-1.5">
                <span className="w-3 h-2.5" style={{ backgroundColor: colors.forecast, opacity: 0.25 }} aria-hidden="true" /> %80 olasılık aralığı
              </li>
            </>
          )}
        </ul>
      )}

      {stats && (
        <dl className="mt-6 grid grid-cols-3 sm:grid-cols-6 gap-3 text-center">
          {[
            ['Son', formatNumber(stats.current)],
            ['Değişim', formatPercent(stats.change)],
            ['En yüksek', formatNumber(stats.high)],
            ['En düşük', formatNumber(stats.low)],
            ['Volatilite', `%${stats.volatility.toFixed(2)}`],
            ['RSI (14)', stats.rsi != null ? stats.rsi.toFixed(0) : '—'],
          ].map(([label, value]) => (
            <div key={label} className="border border-gray-200 dark:border-dark-border py-2 px-1">
              <dt className="text-[10px] font-bold uppercase tracking-widest text-gray-500">{label}</dt>
              <dd className="font-mono text-sm text-black dark:text-white tabular mt-0.5">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-4 flex items-center justify-between text-[11px] text-gray-500 font-mono gap-2 flex-wrap">
        <span>Kaynak: {assetMeta?.kind === 'coin' ? 'CoinGecko' : 'Frankfurter (Avrupa Merkez Bankası)'}</span>
        {(PROJECTION_STEPS[range] ?? 0) > 0 ? (
          <span className="text-green-700 dark:text-green-400 border border-green-600/30 px-2 py-1 bg-green-600/10">
            Kesikli çizgi: model medyanı · gölge: %80 olasılık aralığı (FHS Monte Carlo)
          </span>
        ) : (
          <span className="border border-gray-500/30 px-2 py-1">1Y aralığında projeksiyon gösterilmiyor</span>
        )}
      </div>

      <section className="mt-6 pt-6 border-t border-gray-200 dark:border-dark-border relative overflow-hidden" aria-labelledby="ai-analysis">
        <Cpu size={90} className="absolute -top-2 right-0 opacity-[0.06] text-black dark:text-white" aria-hidden="true" />
        <h3 id="ai-analysis" className="panel-title mb-3 flex items-center gap-2">
          <Activity size={16} /> AI Teknik Analiz
        </h3>
        <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed font-editorial relative">
          {state.status === 'ready' ? describeTechnicals(stats, assetMeta?.label || asset, range) : 'Analiz için veri bekleniyor…'}
        </p>
        <span className="inline-block mt-4 text-[10px] uppercase tracking-widest text-accent-600 dark:text-accent-400 font-bold border border-accent-500/30 bg-accent-500/10 px-2 py-1">
          Yatırım tavsiyesi değildir
        </span>
      </section>
    </>
  );
}

const Finance = () => {
  useDocumentTitle('Finans Merkezi');
  const { snapshot, rates, quoteMap, status, refreshing, refresh } = useMarket();
  const { items } = useNews();
  const { theme } = usePreferences();
  const [asset, setAsset] = useState('TRY');
  const [range, setRange] = useState('1M');

  const marketNews = useMemo(() => items.filter((i) => i.category === 'ekonomi' || i.category === 'kripto').slice(0, 6), [items]);

  if (!rates && status === 'loading') return <PageSpinner label="Piyasalar yükleniyor..." />;

  if (!rates) {
    return (
      <div className="py-20 text-center">
        <h1 className="text-2xl font-serif font-bold mb-4 text-black dark:text-white uppercase">Piyasa verisine ulaşılamadı</h1>
        <button type="button" onClick={refresh} className="btn-primary">
          <RefreshCw size={14} /> Tekrar dene
        </button>
      </div>
    );
  }

  const cards = CARD_KEYS.map((k) => quoteMap[k]).filter(Boolean);

  return (
    <div>
      <PageHeader
        title="Finans Merkezi"
        subtitle="Döviz, altın ve kripto piyasalarında anlık görünüm."
        live
        right={
          <>
            {snapshot?.updatedAt && (
              <span className="text-[11px] font-mono text-gray-500">Son güncelleme: {formatTime(snapshot.updatedAt)}</span>
            )}
            <button type="button" onClick={refresh} disabled={refreshing} className="btn-outline !py-1.5">
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> {refreshing ? 'Yenileniyor' : 'Yenile'}
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mb-10">
        {cards.map((q) => {
          const chartCode = CARD_TO_CHART[q.key];
          const active = chartCode && chartCode === asset;
          const digits = q.value >= 1000 ? 0 : q.value >= 100 ? 2 : 4;
          return (
            <button
              key={q.key}
              type="button"
              disabled={!chartCode}
              onClick={() => chartCode && setAsset(chartCode)}
              className={`text-left panel p-4 md:p-5 transition-colors disabled:cursor-default ${
                active ? '!border-black dark:!border-white shadow-[4px_4px_0_0] shadow-black dark:shadow-white' : 'hover:border-gray-400 dark:hover:border-gray-500'
              }`}
              aria-pressed={active}
            >
              <div className="text-[11px] text-gray-600 dark:text-gray-400 font-bold uppercase tracking-widest mb-2">{q.label}</div>
              <div className="text-xl md:text-2xl font-serif font-bold text-black dark:text-white tabular">
                {q.unit === '$' && '$'}
                {formatNumber(q.value, { maxDigits: digits, minDigits: Math.min(2, digits) })}
                {q.unit === '₺' && <span className="text-base ml-1">₺</span>}
              </div>
              <div className="mt-1">
                <ChangeBadge value={q.change} suffix={q.key.includes('BTC') || q.key.includes('ETH') ? ' · 24s' : ' · günlük'} />
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8 min-w-0">
        <div className="panel p-5 md:p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <label htmlFor="chart-asset" className="sr-only">Grafik varlığı</label>
            <select
              id="chart-asset"
              value={asset}
              onChange={(e) => setAsset(e.target.value)}
              className="input !w-auto font-bold uppercase tracking-widest"
            >
              {CHART_ASSETS.map((a) => (
                <option key={a.code} value={a.code}>{a.label}</option>
              ))}
            </select>
            <div className="flex items-center border border-gray-200 dark:border-dark-border" role="group" aria-label="Zaman aralığı">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  aria-pressed={range === r}
                  className={`px-3 md:px-4 py-2 text-xs font-bold uppercase tracking-widest transition-colors ${
                    range === r ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white'
                  }`}
                >
                  {RANGE_TR[r]}
                </button>
              ))}
            </div>
          </div>
          <PriceChart asset={asset} range={range} theme={theme} />
        </div>
        <ScenarioPanel asset={asset} />
        </div>

        <div className="space-y-8">
          <Converter rates={rates} />
          {marketNews.length > 0 && (
            <section className="panel p-6" aria-labelledby="market-news">
              <h2 id="market-news" className="panel-title mb-2 pb-2 border-b border-gray-200 dark:border-dark-border">Piyasa Haberleri</h2>
              <div>
                {marketNews.map((item) => (
                  <NewsCard key={item.id} item={item} variant="compact" />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

export default Finance;
