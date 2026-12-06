import { useMemo, useState } from 'react';
import useAsync from '../hooks/useAsync';
import { CHART_ASSETS, fetchHistory } from '../services/marketService';
import { calibrate, monteCarloForecast, stepsForDays } from '../utils/forecast';
import { formatNumber, formatPercent } from '../utils/format';

const HORIZONS = [7, 30, 90, 180];

const change = (value, base) => ((value - base) / base) * 100;

function Tile({ label, value, sub, tone }) {
  const color = tone === 'up' ? 'text-hl-700 dark:text-hl' : tone === 'down' ? 'text-down-700 dark:text-down' : 'text-gray-500';
  return (
    <div className="py-3 pr-3 border-t border-gray-300 dark:border-gray-700">
      <dt className="kicker !text-[11px] text-gray-600 dark:text-gray-400">{label}</dt>
      <dd className="cond font-extrabold text-[28px] leading-tight text-black dark:text-white tabular mt-1.5">{value}</dd>
      {sub && <dd className={`cond font-bold text-[15px] ${color}`}>{sub}</dd>}
    </div>
  );
}

/** Tarihsel bootstrap Monte Carlo ile 7-180 günlük fiyat senaryoları */
export default function ScenarioPanel({ asset }) {
  const meta = CHART_ASSETS.find((a) => a.code === asset) || CHART_ASSETS[0];
  // Döviz için 3 yıllık, kripto/altın için 1 yıllık (ücretsiz katman sınırı) gerçek geçmiş
  const longRange = meta.kind === 'fx' ? '3Y' : '1Y';
  const history = useAsync((signal) => fetchHistory(asset, longRange, { signal }), `${asset}:${longRange}`);
  const [days, setDays] = useState(30);

  const forecast = useMemo(
    () => (history.data ? monteCarloForecast(history.data.map((p) => p.value), stepsForDays(days, meta.kind)) : null),
    [history.data, days, meta.kind]
  );
  // Kalibrasyon: geçmişte bu ufukta yapılan tahminlerin %80 aralığı gerçekleşmeleri ne sıklıkla kapsadı?
  const calibration = useMemo(() => {
    if (!history.data) return null;
    const steps = stepsForDays(days, meta.kind);
    const values = history.data.map((p) => p.value);
    const every = Math.max(3, Math.round((values.length - 120 - steps) / 40));
    const res = calibrate(values, steps, { every, sims: 500 });
    return res && res.tests >= 10 ? res : null;
  }, [history.data, days, meta.kind]);

  const f = forecast;
  const span = f ? f.p95 - f.p5 || 1 : 1;
  const pos = (v) => `${Math.min(100, Math.max(0, ((v - f.p5) / span) * 100))}%`;
  const fmt = (v) => formatNumber(v);

  return (
    <section className="pt-4 border-t-2 border-black dark:border-gray-200" aria-labelledby="scenario-title">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <h2 id="scenario-title" className="flex items-center gap-2.5 flex-wrap">
          <span className="hl-chip">AI</span>
          <span className="font-serif font-extrabold text-[28px] tracking-[-0.02em] text-black dark:text-white">Senaryo analizi</span>
          <span className="kicker text-gray-600 dark:text-gray-400">{meta.label}</span>
        </h2>
        <div className="flex border-[1.5px] border-black dark:border-gray-200" role="group" aria-label="Tahmin ufku">
          {HORIZONS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              aria-pressed={days === d}
              className={`min-h-[38px] px-3 text-xs font-bold transition-colors ${
                days === d ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-gray-700 dark:text-gray-300 hover:text-black dark:hover:text-white'
              }`}
            >
              {d} gün
            </button>
          ))}
        </div>
      </div>

      {history.status === 'loading' && <div className="skeleton h-40" />}
      {history.status === 'error' && <p className="text-sm text-gray-500 font-mono">Senaryo için 1 yıllık geçmiş veri şu an alınamadı.</p>}
      {history.status === 'ready' && !f && <p className="text-sm text-gray-500">Senaryo üretmek için yeterli geçmiş veri yok.</p>}

      {f && (
        <>
          <div className="mb-6">
            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="kicker !text-xs text-gray-600 dark:text-gray-400">{days} gün sonra medyan beklenti</span>
              <span className="cond font-extrabold text-[48px] leading-none text-black dark:text-white tabular">{fmt(f.median)}</span>
              <span className={`cond font-bold text-lg ${f.median >= f.last ? 'text-hl-700 dark:text-hl' : 'text-down-700 dark:text-down'}`}>
                {formatPercent(change(f.median, f.last))}
              </span>
            </div>

            {/* Olasılık aralığı görseli: %5–%95 bandı, %25–%75 koyu, medyan ve bugünkü fiyat işaretli */}
            <div className="relative h-10 mt-5" aria-hidden="true">
              <div className="absolute top-4 left-0 right-0 h-2 bg-gray-200 dark:bg-gray-800" />
              <div className="absolute top-4 h-2 bg-gray-400 dark:bg-gray-600" style={{ left: pos(f.p10), width: `calc(${pos(f.p90)} - ${pos(f.p10)})` }} />
              <div className="absolute top-4 h-2 bg-black dark:bg-hl" style={{ left: pos(f.p25), width: `calc(${pos(f.p75)} - ${pos(f.p25)})` }} />
              <div className="absolute top-2 h-6 w-0.5 bg-accent-500 dark:bg-accent-400" style={{ left: pos(f.last) }} title="Bugün" />
              <span className="absolute -top-1 text-[10px] font-bold uppercase text-accent-500 dark:text-accent-400 -translate-x-1/2" style={{ left: pos(f.last) }}>
                Bugün
              </span>
              <span className="absolute top-7 left-0 text-[10px] font-mono text-gray-500">{fmt(f.p5)}</span>
              <span className="absolute top-7 right-0 text-[10px] font-mono text-gray-500">{fmt(f.p95)}</span>
            </div>
          </div>

          <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-4">
            <Tile label="Yükselme olasılığı" value={`%${Math.round(f.probUp * 100)}`} sub={f.probUp >= 0.5 ? 'yükseliş ağırlıklı' : 'düşüş ağırlıklı'} tone={f.probUp >= 0.5 ? 'up' : 'down'} />
            <Tile label="%80 aralık" value={`${fmt(f.p10)} – ${fmt(f.p90)}`} sub={`${formatPercent(change(f.p10, f.last), 1)} / ${formatPercent(change(f.p90, f.last), 1)}`} />
            <Tile label="Kötü senaryo (%5)" value={fmt(f.p5)} sub={formatPercent(change(f.p5, f.last))} tone="down" />
            <Tile label="İyi senaryo (%95)" value={fmt(f.p95)} sub={formatPercent(change(f.p95, f.last))} tone="up" />
          </dl>

          <p className="mt-5 font-serif text-[17px] text-gray-700 dark:text-gray-300 leading-relaxed">
            Son {f.sampleSize} işlem gününün gerçek günlük şokları bugünkü oynaklığa göre ölçeklenerek 4.000 senaryo üretildi. Buna göre {meta.label} {days} gün sonra %80 olasılıkla{' '}
            <b>
              {fmt(f.p10)} – {fmt(f.p90)}
            </b>{' '}
            aralığında olacak; bugünkü seviyenin üzerinde kapanma olasılığı <b>%{Math.round(f.probUp * 100)}</b>. Günlük oynaklık ~%{(f.dailyVol * 100).toFixed(2)}.
          </p>
          {calibration && (
            <p className="mt-4 text-xs bg-gray-100 dark:bg-gray-900 px-3 py-2.5 text-gray-700 dark:text-gray-300">
              Geçmiş testi: bu varlıkta {days} günlük {calibration.tests} geçmiş tahminin %80 aralığı, gerçekleşen fiyatları{' '}
              <b>%{Math.round(calibration.coverage * 100)}</b> oranında kapsadı (ideal: %80).
            </p>
          )}
          <p className="mt-3 text-[10px] text-gray-500 leading-relaxed">
            Yöntem: filtrelenmiş tarihsel simülasyon. Gerçek günlük şoklar, o günkü oynaklığa (EWMA) göre ölçeklenerek yeniden örneklenir; oynaklık gelecekte
            GARCH gibi uzun dönem seviyesine döner, trend istatistiksel anlamlılığına göre küçültülür ve kendi belirsizliğiyle örneklenir. Döviz kurlarında 3
            yıllık geriye dönük testte %80 aralıklar gerçekleşmelerin %80–83'ünü kapsadı. Olası bir senaryo dağılımıdır; kesin tahmin veya yatırım tavsiyesi değildir.
          </p>
        </>
      )}
    </section>
  );
}
