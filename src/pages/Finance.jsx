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
  const color = up ? 'text-hl-700 dark:text-hl' : down ? 'text-down-700 dark:text-down' : 'text-gray-400';
  return (
    <span className={`inline-flex items-center gap-1 cond font-bold text-[15px] tabular ${color}`}>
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
      <h2 id="converter-title" className="font-serif font-extrabold text-[28px] tracking-[-0.02em] text-black dark:text-white mb-5">Dönüştürücü</h2>
      <div className="space-y-4">
        <div>
          <label htmlFor="conv-amount" className="block kicker !text-[11px] text-gray-600 dark:text-gray-400 mb-1.5">MİKTAR</label>
          <input
            id="conv-amount"
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ''))}
            className="input font-bold text-lg tabular"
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
            <label htmlFor="conv-from" className="block kicker !text-[11px] text-gray-600 dark:text-gray-400 mb-1.5">KAYNAK</label>
            <select id="conv-from" value={from} onChange={(e) => setFrom(e.target.value)} className="input font-bold text-sm">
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
            <label htmlFor="conv-to" className="block kicker !text-[11px] text-gray-600 dark:text-gray-400 mb-1.5">HEDEF</label>
            <select id="conv-to" value={to} onChange={(e) => setTo(e.target.value)} className="input font-bold text-sm">
              {options}
            </select>
          </div>
        </div>

        <div className="bg-hl text-ink p-4" aria-live="polite">
          <div className="text-xs font-semibold mb-1">
            {numeric.toLocaleString('tr-TR')} {currencyName(from)} =
          </div>
          <div className="cond font-extrabold text-[40px] leading-none break-all tabular">
            {result == null ? '—' : formatNumber(result, { maxDigits: result >= 1000 ? 2 : result >= 1 ? 4 : 8 })}{' '}
            <span className="text-lg">{to}</span>
          </div>
          {rate != null && (
            <div className="mt-2 text-xs font-semibold">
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
    grid: dark ? '#262623' : '#D4D4CE',
    axis: dark ? '#A3A39C' : '#5E5E59',
    line: dark ? '#6CC6FF' : '#0F0F0E',
    forecast: dark ? '#F4F4F0' : '#0B5E8E',
    tooltipBg: dark ? '#1A1A18' : '#F4F4F0',
    tooltipBorder: dark ? '#3A3A37' : '#0F0F0E',
    tooltipText: dark ? '#F4F4F0' : '#0F0F0E',
  };
  const isMonthly = range === '1Y' || range === 'YTD';
  const fmtDate = (t) =>
    new Date(t).toLocaleDateString('tr-TR', isMonthly ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });

  return (
    <>
      <div className="h-[380px] relative">
        {state.status === 'loading' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-paper/60 dark:bg-dark-bg/60">
            <div className="w-8 h-8 border-2 border-gray-300 border-t-black dark:border-gray-700 dark:border-t-hl rounded-full animate-spin" />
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
          <span className="text-gray-700 border border-gray-300 dark:text-gray-200 dark:border-gray-700 px-2 py-1">
            Kesikli çizgi: model medyanı · gölge: %80 olasılık aralığı (FHS Monte Carlo)
          </span>
        ) : (
          <span className="border border-gray-500/30 px-2 py-1">1Y aralığında projeksiyon gösterilmiyor</span>
        )}
      </div>

      <section className="mt-6 pt-6 border-t border-gray-200 dark:border-dark-border relative overflow-hidden" aria-labelledby="ai-analysis">
                <h3 id="ai-analysis" className="mb-3 flex items-center gap-2.5">
          <span className="hl-chip">AI</span>
          <span className="font-serif font-extrabold text-2xl tracking-[-0.02em] text-black dark:text-white">Teknik analiz</span>
        </h3>
        <p className="font-serif text-[17px] text-gray-700 dark:text-gray-300 leading-relaxed relative">
          {state.status === 'ready' ? describeTechnicals(stats, assetMeta?.label || asset, range) : 'Analiz için veri bekleniyor…'}
        </p>
        <span className="inline-block mt-4 kicker !text-[11px] text-down-700 dark:text-down border border-current px-2 py-1">
          Yatırım tavsiyesi değildir
        </span>
      </section>
    </>
  );
}

/** Sayfa kabı: zemin ve metin rengi sitenin temasını izler (açık temada kâğıt, koyu temada mürekkep). */
function Terminal({ children }) {
  return (
    <div className="min-h-[70vh]">
      <div className="wrap py-10 md:py-12">{children}</div>
    </div>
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

  if (!rates && status === 'loading') {
    return (
      <Terminal>
        <PageSpinner label="Piyasalar yükleniyor..." />
      </Terminal>
    );
  }

  if (!rates) {
    return (
      <Terminal>
      <div className="py-20 text-center">
        <h1 className="font-serif font-extrabold text-4xl mb-6 text-black dark:text-white">Piyasa verisine ulaşılamadı</h1>
        <button type="button" onClick={refresh} className="btn-primary">
          <RefreshCw size={14} /> Tekrar dene
        </button>
      </div>
      </Terminal>
    );
  }

  const cards = CARD_KEYS.map((k) => quoteMap[k]).filter(Boolean);

  return (
    <Terminal>
      <PageHeader
        title="Finans Merkezi"
        subtitle="Döviz, altın ve kripto piyasalarında anlık görünüm."
        live
        right={
          <>
            {snapshot?.updatedAt && (
              <span className="kicker !text-xs text-gray-600 dark:text-gray-400">Son güncelleme {formatTime(snapshot.updatedAt)}</span>
            )}
            <button type="button" onClick={refresh} disabled={refreshing} className="btn-outline">
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> {refreshing ? 'Yenileniyor' : 'Yenile'}
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 border-t border-l border-gray-200 dark:border-dark-border mb-12">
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
              className={`group text-left p-4 md:p-5 min-h-[124px] flex flex-col gap-2.5 border-r border-b border-gray-200 dark:border-dark-border transition-colors disabled:cursor-default ${
                active ? 'bg-hl text-ink' : 'text-black dark:text-white hover:bg-gray-100 dark:hover:bg-gray-900'
              }`}
              aria-pressed={active}
            >
              <div className={`flex items-center justify-between gap-2 ${active ? '' : 'text-gray-600 dark:text-gray-300'}`}>
                <span className="kicker">{q.label}</span>
                <span className="text-[11px] font-semibold opacity-75">{q.key.includes('BTC') || q.key.includes('ETH') ? '24 saat' : 'günlük'}</span>
              </div>
              <div className="cond font-extrabold text-[34px] md:text-[44px] leading-[0.95] tabular">
                {q.unit === '$' && '$'}
                {formatNumber(q.value, { maxDigits: digits, minDigits: Math.min(2, digits) })}
                {q.unit === '₺' && <span className="text-[0.55em] ml-1">₺</span>}
              </div>
              <div className={active ? '[&_span]:!text-ink' : ''}>
                <ChangeBadge value={q.change} />
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8 min-w-0">
        <div className="flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pt-4 border-t-2 border-black dark:border-gray-200">
            <label htmlFor="chart-asset" className="sr-only">Grafik varlığı</label>
            <select
              id="chart-asset"
              value={asset}
              onChange={(e) => setAsset(e.target.value)}
              className="input !w-auto !border-0 !px-0 font-serif !font-extrabold text-3xl tracking-[-0.02em]"
            >
              {CHART_ASSETS.map((a) => (
                <option key={a.code} value={a.code}>{a.label}</option>
              ))}
            </select>
            <div className="flex items-center border-[1.5px] border-black dark:border-gray-200" role="group" aria-label="Zaman aralığı">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  aria-pressed={range === r}
                  className={`min-w-[44px] min-h-[38px] px-3 text-xs font-bold transition-colors ${
                    range === r ? 'bg-hl text-ink' : 'text-gray-700 hover:text-black dark:text-gray-300 dark:hover:text-white'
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
            <section className="pt-4 border-t-2 border-black dark:border-gray-200" aria-labelledby="market-news">
              <h2 id="market-news" className="font-serif font-extrabold text-[28px] tracking-[-0.02em] text-black dark:text-white mb-1">Piyasa haberleri</h2>
              <div>
                {marketNews.map((item) => (
                  <NewsCard key={item.id} item={item} variant="compact" />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </Terminal>
  );
};

export default Finance;
