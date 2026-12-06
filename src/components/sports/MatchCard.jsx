import { Link } from 'react-router-dom';
import { useMemo } from 'react';
import { Activity, BarChart3, Sparkles } from 'lucide-react';
import { leagueById } from '../../services/sportsService';
import { FormDots, OutcomeBar, TeamLink, matchHref } from './ui';
import { liveProbabilities, parseMinute } from '../../utils/liveModel';

export default function MatchCard({ match, onPredict, estimate, showDate = false }) {
  const live = match.state === 'in';
  const done = match.state === 'post';
  const time = match.timeKnown === false ? 'Saat belli değil' : new Date(match.date).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const day = new Date(match.date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'short' });
  const goals = match.keyEvents.filter((e) => e.isGoal || e.isRed);

  // Canlı tahmin: maç öncesi gol beklentisi + dakika + skor + kırmızı kartlar
  const live_ = useMemo(() => {
    if (!live || !estimate) return null;
    const pre = estimate(match);
    if (!pre) return null;
    const reds = (id) => match.keyEvents.filter((e) => e.isRed && String(e.teamId) === String(id)).length;
    return liveProbabilities({
      lambdaHome: pre.lambdaHome,
      lambdaAway: pre.lambdaAway,
      minute: parseMinute(match.clock, match.statusName) ?? 0,
      homeGoals: Number(match.home.score) || 0,
      awayGoals: Number(match.away.score) || 0,
      homeReds: reds(match.home.id),
      awayReds: reds(match.away.id),
    });
  }, [live, estimate, match]);

  const renderTeam = (team, opponent) => (
    <div className={`flex items-center gap-2.5 min-w-0 ${done && !team.winner && opponent?.winner ? 'opacity-60' : ''}`}>
      <TeamLink leagueId={match.leagueId} team={team} size={26} className={team.winner ? 'font-black' : 'font-semibold'} />
      <FormDots form={match.state === 'pre' ? team.form : ''} />
    </div>
  );

  return (
    <article className={`group relative panel p-4 transition-colors hover:!border-black dark:hover:!border-white ${live ? '!border-accent-500' : ''}`}>
      {/* Kartın tamamı maç detayına gider; içteki takım linkleri ve butonlar üstte kalır */}
      <Link to={matchHref(match.leagueId, match.id)} className="absolute inset-0 z-0" aria-label={`${match.home.name} - ${match.away.name} maç detayı`} />
      <div className="flex items-center justify-between mb-3 text-[10px] font-bold uppercase tracking-widest gap-2">
        <span className="text-gray-500 truncate">{showDate ? day : match.venue || leagueById(match.leagueId).name}</span>
        {live ? (
          <span className="flex items-center gap-1.5 text-accent-500 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-accent-500 animate-pulse" />
            {match.statusLabel === 'Devre Arası' ? 'Devre Arası' : match.clock || 'Canlı'}
          </span>
        ) : (
          <span className={`shrink-0 ${done ? 'text-black dark:text-white' : 'text-gray-500'}`}>{match.statusLabel || time}</span>
        )}
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 items-center text-sm text-black dark:text-white">
        {renderTeam(match.home, match.away)}
        <span className={`font-mono text-lg font-bold tabular text-right ${live ? 'text-accent-500' : ''}`}>{match.state === 'pre' ? '' : match.home.score}</span>
        {renderTeam(match.away, match.home)}
        <span className={`font-mono text-lg font-bold tabular text-right ${live ? 'text-accent-500' : ''}`}>{match.state === 'pre' ? '' : match.away.score}</span>
      </div>

      {match.state !== 'pre' && (
        <span className="absolute top-3 right-3 hidden group-hover:flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-gray-500 bg-white dark:bg-dark-card pl-2">
          <BarChart3 size={11} /> İstatistikler
        </span>
      )}
      {goals.length > 0 && (
        <ul className="mt-3 pt-3 border-t border-gray-200 dark:border-dark-border text-[11px] text-gray-600 dark:text-gray-400 space-y-0.5">
          {goals.map((g, i) => (
            <li key={i} className={`flex gap-2 ${g.teamId === match.away.id ? 'justify-end text-right' : ''}`}>
              <span className="font-mono">{g.minute}</span>
              <span>
                {g.isRed ? '🟥' : '⚽'} {g.player}
              </span>
            </li>
          ))}
        </ul>
      )}

      {live_ && (
        <div className="mt-3 pt-3 border-t border-gray-200 dark:border-dark-border">
          <div className="flex items-center justify-between mb-1.5">
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-accent-500">
              <Activity size={11} /> Canlı tahmin
            </span>
            <span className="text-[10px] font-mono text-gray-500">
              tahmini skor {live_.expectedFinal.home.toFixed(1)}–{live_.expectedFinal.away.toFixed(1)}
            </span>
          </div>
          <OutcomeBar home={live_.probs.home} draw={live_.probs.draw} away={live_.probs.away} compact />
          <div className="flex justify-between text-[9px] uppercase tracking-widest text-gray-500 mt-1">
            <span>{match.home.name}</span>
            <span className="relative z-10 font-bold text-black dark:text-white">Canlı analiz →</span>
            <span>{match.away.name}</span>
          </div>
        </div>
      )}

      {match.state === 'pre' && onPredict && (
        <div className="mt-3 pt-3 border-t border-gray-200 dark:border-dark-border flex justify-between items-center">
          <span className="text-[10px] uppercase tracking-widest text-gray-400">Son 5 maç formu</span>
          <button
            type="button"
            onClick={() => onPredict(match)}
            className="relative z-10 flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-black dark:text-white hover:underline"
          >
            <Sparkles size={12} /> AI Tahmin
          </button>
        </div>
      )}
    </article>
  );
}
