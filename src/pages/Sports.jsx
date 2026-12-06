import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BarChart3, CalendarDays, ChevronLeft, ChevronRight, ListOrdered, RefreshCw, Sparkles, Trophy, Users, Zap } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import NewsCard from '../components/NewsCard';
import MatchCard from '../components/sports/MatchCard';
import StandingsTable from '../components/sports/StandingsTable';
import Predictor from '../components/sports/Predictor';
import LeadersPanel from '../components/sports/LeadersPanel';
import SeasonProjection from '../components/sports/SeasonProjection';
import { LoadError, matchHref, teamHref } from '../components/sports/ui';
import { useNews } from '../context/NewsContext';
import useAsync from '../hooks/useAsync';
import useLeagueModel from '../hooks/useLeagueModel';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { fetchScoreboard, fetchStandings, LEAGUES } from '../services/sportsService';
import { expectedGoalsFromRatings } from '../utils/ratingModel';
import { predictMatch } from '../utils/matchPredictor';
import { liveProbabilities, parseMinute } from '../utils/liveModel';

const DAY_OFFSETS = [-2, -1, 0, 1, 2];
const TABS = [
  { key: 'maclar', label: 'Maçlar', icon: CalendarDays },
  { key: 'puan', label: 'Puan Durumu', icon: ListOrdered },
  { key: 'oyuncular', label: 'Oyuncu İstatistikleri', icon: Users },
  { key: 'tahmin', label: 'Sezon Tahmini', icon: BarChart3 },
];

const dayLabel = (offset) => {
  if (offset === 0) return 'Bugün';
  if (offset === -1) return 'Dün';
  if (offset === 1) return 'Yarın';
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric' });
};
const dateForOffset = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d;
};

function Matches({ league, onPredict, estimate, onLive, onEvents }) {
  const [dayOffset, setDayOffset] = useState(0);
  const [scores, setScores] = useState({ status: 'loading', events: [], updatedAt: null });
  const [reload, setReload] = useState(0);
  const onLiveRef = useRef(onLive);
  onLiveRef.current = onLive;
  const onEventsRef = useRef(onEvents);
  onEventsRef.current = onEvents;

  // Canlı maç varsa ya da 15 dk içinde başlayacak maç varsa 30 sn'de bir yenile
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let lastEvents = [];
    const needsPolling = (events) =>
      events.some((e) => e.state === 'in' || (e.state === 'pre' && e.date - Date.now() < 15 * 60_000 && Date.now() - e.date < 3 * 3600_000));
    const schedule = () => {
      if (needsPolling(lastEvents)) timer = setTimeout(() => load(true), 30_000);
    };
    const load = async (silent) => {
      if (!silent) setScores({ status: 'loading', events: [], updatedAt: null });
      try {
        const events = await fetchScoreboard(league.id, dateForOffset(dayOffset), { signal: controller.signal });
        lastEvents = events;
        setScores({ status: 'ready', events, updatedAt: Date.now() });
        onEventsRef.current?.(dayOffset === 0 ? events : []);
        if (events.some((e) => e.state === 'in')) onLiveRef.current?.();
        schedule();
      } catch {
        if (controller.signal.aborted) return;
        if (silent) schedule(); // geçici ağ hatası canlı takibi sonlandırmasın
        else setScores({ status: 'error', events: [], updatedAt: null });
      }
    };
    load(false);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [league.id, dayOffset, reload]);

  return (
    <section aria-label="Maçlar">
      <div className="flex items-center justify-between gap-2 mb-4 border-b-2 border-black dark:border-white pb-2">
        <button type="button" onClick={() => setDayOffset((d) => Math.max(DAY_OFFSETS[0], d - 1))} disabled={dayOffset === DAY_OFFSETS[0]} className="icon-btn" aria-label="Önceki gün">
          <ChevronLeft size={18} />
        </button>
        <div className="flex gap-1 overflow-x-auto no-scrollbar">
          {DAY_OFFSETS.map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => setDayOffset(o)}
              aria-pressed={o === dayOffset}
              className={`px-3 py-1.5 text-xs font-bold uppercase tracking-widest whitespace-nowrap transition-colors ${
                o === dayOffset ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-gray-500 hover:text-black dark:hover:text-white'
              }`}
            >
              {dayLabel(o)}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setDayOffset((d) => Math.min(DAY_OFFSETS[DAY_OFFSETS.length - 1], d + 1))}
          disabled={dayOffset === DAY_OFFSETS[DAY_OFFSETS.length - 1]}
          className="icon-btn"
          aria-label="Sonraki gün"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="flex items-center justify-between mb-4 text-[11px] font-mono text-gray-500">
        <span className="flex items-center gap-1.5 font-bold uppercase tracking-widest text-black dark:text-white">
          <Trophy size={13} /> {league.name}
        </span>
        <button type="button" onClick={() => setReload((r) => r + 1)} className="flex items-center gap-1 hover:text-black dark:hover:text-white">
          <RefreshCw size={11} className={scores.status === 'loading' ? 'animate-spin' : ''} />
          {scores.updatedAt ? new Date(scores.updatedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Yenile'}
        </button>
      </div>

      {scores.status === 'loading' && (
        <div className="grid sm:grid-cols-2 gap-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="skeleton h-32" />
          ))}
        </div>
      )}
      {scores.status === 'error' && <LoadError onRetry={() => setReload((r) => r + 1)} message="Skor servisine şu an ulaşılamıyor." />}
      {scores.status === 'ready' && scores.events.length === 0 && (
        <div className="panel p-10 text-center">
          <p className="font-serif text-lg font-bold text-black dark:text-white mb-1">
            {dayLabel(dayOffset)} {league.name} maçı yok
          </p>
          <p className="text-sm text-gray-500 font-editorial">Diğer günlere veya liglere göz atabilirsiniz.</p>
        </div>
      )}
      {scores.events.length > 0 && (
        <div className="grid sm:grid-cols-2 gap-4">
          {scores.events.map((m) => (
            <MatchCard key={m.id} match={m} onPredict={onPredict} estimate={estimate} />
          ))}
        </div>
      )}
    </section>
  );
}

/** Öne çıkan canlı maç: koyu bant, dev skor ve canlı kazanma olasılığı. */
function LiveBand({ events, estimate, leagueName }) {
  const main = events[0] || null;
  const others = events.slice(1, 3);
  const probs = useMemo(() => {
    if (!main || !estimate) return null;
    const pre = estimate(main);
    if (!pre) return null;
    const reds = (id) => main.keyEvents.filter((e) => e.isRed && String(e.teamId) === String(id)).length;
    return liveProbabilities({
      lambdaHome: pre.lambdaHome,
      lambdaAway: pre.lambdaAway,
      minute: parseMinute(main.clock, main.statusName) ?? 0,
      homeGoals: Number(main.home.score) || 0,
      awayGoals: Number(main.away.score) || 0,
      homeReds: reds(main.home.id),
      awayReds: reds(main.away.id),
    }).probs;
  }, [main, estimate]);

  if (!main) return null;
  const clock = main.statusLabel === 'Devre Arası' ? 'Devre arası' : main.clock || 'Canlı';
  const teamName = (team, align = '') =>
    team?.id ? (
      <Link to={teamHref(main.leagueId, team.id)} className={`hover:underline underline-offset-4 ${align}`}>
        {team.name}
      </Link>
    ) : (
      <span className={align}>{team?.name}</span>
    );
  const pctOf = (p) => Math.round(p * 100);

  return (
    <section aria-label="Öne çıkan canlı maç" className="dark bg-dark-bg text-gray-100">
      <div className="wrap py-9 grid lg:grid-cols-[minmax(0,1fr)_300px] gap-10">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-accent-400 animate-pulse" aria-hidden="true" />
              <span className="kicker !text-sm text-accent-400">Canlı · {clock}</span>
              <span className="kicker !text-sm text-gray-400">{leagueName}</span>
            </div>
            <Link to={matchHref(main.leagueId, main.id)} className="btn-accent !min-h-[40px]">
              Canlı analiz · ısı haritası →
            </Link>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 sm:gap-6 mt-5">
            <span className="font-serif font-extrabold text-2xl sm:text-[42px] leading-none tracking-[-0.02em] truncate">{teamName(main.home)}</span>
            <span className="cond font-extrabold text-[64px] sm:text-[120px] leading-[0.85] tabular">
              {main.home.score}–{main.away.score}
            </span>
            <span className="font-serif font-extrabold text-2xl sm:text-[42px] leading-none tracking-[-0.02em] text-right truncate">{teamName(main.away, 'text-right')}</span>
          </div>
          {probs && (
            <div className="mt-6">
              <div className="flex justify-between gap-3 mb-2 text-xs text-gray-400">
                <span className="kicker !text-xs">Canlı kazanma olasılığı</span>
                <span>skor ve dakikaya göre güncellenir</span>
              </div>
              <div className="flex h-3.5 gap-[3px]" role="img" aria-label={`${main.home.name} yüzde ${pctOf(probs.home)}, beraberlik yüzde ${pctOf(probs.draw)}, ${main.away.name} yüzde ${pctOf(probs.away)}`}>
                <span className="block bg-hl" style={{ width: `${probs.home * 100}%` }} />
                <span className="block bg-gray-600" style={{ width: `${probs.draw * 100}%` }} />
                <span className="block bg-paper" style={{ width: `${probs.away * 100}%` }} />
              </div>
              <div className="flex justify-between mt-2 tabular">
                <span className="cond font-extrabold text-[22px] text-hl">%{pctOf(probs.home)}</span>
                <span className="cond font-bold text-lg text-gray-400">Beraberlik %{pctOf(probs.draw)}</span>
                <span className="cond font-extrabold text-[22px]">%{pctOf(probs.away)}</span>
              </div>
            </div>
          )}
        </div>
        {others.length > 0 && (
          <aside aria-label="Diğer canlı maçlar" className="lg:border-l border-dark-border lg:pl-8">
            <h2 className="kicker text-gray-400 mb-1">Diğer canlı maçlar</h2>
            {others.map((m) => (
              <Link key={m.id} to={matchHref(m.leagueId, m.id)} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 py-3.5 border-b border-dark-border last:border-b-0 hover:bg-gray-900">
                <span className="font-bold truncate">{m.home.name}</span>
                <span className="cond font-extrabold text-[22px] text-right tabular">{m.home.score}</span>
                <span className="font-bold truncate">{m.away.name}</span>
                <span className="cond font-extrabold text-[22px] text-right tabular">{m.away.score}</span>
                <span className="kicker !text-[11px] text-accent-400">{m.clock || 'Canlı'}</span>
              </Link>
            ))}
          </aside>
        )}
      </div>
    </section>
  );
}

const Sports = () => {
  useDocumentTitle('Spor Merkezi');
  const [searchParams, setSearchParams] = useSearchParams();
  const leagueId = LEAGUES.some((l) => l.id === searchParams.get('lig')) ? searchParams.get('lig') : LEAGUES[0].id;
  const tab = TABS.some((t) => t.key === searchParams.get('sekme')) ? searchParams.get('sekme') : 'maclar';
  const league = LEAGUES.find((l) => l.id === leagueId);
  const [preset, setPreset] = useState(null);
  const [liveEvents, setLiveEvents] = useState([]);
  const handleEvents = useCallback((events) => setLiveEvents(events.filter((e) => e.state === 'in')), []);
  const predictorRef = useRef(null);
  const { items } = useNews();

  const standings = useAsync((signal) => fetchStandings(leagueId, { signal }), leagueId);
  const rows = useMemo(() => standings.data?.rows || [], [standings.data]);
  const teams = useMemo(() => rows.map((r) => ({ id: r.teamId, name: r.name })).sort((a, b) => a.name.localeCompare(b.name, 'tr')), [rows]);
  // Model ek istek gerektirir: Maçlar sekmesinde yalnızca tahmin istenince yüklenir
  const [modelWanted, setModelWanted] = useState(false);
  const model = useLeagueModel(leagueId, { rows, enabled: tab !== 'maclar' || modelWanted });

  // Canlı maç kartları için maç öncesi gol beklentisi: maç bazlı model hazırsa o, değilse puan durumu modeli
  const estimate = useCallback(
    (m) => {
      if (model.ratings) return expectedGoalsFromRatings(model.ratings, m.home.id, m.away.id);
      if (!rows.length) return null;
      const rowOf = (id) => rows.find((r) => String(r.teamId) === String(id)) || null;
      const p = predictMatch({ home: rowOf(m.home.id), away: rowOf(m.away.id), rows });
      return { lambdaHome: p.lambdaHome, lambdaAway: p.lambdaAway };
    },
    [model.ratings, rows]
  );
  const sportsNews = useMemo(() => items.filter((i) => i.category === 'spor').slice(0, 5), [items]);

  const setParam = (key, value, defaultValue) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === defaultValue) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true }
    );
  };

  const selectLeague = (id) => {
    setParam('lig', id, LEAGUES[0].id);
    setPreset(null);
    setModelWanted(false);
    setLiveEvents([]);
  };

  const handlePredict = (match) => {
    setPreset({ home: match.home, away: match.away, nonce: Date.now() });
    predictorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      {tab === 'maclar' && <LiveBand events={liveEvents} estimate={estimate} leagueName={league.name} />}
      <div className="wrap py-10 md:py-12">
      <PageHeader title="Spor Merkezi" subtitle="Canlı skorlar, puan durumu, oyuncu istatistikleri ve veriye dayalı tahminler." />

      <nav aria-label="Ligler" className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-3">
        {LEAGUES.map((l) => (
          <button key={l.id} type="button" onClick={() => selectLeague(l.id)} aria-pressed={l.id === leagueId} className={`chip ${l.id === leagueId ? 'active' : ''}`}>
            <span aria-hidden="true">{l.flag}</span> {l.name}
          </button>
        ))}
      </nav>

      <div className="flex overflow-x-auto no-scrollbar mb-10 border-b-2 border-black dark:border-gray-200" role="tablist" aria-label="Spor bölümleri">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setParam('sekme', t.key, 'maclar')}
            className={`flex items-center gap-2 min-h-[52px] px-4 font-sans font-extrabold uppercase text-sm whitespace-nowrap transition-colors [font-stretch:85%] ${
              tab === t.key ? 'text-black dark:text-white shadow-[inset_0_-6px_0_0_theme(colors.hl.DEFAULT)]' : 'text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white'
            }`}
          >
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 min-w-0">
          {tab === 'maclar' && (
            <>
              <Matches league={league} onPredict={handlePredict} estimate={estimate} onLive={() => setModelWanted(true)} onEvents={handleEvents} />
              {sportsNews.length > 0 && (
                <section className="mt-12" aria-labelledby="sports-news">
                  <h2 id="sports-news" className="font-serif font-extrabold text-[28px] tracking-[-0.02em] text-black dark:text-white border-b-2 border-black dark:border-gray-200 pb-2 mb-1">
                    Spor Haberleri
                  </h2>
                  {sportsNews.map((item) => (
                    <NewsCard key={item.id} item={item} variant="compact" />
                  ))}
                </section>
              )}
            </>
          )}

          {tab === 'puan' && (
            <section className="panel p-5" aria-label="Puan durumu">
              <h2 className="panel-title mb-4">{standings.data?.name || `${league.name} Puan Durumu`}</h2>
              <StandingsTable leagueId={leagueId} standings={standings.data} status={standings.status} full onRetry={standings.reload} />
            </section>
          )}

          {tab === 'oyuncular' && (
            <section aria-label="Oyuncu istatistikleri">
              <LeadersPanel key={leagueId} leagueId={leagueId} rows={rows} model={model} />
            </section>
          )}

          {tab === 'tahmin' && (
            <section aria-label="Sezon sonu tahmini">
              <h2 className="font-serif font-extrabold text-[34px] tracking-[-0.02em] text-black dark:text-white mb-1">Sezon sonu tahmini</h2>
              <p className="font-serif text-lg text-gray-700 dark:text-gray-400 mb-6">
                Kalan tüm maçlar binlerce kez simüle edilerek her takımın beklenen puanı ve hedeflerine ulaşma olasılığı hesaplandı.
              </p>
              {standings.status === 'loading' ? (
                <div className="skeleton h-64" />
              ) : (
                <SeasonProjection key={leagueId} leagueId={leagueId} rows={rows} standingsStatus={standings.status} onRetry={standings.reload} model={model} />
              )}
            </section>
          )}
        </div>

        <aside className="space-y-8">
          <section ref={predictorRef} className="panel p-6 scroll-mt-20" aria-labelledby="predictor-title">
            <h2 id="predictor-title" className="panel-title mb-5 flex items-center gap-2">
              <Zap size={16} /> AI Maç Tahmini
            </h2>
            <Predictor teams={teams} rows={rows} preset={preset} leagueName={league.name} model={model} onRequestModel={() => setModelWanted(true)} />
          </section>

          {tab !== 'puan' && (
            <section className="panel p-5" aria-labelledby="standings-title">
              <div className="flex items-center justify-between mb-4">
                <h2 id="standings-title" className="panel-title">
                  Puan Durumu
                </h2>
                <button type="button" onClick={() => setParam('sekme', 'puan', 'maclar')} className="text-[10px] font-bold uppercase tracking-widest text-gray-500 hover:text-black dark:hover:text-white">
                  Tümü →
                </button>
              </div>
              <StandingsTable
                leagueId={leagueId}
                standings={standings.data}
                status={standings.status}
                highlight={preset ? [preset.home.id, preset.away.id] : []}
                limit={10}
                onRetry={standings.reload}
              />
            </section>
          )}

          <section className="panel p-5">
            <h2 className="panel-title mb-3 flex items-center gap-2">
              <Sparkles size={14} /> Neler var?
            </h2>
            <ul className="space-y-2 text-sm font-editorial text-gray-700 dark:text-gray-300">
              <li>• Takım adlarına tıklayarak kadro, fikstür ve sezon tahminine ulaşın.</li>
              <li>• Oyuncu adlarından detaylı istatistik ve gol/asist tahminlerine geçin.</li>
              <li>• Sezon Tahmini sekmesi şampiyonluk, Avrupa ve küme düşme olasılıklarını gösterir.</li>
            </ul>
          </section>
        </aside>
      </div>
      </div>
    </>
  );
};

export default Sports;
