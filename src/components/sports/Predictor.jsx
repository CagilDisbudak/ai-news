import { useMemo, useState } from 'react';
import { BarChart3, Sparkles } from 'lucide-react';
import { describePrediction, predictMatch } from '../../utils/matchPredictor';
import { predictWithRatings } from '../../utils/ratingModel';
import { OutcomeBar } from './ui';

export default function Predictor({ teams, rows, preset, leagueName, model, onRequestModel }) {
  const [homeId, setHomeId] = useState('');
  const [awayId, setAwayId] = useState('');
  const [analyzed, setAnalyzed] = useState(null); // analiz edilen eşleşme: "evId-depId"

  // Lig değişince veya bir maç kartından "AI Tahmin" seçilince seçimleri güncelle
  const presetKey = preset ? `${preset.home.id}-${preset.away.id}-${preset.nonce}` : `default-${teams[0]?.id}`;
  const [prevKey, setPrevKey] = useState(null);
  if (presetKey !== prevKey) {
    setPrevKey(presetKey);
    setHomeId(preset?.home.id || teams[0]?.id || '');
    setAwayId(preset?.away.id || teams[1]?.id || '');
    setAnalyzed(null);
  }

  const home = teams.find((t) => t.id === homeId);
  const away = teams.find((t) => t.id === awayId);
  const canAnalyze = home && away && home.id !== away.id;

  const analyze = () => {
    if (!canAnalyze) return;
    onRequestModel?.();
    setAnalyzed(`${home.id}-${away.id}`);
  };

  // Sonuç, seçim ve model durumundan türetilir: maç bazlı model sonradan hazır olursa kendiliğinden güncellenir
  const result = useMemo(() => {
    if (!analyzed || !home || !away || analyzed !== `${home.id}-${away.id}`) return null;
    const rowOf = (t) => rows.find((r) => r.teamId === t.id) || null;
    // Takım modeli hazırsa (maç bazlı Dixon-Coles) onu, değilse puan durumu modelini kullan
    const p = model?.ratings
      ? predictWithRatings(model.ratings, home.id, away.id)
      : predictMatch({
          home: rowOf(home),
          away: rowOf(away),
          rows,
          homeForm: preset?.home.id === home.id ? preset.home.form : undefined,
          awayForm: preset?.away.id === away.id ? preset.away.form : undefined,
        });
    return { ...p, homeName: home.name, awayName: away.name, text: describePrediction(p, home.name, away.name), fromModel: Boolean(model?.ratings) };
  }, [analyzed, home, away, rows, model?.ratings, preset]);

  if (teams.length < 2) return <p className="text-sm text-gray-500 font-editorial">Tahmin için takım verisi yükleniyor…</p>;

  return (
    <div>
      <div className="space-y-3 mb-5">
        <div>
          <label htmlFor="pred-home" className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1.5 block">Ev Sahibi</label>
          <select id="pred-home" value={homeId} onChange={(e) => setHomeId(e.target.value)} className="input text-sm">
            {teams.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pred-away" className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1.5 block">Deplasman</label>
          <select id="pred-away" value={awayId} onChange={(e) => setAwayId(e.target.value)} className="input text-sm">
            {teams.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
        <button type="button" onClick={analyze} disabled={!canAnalyze} className="btn-primary w-full !py-3">
          <BarChart3 size={15} /> Analiz Et
        </button>
        {home && away && home.id === away.id && <p className="text-xs text-accent-500">İki farklı takım seçin.</p>}
      </div>

      {result && (
        <div className="animate-fadeIn space-y-4" aria-live="polite">
          {!result.fromModel && model?.status === 'loading' && (
            <p className="text-[10px] font-mono text-gray-500 animate-pulse">Maç bazlı model yükleniyor; sonuç birazdan güncellenecek…</p>
          )}
          <OutcomeBar home={result.probs.home} draw={result.probs.draw} away={result.probs.away} labels={[result.homeName, result.awayName]} />
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ['xG', `${result.lambdaHome.toFixed(1)} – ${result.lambdaAway.toFixed(1)}`],
              ['2.5 Üst', `%${Math.round(result.over25 * 100)}`],
              ['KG Var', `%${Math.round(result.btts * 100)}`],
            ].map(([k, v]) => (
              <div key={k} className="border border-gray-200 dark:border-dark-border py-2">
                <dt className="text-[10px] uppercase tracking-widest text-gray-500">{k}</dt>
                <dd className="font-mono font-bold text-black dark:text-white">{v}</dd>
              </div>
            ))}
          </dl>
          <div>
            <span className="text-[10px] uppercase tracking-widest text-gray-500">Olası skorlar</span>
            <div className="flex gap-2 mt-1.5 flex-wrap">
              {result.topScores.map((s) => (
                <span key={`${s.home}-${s.away}`} className="chip !cursor-default">
                  <b className="font-mono">
                    {s.home}-{s.away}
                  </b>{' '}
                  <span className="text-gray-500">%{Math.round(s.p * 100)}</span>
                </span>
              ))}
            </div>
          </div>
          <div className="p-4 bg-gray-50 dark:bg-dark-bg border-l-4 border-black dark:border-white">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-widest text-black dark:text-white flex items-center gap-1.5">
                <Sparkles size={12} /> AI Yorumu
              </span>
              <span className="text-[10px] uppercase tracking-widest text-gray-500">Güven: {result.confidence}</span>
            </div>
            <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed font-editorial">{result.text}</p>
          </div>
          <p className="text-[10px] text-gray-500 leading-relaxed">
            {model?.ratings
              ? `Model: ${leagueName} bu sezonki ${model.ratings.matches} maçın skorlarından öğrenilen hücum/savunma güçleri (son maçlar daha ağırlıklı), geçen sezonlardan önsel, veriden ölçülen saha avantajı (×${Math.exp(model.ratings.home).toFixed(2)}) ve Dixon-Coles Poisson dağılımı.`
              : `Model: ${leagueName} puan durumundan hesaplanan hücum/savunma güçleri, saha avantajı ve Poisson dağılımı.`}{' '}
            Bilgilendirme amaçlıdır; bahis tavsiyesi değildir.
          </p>
          {model?.backtest && (
            <p className="text-[10px] font-mono text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-dark-border px-2 py-1.5">
              Bu sezonun son {model.backtest.matches} maçında isabet %{Math.round(model.backtest.hitRate * 100)} · tahmin hatası (RPS) taban modele göre %
              {Math.round(model.backtest.improvement * 100)} daha düşük
            </p>
          )}
        </div>
      )}
    </div>
  );
}
