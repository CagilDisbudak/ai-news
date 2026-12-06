import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Activity, ArrowLeft, BarChart3, Clock, Flame, List, MapPin, MessageSquare, Newspaper, PlayCircle, RefreshCw, Shirt, Sparkles, TrendingUp, Trophy, Users, Flag } from 'lucide-react';
import { FormDots, LoadError, OutcomeBar, SkeletonRows, TeamLogo, playerHref, teamHref } from '../components/sports/ui';
import MatchHeatmap from '../components/sports/MatchHeatmap';
import MatchMomentum from '../components/sports/MatchMomentum';
import LineupPitch from '../components/sports/LineupPitch';
import { Commentary, MatchReport, MatchVideos, MiniStandings, StatsPanel } from '../components/sports/MatchExtras';
import { PageSpinner } from '../components/Skeletons';
import { usePreferences } from '../context/PreferencesContext';
import useAsync from '../hooks/useAsync';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useLeagueModel from '../hooks/useLeagueModel';
import useMatchPlays from '../hooks/useMatchPlays';
import { visibleOn } from '../utils/colors';
import { fetchMatchSummary, fetchStandings, leagueById } from '../services/sportsService';
import { fitRatings, predictWithRatings } from '../utils/ratingModel';
import { liveProbabilities, parseMinute, winProbabilityTimeline } from '../utils/liveModel';

const EVENT_ICON = { goal: '⚽', penaltyGoal: '⚽', ownGoal: '⚽', penaltyMissed: '❌', penaltySaved: '🧤', yellow: '🟨', red: '🟥', sub: '🔁' };
const EVENT_LABEL = {
  goal: 'Gol',
  penaltyGoal: 'Penaltı golü',
  ownGoal: 'Kendi kalesine',
  penaltyMissed: 'Penaltı kaçtı',
  penaltySaved: 'Penaltı kurtarıldı',
  yellow: 'Sarı kart',
  red: 'Kırmızı kart',
  sub: 'Oyuncu değişikliği',
};

function Section({ title, icon: Icon, children, right }) {
  return (
    <section className="panel p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="panel-title flex items-center gap-2">
          {Icon && <Icon size={15} />} {title}
        </h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function Timeline({ match }) {
  if (!match.events.length) {
    return <p className="text-sm text-gray-500 font-editorial">{match.state === 'pre' ? 'Maç başladığında goller, kartlar ve değişiklikler burada görünecek.' : 'Bu maç için olay kaydı yok.'}</p>;
  }
  return (
    <ol className="relative">
      <span className="absolute left-1/2 top-0 bottom-0 w-px bg-gray-200 dark:bg-dark-border" aria-hidden="true" />
      {match.events.map((e, i) => {
        const isHome = e.teamId === match.home.id;
        const body = (
          <span className={`text-sm ${isHome ? 'text-right' : 'text-left'}`}>
            <span className="font-semibold text-black dark:text-white">{e.player || EVENT_LABEL[e.kind]}</span>
            {e.kind === 'sub' && e.playerOut && <span className="block text-[11px] text-gray-500">↓ {e.playerOut}</span>}
            {e.kind !== 'sub' && e.kind !== 'goal' && <span className="block text-[11px] text-gray-500">{EVENT_LABEL[e.kind]}</span>}
          </span>
        );
        return (
          <li key={i} className="relative grid grid-cols-[1fr_auto_1fr] gap-3 items-center py-1.5">
            <div className="flex justify-end">{isHome && body}</div>
            <span className="relative z-10 flex items-center gap-1 bg-white dark:bg-dark-card px-2 text-xs font-mono font-bold text-black dark:text-white">
              <span aria-hidden="true">{EVENT_ICON[e.kind]}</span> {e.minute}
            </span>
            <div>{!isHome && body}</div>
          </li>
        );
      })}
    </ol>
  );
}

function PlayerLine({ p, leagueId }) {
  const marks = [
    ...Array(p.goals).fill('⚽'),
    ...Array(p.assists).fill('🅰️'),
    ...(p.red ? ['🟥'] : p.yellow ? ['🟨'] : []),
    ...(p.subbedOut ? ['↓'] : []),
    ...(p.subbedIn ? ['↑'] : []),
  ];
  return (
    <li className="flex items-center gap-2 py-1 text-sm">
      <span className="w-6 text-right font-mono text-xs text-gray-500">{p.jersey}</span>
      {p.id ? (
        <Link to={playerHref(leagueId, p.id)} className="flex-1 min-w-0 truncate hover:underline underline-offset-2 text-black dark:text-white">
          {p.name}
        </Link>
      ) : (
        <span className="flex-1 truncate">{p.name}</span>
      )}
      <span className="text-[10px] font-bold text-gray-400 min-w-[1rem] text-right whitespace-nowrap">{p.position}</span>
      <span className="text-xs whitespace-nowrap" aria-label={marks.join(' ')}>
        {marks.join(' ')}
      </span>
    </li>
  );
}

function LineupList({ match }) {
  const ordered = [match.home, match.away].map((t) => ({ team: t, lineup: match.lineups.find((l) => l.teamId === t.id) })).filter((x) => x.lineup);
  return (
    <div className="grid sm:grid-cols-2 gap-6">
      {ordered.map(({ team, lineup }) => (
        <div key={team.id}>
          <div className="flex items-center justify-between border-b border-gray-200 dark:border-dark-border pb-2 mb-2">
            <span className="flex items-center gap-2 font-semibold text-black dark:text-white">
              <TeamLogo src={team.logo} name={team.name} size={20} /> {team.name}
            </span>
            {lineup.formation && <span className="font-mono text-xs text-gray-500">{lineup.formation}</span>}
          </div>
          <ul>
            {lineup.starters.map((p) => (
              <PlayerLine key={p.id || p.name} p={p} leagueId={match.leagueId} />
            ))}
          </ul>
          {lineup.bench.length > 0 && (
            <>
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500 mt-3 mb-1">Yedekler</p>
              <ul className="opacity-80">
                {lineup.bench.map((p) => (
                  <PlayerLine key={p.id || p.name} p={p} leagueId={match.leagueId} />
                ))}
              </ul>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

const LINEUP_VIEWS = [
  { id: 'pitch', label: 'Saha', icon: Shirt },
  { id: 'list', label: 'Liste', icon: List },
];

function Lineups({ match }) {
  const [view, setView] = useState('pitch');
  if (!match.lineups.some((l) => l.starters.length)) {
    return <p className="text-sm text-gray-500 font-editorial">Kadrolar genellikle maçtan yaklaşık bir saat önce açıklanır.</p>;
  }
  return (
    <div>
      <div className="flex justify-end mb-3">
        <div className="flex border border-gray-200 dark:border-dark-border" role="group" aria-label="Kadro görünümü">
          {LINEUP_VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setView(v.id)}
              aria-pressed={view === v.id}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest transition-colors ${
                view === v.id ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white'
              }`}
            >
              <v.icon size={12} /> {v.label}
            </button>
          ))}
        </div>
      </div>
      {view === 'pitch' ? <LineupPitch match={match} /> : <LineupList match={match} />}
    </div>
  );
}

/** Dürüst maç öncesi tahmin: model yalnızca bu maçtan ÖNCEKİ sonuçlarla eğitilir */
function usePreMatchPrediction(match, model, rows) {
  return useMemo(() => {
    if (!match || !model.results?.length) return null;
    const before = model.results.filter((r) => r.date < match.date - 60_000);
    if (before.length < 10) return null;
    const ratings = fitRatings(before, { asOf: match.date, priors: model.priors || {}, teamIds: rows.map((r) => r.teamId) });
    return predictWithRatings(ratings, match.home.id, match.away.id);
  }, [match, model.results, model.priors, rows]);
}

function WinProbabilityChart({ points, markers, homeId, current }) {
  const W = 600;
  const H = 150;
  const x = (m) => (m / 94) * W;
  const y = (p) => H - p * H;
  if (points.length < 2) return null;
  // Yığılmış alan: alt = deplasman, orta = beraberlik, üst = ev sahibi
  const areaPath = (lower, upper) => {
    const top = points.map((p) => `${x(p.minute).toFixed(1)},${y(upper(p)).toFixed(1)}`).join(' L');
    const bottom = [...points].reverse().map((p) => `${x(p.minute).toFixed(1)},${y(lower(p)).toFixed(1)}`).join(' L');
    return `M${top} L${bottom} Z`;
  };
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full h-auto" role="img" aria-label="Maç boyunca kazanma olasılığı grafiği">
        {/* Henüz oynanmamış süre: soluk zemin */}
        <rect x={0} y={0} width={W} height={H} className="fill-gray-100 dark:fill-gray-800" />
        {current != null && current < 94 && (
          <text x={(x(current) + W) / 2} y={H / 2} textAnchor="middle" fontSize="11" className="fill-gray-400">
            kalan süre
          </text>
        )}
        <path d={areaPath(() => 0, (p) => p.away)} className="fill-accent-500/80" />
        <path d={areaPath((p) => p.away, (p) => p.away + p.draw)} className="fill-gray-300 dark:fill-gray-600" />
        <path d={areaPath((p) => p.away + p.draw, () => 1)} className="fill-black dark:fill-white" />
        {[45].map((m) => (
          <line key={m} x1={x(m)} x2={x(m)} y1={0} y2={H} className="stroke-white dark:stroke-black" strokeWidth="1" strokeDasharray="3 3" />
        ))}
        {current != null && current < 94 && <line x1={x(current)} x2={x(current)} y1={0} y2={H} className="stroke-accent-500" strokeWidth="2" />}
        {markers.map((e, i) => (
          <text key={i} x={x(e.at)} y={H + 14} textAnchor="middle" fontSize="11">
            {e.kind === 'red' ? '🟥' : '⚽'}
          </text>
        ))}
      </svg>
      <figcaption className="flex justify-between text-[10px] font-mono text-gray-500 mt-1">
        <span>0'</span>
        <span>İY</span>
        <span>90'</span>
      </figcaption>
      <span className="sr-only">{homeId}</span>
    </figure>
  );
}

function LiveWinProbability({ match, pre }) {
  const live = match.state === 'in';
  const minute = live ? parseMinute(match.clock, match.statusName) ?? 0 : 94;
  const reds = (teamId) => match.events.filter((e) => e.kind === 'red' && e.teamId === teamId).length;
  const now = useMemo(
    () =>
      pre
        ? liveProbabilities({
            lambdaHome: pre.lambdaHome,
            lambdaAway: pre.lambdaAway,
            minute,
            homeGoals: Number(match.home.score) || 0,
            awayGoals: Number(match.away.score) || 0,
            homeReds: reds(match.home.id),
            awayReds: reds(match.away.id),
            homeSot: Number.isFinite(match.home.stats.shotsOnTarget) ? match.home.stats.shotsOnTarget : null,
            awaySot: Number.isFinite(match.away.stats.shotsOnTarget) ? match.away.stats.shotsOnTarget : null,
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pre, minute, match.home.score, match.away.score, match.events, match.home.stats, match.away.stats]
  );
  const timeline = useMemo(
    () => (pre ? winProbabilityTimeline({ lambdaHome: pre.lambdaHome, lambdaAway: pre.lambdaAway, events: match.events, homeId: match.home.id, upTo: minute }) : null),
    [pre, match.events, match.home.id, minute]
  );
  if (!pre || !now) return <p className="text-sm text-gray-500 font-editorial">Canlı tahmin için takım verisi yükleniyor…</p>;

  const pctOf = (p) => `%${Math.round(p * 100)}`;
  const swing = timeline.points.length > 1 ? Math.max(...timeline.points.map((p) => p.home)) - Math.min(...timeline.points.map((p) => p.home)) : 0;

  return (
    <div className="space-y-5">
      {live ? (
        <>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-2">{minute}. dakika itibarıyla maç sonu olasılıkları</p>
            <OutcomeBar home={now.probs.home} draw={now.probs.draw} away={now.probs.away} labels={[match.home.name, match.away.name]} />
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div className="border border-gray-200 dark:border-dark-border py-2">
              <dt className="text-[10px] uppercase tracking-widest text-gray-500">Tahmini skor</dt>
              <dd className="font-mono font-bold text-black dark:text-white">
                {now.expectedFinal.home.toFixed(1)} – {now.expectedFinal.away.toFixed(1)}
              </dd>
            </div>
            <div className="border border-gray-200 dark:border-dark-border py-2">
              <dt className="text-[10px] uppercase tracking-widest text-gray-500">Sıradaki gol</dt>
              <dd className="font-mono font-bold text-black dark:text-white text-sm">
                {now.nextGoal.home >= now.nextGoal.away ? match.home.name.split(' ')[0] : match.away.name.split(' ')[0]}{' '}
                {pctOf(Math.max(now.nextGoal.home, now.nextGoal.away))}
              </dd>
            </div>
            <div className="border border-gray-200 dark:border-dark-border py-2">
              <dt className="text-[10px] uppercase tracking-widest text-gray-500">Gol olmama</dt>
              <dd className="font-mono font-bold text-black dark:text-white">{pctOf(now.nextGoal.none)}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="text-sm font-editorial text-gray-700 dark:text-gray-300">
          Maç boyunca {match.home.name} kazanma olasılığı {pctOf(Math.min(...timeline.points.map((p) => p.home)))} ile{' '}
          {pctOf(Math.max(...timeline.points.map((p) => p.home)))} arasında gidip geldi
          {swing > 0.5 ? '; bu, olasılıkların sert değiştiği dramatik bir maçtı.' : '.'}
        </p>
      )}
      <WinProbabilityChart points={timeline.points} markers={timeline.markers} homeId={match.home.id} current={live ? minute : null} />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-gray-500">
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 bg-black dark:bg-white" /> {match.home.name}
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 bg-gray-300 dark:bg-gray-600" /> Beraberlik
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 bg-accent-500" /> {match.away.name}
        </span>
      </div>
      <p className="text-[10px] text-gray-500 leading-relaxed">
        Maç öncesi gol beklentileri kalan süreye göre ölçeklenir (gollerin maç sonuna doğru sıklaştığı hesaba katılır); skor, kırmızı kartlar
        {live ? ' ve isabetli şutların beklentiden sapması' : ''} anlık olarak yansıtılır. Bilgilendirme amaçlıdır.
      </p>
    </div>
  );
}

function PreMatchPrediction({ match, model, prediction }) {
  if (model.status === 'loading') return <SkeletonRows count={3} />;
  if (!prediction) return <p className="text-sm text-gray-500 font-editorial">Bu maç için yeterli veri yok.</p>;

  const finished = match.state === 'post' && match.home.score != null;
  const hs = Number(match.home.score);
  const as = Number(match.away.score);
  const outcome = finished ? (hs > as ? 'home' : hs === as ? 'draw' : 'away') : null;
  const favourite = ['home', 'draw', 'away'].reduce((best, k) => (prediction.probs[k] > prediction.probs[best] ? k : best), 'home');
  const label = { home: match.home.name, draw: 'Beraberlik', away: match.away.name };

  return (
    <div className="space-y-4">
      <OutcomeBar home={prediction.probs.home} draw={prediction.probs.draw} away={prediction.probs.away} labels={[match.home.name, match.away.name]} />
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          ['xG', `${prediction.lambdaHome.toFixed(1)} – ${prediction.lambdaAway.toFixed(1)}`],
          ['2.5 Üst', `%${Math.round(prediction.over25 * 100)}`],
          ['Olası skor', `${prediction.topScores[0].home}-${prediction.topScores[0].away}`],
        ].map(([k, v]) => (
          <div key={k} className="border border-gray-200 dark:border-dark-border py-2">
            <dt className="text-[10px] uppercase tracking-widest text-gray-500">{k}</dt>
            <dd className="font-mono font-bold text-black dark:text-white">{v}</dd>
          </div>
        ))}
      </dl>
      {finished && (
        <p className={`text-sm font-semibold px-3 py-2 border ${outcome === favourite ? 'border-green-600 text-green-700 dark:text-green-400' : 'border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-400'}`}>
          {outcome === favourite
            ? `✓ Model maç öncesi en olası sonucu doğru bildi: ${label[favourite]} (%${Math.round(prediction.probs[favourite] * 100)}).`
            : `Model maç öncesi ${label[favourite]} ihtimalini önde görüyordu (%${Math.round(prediction.probs[favourite] * 100)}); sonuç: ${label[outcome]} (%${Math.round(prediction.probs[outcome] * 100)}).`}
        </p>
      )}
      <p className="text-[10px] text-gray-500 leading-relaxed">Model yalnızca bu maçtan önce oynanan maçlarla eğitildi. Bilgilendirme amaçlıdır; bahis tavsiyesi değildir.</p>
    </div>
  );
}

/** Skor tabelasının altındaki gol ve kırmızı kart listesi (dakika sırasıyla) */
function ScoreEvents({ match }) {
  const kinds = ['goal', 'penaltyGoal', 'ownGoal', 'red'];
  const list = match.events.filter((e) => kinds.includes(e.kind));
  if (!list.length) return null;
  // ESPN kendi kalesine golü zaten golden yararlanan takıma yazar
  const sideOf = (e) => (e.teamId === match.home.id ? 'home' : 'away');
  return (
    <div className="grid grid-cols-2 gap-4 sm:gap-8 mt-5 pt-4 border-t border-gray-200 dark:border-dark-border text-xs text-gray-600 dark:text-gray-400">
      {['home', 'away'].map((side) => (
        <ul key={side} className={`space-y-1 min-w-0 ${side === 'home' ? 'text-right' : ''}`}>
          {list
            .filter((e) => sideOf(e) === side)
            .map((e, k) => (
              <li key={k} className={`flex items-baseline gap-1.5 min-w-0 ${side === 'home' ? 'flex-row-reverse' : ''}`}>
                <span aria-hidden="true" className="shrink-0">
                  {e.kind === 'red' ? '🟥' : '⚽'}
                </span>
                <span className="font-mono shrink-0">{e.minute}</span>
                <span className="truncate text-gray-800 dark:text-gray-200">
                  {e.player}
                  {e.kind === 'penaltyGoal' ? ' (P)' : e.kind === 'ownGoal' ? ' (KK)' : ''}
                </span>
              </li>
            ))}
        </ul>
      ))}
    </div>
  );
}

export default function Match() {
  const { leagueId, eventId } = useParams();
  const league = leagueById(leagueId);
  const { theme } = usePreferences();
  const summary = useAsync((signal) => fetchMatchSummary(leagueId, eventId, { signal }), `${leagueId}:${eventId}`);
  const standings = useAsync((signal) => fetchStandings(leagueId, { signal }), leagueId);
  const rows = useMemo(() => standings.data?.rows || [], [standings.data]);
  const model = useLeagueModel(leagueId, { rows });
  const match = summary.data;
  useDocumentTitle(match ? `${match.home?.name} - ${match.away?.name}` : 'Maç');
  const prediction = usePreMatchPrediction(match?.home && match?.away ? match : null, model, rows);
  const plays = useMatchPlays(match?.home && match?.away ? match : null);
  const positional = Boolean(plays.data?.positional);
  const playList = useMemo(() => plays.data?.plays || [], [plays.data]);
  const xg = useMemo(() => {
    if (!positional || !match?.home) return null;
    const sum = (id) => playList.filter((p) => p.kind === 'shot' && p.teamId === id).reduce((a, p) => a + (p.xg || 0), 0);
    return { home: sum(match.home.id), away: sum(match.away.id) };
  }, [positional, playList, match?.home, match?.away]);

  // Canlı maçta 30 saniyede bir yenile
  const { reload } = summary;
  useEffect(() => {
    if (match?.state !== 'in') return undefined;
    const id = setInterval(reload, 30_000);
    return () => clearInterval(id);
  }, [match?.state, reload]);

  if (summary.status === 'loading' && !match) return <PageSpinner label="Maç bilgileri yükleniyor..." />;
  if (!match || !match.home || !match.away) return <LoadError onRetry={summary.reload} message="Maç bilgisi şu an alınamadı." />;

  const live = match.state === 'in';
  const showScore = match.state !== 'pre';
  const kickoff = new Date(match.date);
  const surface = theme === 'dark' ? '#1e1e1e' : '#ffffff';
  const stripe = (t) => visibleOn([t.color, t.altColor].filter(Boolean), surface, theme === 'dark' ? '#555555' : '#d4d4d4');
  const liveBadge = live && <span className="text-[10px] font-bold uppercase tracking-widest text-accent-500 animate-pulse">Canlı</span>;
  const hasHalfTime = showScore && match.home.halfTime != null && match.away.halfTime != null && (match.state === 'post' || /HALFTIME|SECOND/.test(match.statusName));

  return (
    <div>
      <Link to={`/spor${leagueId === 'tur.1' ? '' : `?lig=${leagueId}`}`} className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-black dark:text-white hover:opacity-70 mb-6">
        <ArrowLeft size={16} /> {league.name}
      </Link>

      {/* Skor tabelası */}
      <header className={`panel relative overflow-hidden px-4 pt-6 pb-5 sm:p-6 md:p-8 mb-8 ${live ? '!border-accent-500 border-2' : ''}`}>
        <div className="absolute inset-x-0 top-0 flex h-1" aria-hidden="true">
          <span className="flex-1" style={{ background: stripe(match.home) }} />
          <span className="flex-1" style={{ background: stripe(match.away) }} />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] font-bold uppercase tracking-widest mb-5 sm:mb-6">
          <span className="text-gray-500">
            {league.flag} {league.name}
          </span>
          <span className="text-gray-300">·</span>
          {live ? (
            <span className="flex items-center gap-1.5 text-accent-500">
              <span className="w-2 h-2 rounded-full bg-accent-500 animate-pulse" /> {match.statusLabel === 'Devre Arası' ? 'Devre Arası' : `Canlı ${match.clock || ''}`}
            </span>
          ) : (
            <span className="text-black dark:text-white">
              {match.state === 'post'
                ? match.statusLabel || 'Maç sonu'
                : kickoff.toLocaleString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', ...(match.timeKnown ? { hour: '2-digit', minute: '2-digit' } : {}) })}
            </span>
          )}
        </div>

        {/* İki takım sütunu eşit genişlikte ve üstten hizalı: uzun adlar logoları kaydırmaz */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 sm:gap-4">
          {[match.home, match.away].map((team, i) => (
            <Link key={team.id} to={teamHref(leagueId, team.id)} className={`flex flex-col items-center gap-2 sm:gap-3 min-w-0 group ${i === 1 ? 'order-3' : ''}`}>
              <TeamLogo src={team.logo} name={team.name} size={80} className="!w-16 !h-16 md:!w-20 md:!h-20" />
              <span
                className={`font-serif text-[15px] sm:text-lg md:text-2xl text-center leading-tight text-black dark:text-white group-hover:underline [overflow-wrap:anywhere] ${team.winner ? 'font-black' : 'font-bold'}`}
              >
                {team.name}
              </span>
              <FormDots form={team.form} />
            </Link>
          ))}
          <div className="order-2 flex flex-col items-center min-w-[5rem] sm:min-w-[7rem]">
            <div className="h-16 md:h-20 flex items-center">
              {showScore ? (
                <span className={`font-mono font-black text-4xl sm:text-5xl md:text-6xl tabular whitespace-nowrap ${live ? 'text-accent-500' : 'text-black dark:text-white'}`}>
                  {match.home.score ?? 0}–{match.away.score ?? 0}
                </span>
              ) : (
                <span className="font-mono font-black text-2xl sm:text-3xl text-black dark:text-white">
                  {match.timeKnown ? kickoff.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : 'vs'}
                </span>
              )}
            </div>
            {hasHalfTime && (
              <span className="mt-1 text-[11px] font-mono text-gray-500 whitespace-nowrap">
                İY {match.home.halfTime}–{match.away.halfTime}
              </span>
            )}
            {xg && (
              <span className="mt-0.5 text-[11px] font-mono text-gray-500 whitespace-nowrap" title="Gol beklentisi">
                xG {xg.home.toLocaleString('tr-TR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}–
                {xg.away.toLocaleString('tr-TR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}
              </span>
            )}
          </div>
        </div>

        {showScore && <ScoreEvents match={match} />}

        <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 mt-5 text-[11px] text-gray-500">
          {match.venue && (
            <span className="flex items-center gap-1">
              <MapPin size={11} /> {match.venue}
            </span>
          )}
          {match.referee && (
            <span className="flex items-center gap-1">
              <Flag size={11} /> {match.referee}
            </span>
          )}
          {match.attendance ? (
            <span className="flex items-center gap-1">
              <Users size={11} /> {match.attendance.toLocaleString('tr-TR')} seyirci
            </span>
          ) : null}
          {live && (
            <button type="button" onClick={summary.reload} className="flex items-center gap-1 hover:text-black dark:hover:text-white">
              <RefreshCw size={11} className={summary.status === 'loading' ? 'animate-spin' : ''} /> 30 sn'de bir yenilenir
            </button>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8 min-w-0">
          {match.report && match.state === 'post' && (
            <Section title="Maç Raporu" icon={Newspaper}>
              <MatchReport report={match.report} />
            </Section>
          )}
          {match.state !== 'pre' && (
            <Section title={live ? 'Canlı Kazanma Olasılığı' : 'Maç İçi Olasılık Akışı'} icon={Activity} right={liveBadge}>
              {model.status === 'loading' ? <SkeletonRows count={3} /> : <LiveWinProbability match={match} pre={prediction} />}
            </Section>
          )}
          {positional && (
            <Section title="Baskı & xG Akışı" icon={TrendingUp} right={liveBadge}>
              <MatchMomentum match={match} plays={playList} />
            </Section>
          )}
          <Section title="Maç Akışı" icon={Clock}>
            <Timeline match={match} />
          </Section>
          <Section title="İstatistikler" icon={BarChart3}>
            <StatsPanel match={match} xg={xg} />
          </Section>
          {match.state !== 'pre' && (
            <Section title="Isı Haritası & Şutlar" icon={Flame} right={liveBadge}>
              <MatchHeatmap match={match} plays={plays} />
            </Section>
          )}
          <Section title="Kadrolar" icon={Users}>
            <Lineups match={match} />
          </Section>
          {match.videos.length > 0 && (
            <Section title="Videolar" icon={PlayCircle}>
              <MatchVideos videos={match.videos} />
            </Section>
          )}
          {match.commentary.length > 0 && (
            <Section title="Anlatım" icon={MessageSquare}>
              <Commentary items={match.commentary} />
            </Section>
          )}
        </div>

        <aside className="space-y-8">
          <Section title="AI Maç Öncesi Tahmin" icon={Sparkles}>
            <PreMatchPrediction match={match} model={model} prediction={prediction} />
          </Section>

          {rows.length > 0 && (
            <Section title="Puan Durumu" icon={Trophy}>
              <MiniStandings rows={rows} match={match} leagueId={leagueId} />
            </Section>
          )}

          <Section title="Son 5 Maç">
            <div className="space-y-4">
              {[match.home, match.away].map((team) => (
                <div key={team.id}>
                  <p className="flex items-center gap-2 text-xs font-bold text-black dark:text-white mb-1.5">
                    <TeamLogo src={team.logo} name={team.name} size={16} /> {team.name}
                  </p>
                  <ul className="space-y-1">
                    {team.last5.map((g, i) => (
                      <li key={i} className="flex items-center gap-2 text-xs">
                        <span
                          className={`w-5 h-5 flex items-center justify-center font-black text-white text-[10px] ${
                            g.result === 'W' ? 'bg-green-600' : g.result === 'L' ? 'bg-accent-500' : 'bg-gray-400'
                          }`}
                        >
                          {g.result === 'W' ? 'G' : g.result === 'L' ? 'M' : 'B'}
                        </span>
                        <span className="text-gray-500 w-6">{g.atVs === '@' ? 'Dep' : 'Ev'}</span>
                        <span className="flex-1 truncate text-gray-700 dark:text-gray-300">{g.opponent}</span>
                        <span className="font-mono font-bold">{g.score}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Section>

          {match.h2h.length > 0 && (
            <Section title="Aralarındaki Son Maçlar">
              <ul className="space-y-1.5 text-xs">
                {match.h2h.slice(0, 6).map((g) => (
                  <li key={g.id} className="flex items-center gap-2">
                    <span className="font-mono text-gray-500 w-20 shrink-0 whitespace-nowrap">{new Date(g.date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: '2-digit' })}</span>
                    <span className="flex-1 truncate text-right">{g.home}</span>
                    <span className="font-mono font-bold">
                      {g.homeScore}-{g.awayScore}
                    </span>
                    <span className="flex-1 truncate">{g.away}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </aside>
      </div>
    </div>
  );
}
