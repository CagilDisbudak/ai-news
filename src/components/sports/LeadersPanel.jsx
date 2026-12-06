import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown } from 'lucide-react';
import useAsync from '../../hooks/useAsync';
import { fetchKeepers, fetchLeaders, headshotUrl, totalLeagueGames } from '../../services/sportsService';
import { goldenBootOdds, projectPlayer } from '../../utils/seasonSimulator';
import { kingOdds, projectKeeperWithModel, projectPlayerWithModel, teamRemainingGoals } from '../../utils/playerModel';
import { LoadError, MiniBar, PlayerAvatar, SkeletonRows, TeamLink, pct, playerHref } from './ui';

const TABS = [
  { key: 'goals', label: 'Gol Krallığı' },
  { key: 'assists', label: 'Asist Krallığı' },
  { key: 'keepers', label: 'Kaleciler' },
];

/** Eşit değerlere aynı sırayı verir (1, 2, 2, 4) */
function ranks(list, key) {
  let last = null;
  let rank = 0;
  return list.map((item, i) => {
    if (item[key] !== last) {
      rank = i + 1;
      last = item[key];
    }
    return rank;
  });
}

function ScorersTable({ leagueId, list, statKey, rows, total, ratings }) {
  const [showAll, setShowAll] = useState(false);
  const teamInfo = useCallback(
    (id) => {
      const r = rows.find((x) => String(x.teamId) === String(id));
      if (!r) return null;
      const remaining = Math.max(0, total - r.played);
      return { played: r.played, remaining, goals: r.gf, remainingGoals: ratings ? teamRemainingGoals(ratings, id, { remaining }) : null };
    },
    [rows, total, ratings]
  );
  const sorted = useMemo(() => [...list].sort((a, b) => b[statKey] - a[statKey] || a.appearances - b.appearances), [list, statKey]);
  const odds = useMemo(() => {
    if (!rows.length) return {};
    return ratings ? kingOdds(sorted, teamInfo, { key: statKey }) : goldenBootOdds(sorted, teamInfo, { key: statKey });
  }, [sorted, teamInfo, statKey, rows.length, ratings]);
  const rankList = ranks(sorted, statKey);
  const visible = showAll ? sorted : sorted.slice(0, 20);
  const label = statKey === 'goals' ? 'Gol' : 'Asist';

  return (
    <>
      <div className="overflow-x-auto -mx-2">
        <table className="w-full text-sm text-black dark:text-white tabular">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest text-gray-500 border-b border-gray-200 dark:border-dark-border">
              <th className="text-left py-2 pl-2 w-8">#</th>
              <th className="text-left py-2">Oyuncu</th>
              <th className="py-2 w-10" title="Maç">M</th>
              <th className="py-2 w-12" title={label}>{statKey === 'goals' ? 'G' : 'A'}</th>
              <th className="py-2 w-14 hidden sm:table-cell" title="Maç başı">/Maç</th>
              <th className="py-2 w-28 hidden md:table-cell" title="Sezon sonu tahmini (%80 aralık)">Tahmin</th>
              <th className="py-2 pr-2 w-24 text-right" title={`${label} krallığı olasılığı`}>Krallık</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p, i) => {
              const info = teamInfo(p.team.id) || {};
              const proj = ratings ? projectPlayerWithModel(p, info) : projectPlayer(p, { teamPlayed: info.played, teamRemaining: info.remaining });
              const projValue = statKey === 'goals' ? proj.projGoals : proj.projAssists;
              const range = statKey === 'goals' ? proj.goalsRange : proj.assistsRange;
              return (
                <tr key={p.id} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-900">
                  <td className="py-2 pl-2 font-bold">{rankList[i]}</td>
                  <td className="py-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar src={headshotUrl(p.id)} name={p.name} size={32} />
                      <div className="min-w-0">
                        <Link to={playerHref(leagueId, p.id)} className="block font-semibold truncate hover:underline underline-offset-2">
                          {p.name}
                        </Link>
                        <TeamLink leagueId={leagueId} team={p.team} size={13} className="text-[11px] text-gray-500" />
                      </div>
                    </div>
                  </td>
                  <td className="text-center">{p.appearances}</td>
                  <td className="text-center font-black text-base">{p[statKey]}</td>
                  <td className="text-center hidden sm:table-cell text-gray-600 dark:text-gray-400">{p.appearances ? (p[statKey] / p.appearances).toFixed(2) : '—'}</td>
                  <td className="text-center hidden md:table-cell">
                    <span className="font-bold">{projValue.toFixed(1)}</span>
                    <span className="block text-[10px] text-gray-500">
                      {range[0]}–{range[1]}
                    </span>
                  </td>
                  <td className="pr-2">
                    <MiniBar value={odds[p.id] || 0} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {sorted.length > 20 && (
        <button type="button" className="btn-outline mt-4 w-full" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Daha az göster' : `Tümünü göster (${sorted.length})`}
        </button>
      )}
    </>
  );
}

function KeepersTable({ leagueId, keepers, rows, total, ratings }) {
  const sorted = [...keepers].sort((a, b) => b.saves - a.saves);
  return (
    <div className="overflow-x-auto -mx-2">
      <table className="w-full text-sm text-black dark:text-white tabular">
        <thead>
          <tr className="text-[10px] uppercase tracking-widest text-gray-500 border-b border-gray-200 dark:border-dark-border">
            <th className="text-left py-2 pl-2 w-8">#</th>
            <th className="text-left py-2">Kaleci</th>
            <th className="py-2 w-10" title="Maç">M</th>
            <th className="py-2 w-12" title="Kurtarış">KUR</th>
            <th className="py-2 w-12 hidden sm:table-cell" title="Yenilen gol">YG</th>
            <th className="py-2 w-14" title="Kurtarış yüzdesi">KUR%</th>
            <th className="py-2 w-12" title="Gol yemediği maç">GYM</th>
            <th className="py-2 pr-2 w-20 text-right hidden md:table-cell" title="Sezon sonu gol yemediği maç tahmini">Tahmin</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((k, i) => {
            const row = rows.find((r) => String(r.teamId) === String(k.teamId));
            const remaining = row ? Math.max(0, total - row.played) : 0;
            const availability = row?.played ? Math.min(1, k.appearances / row.played) : 0.8;
            const csRate = k.appearances ? (k.cleanSheets + 0.25 * 3) / (k.appearances + 3) : 0.25;
            const projCs =
              ratings && row
                ? projectKeeperWithModel(k, { ratings, teamId: row.teamId, teamRow: row, remaining }).projCleanSheets
                : k.cleanSheets + csRate * remaining * availability;
            return (
              <tr key={k.id} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-900">
                <td className="py-2 pl-2 font-bold">{i + 1}</td>
                <td className="py-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatar src={headshotUrl(k.id)} name={k.name} size={32} />
                    <div className="min-w-0">
                      <Link to={playerHref(leagueId, k.id)} className="block font-semibold truncate hover:underline underline-offset-2">
                        {k.name}
                      </Link>
                      {row && <TeamLink leagueId={leagueId} team={{ id: row.teamId, name: row.name, logo: row.logo }} size={13} className="text-[11px] text-gray-500" />}
                    </div>
                  </div>
                </td>
                <td className="text-center">{k.appearances}</td>
                <td className="text-center font-black text-base">{k.saves}</td>
                <td className="text-center hidden sm:table-cell">{k.goalsConceded}</td>
                <td className="text-center">{pct(k.savePct)}</td>
                <td className="text-center font-bold">{k.cleanSheets}</td>
                <td className="text-right pr-2 hidden md:table-cell font-mono">{projCs.toFixed(1)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function LeadersPanel({ leagueId, rows, model }) {
  const ratings = model?.ratings || null;
  const [tab, setTab] = useState('goals');
  const leaders = useAsync((signal) => fetchLeaders(leagueId, { signal }), leagueId);
  const keepers = useAsync((signal) => fetchKeepers(leagueId, { signal, limit: 12 }), `${leagueId}:keepers`, { enabled: tab === 'keepers' });
  const total = totalLeagueGames(leagueId, rows.length);

  const top = useMemo(
    () => [...(leaders.data?.goals || [])].sort((a, b) => b.goals - a.goals || a.appearances - b.appearances)[0],
    [leaders.data]
  );

  return (
    <div>
      {top && (
        <Link
          to={playerHref(leagueId, top.id)}
          className="group mb-6 flex items-center gap-4 border-2 border-black dark:border-white p-4 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors"
        >
          <PlayerAvatar src={headshotUrl(top.id)} name={top.name} size={64} />
          <div className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-gray-500 group-hover:text-gray-300 dark:group-hover:text-gray-600">
              <Crown size={12} /> Gol krallığı lideri
            </span>
            <span className="block font-serif font-black text-2xl truncate">{top.name}</span>
            <span className="text-xs">{top.team.name}</span>
          </div>
          <div className="text-right">
            <span className="block font-serif font-black text-4xl tabular">{top.goals}</span>
            <span className="text-[10px] uppercase tracking-widest">gol · {top.appearances} maç</span>
          </div>
        </Link>
      )}

      <div className="flex gap-1 mb-4 border-b border-gray-200 dark:border-dark-border" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`filter-btn ${tab === t.key ? 'active' : ''}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab !== 'keepers' &&
        (leaders.status === 'loading' ? (
          <SkeletonRows count={10} height="h-10" />
        ) : leaders.status === 'error' || !leaders.data ? (
          <LoadError onRetry={leaders.reload} message="Oyuncu istatistikleri şu an alınamadı." />
        ) : (
          <ScorersTable
            leagueId={leagueId}
            list={tab === 'goals' ? leaders.data.goals : leaders.data.assists}
            statKey={tab}
            rows={rows}
            total={total}
            ratings={ratings}
          />
        ))}

      {tab === 'keepers' &&
        (keepers.status === 'loading' ? (
          <SkeletonRows count={10} height="h-10" />
        ) : keepers.status === 'error' || !keepers.data?.length ? (
          <LoadError onRetry={keepers.reload} message="Kaleci istatistikleri şu an alınamadı." />
        ) : (
          <KeepersTable leagueId={leagueId} keepers={keepers.data} rows={rows} total={total} ratings={ratings} />
        ))}

      <p className="mt-4 text-[10px] text-gray-500 leading-relaxed">
        {ratings
          ? 'Tahmin: oyuncunun takım gollerindeki payı (Gamma-Poisson ile küçültülerek) × takımın kalan maçlarda modelden beklenen golleri × forma şansı. Krallık olasılığı ilk 15 aday için, paydaki belirsizlik de örneklenerek 5.000 simülasyonla hesaplanır.'
          : 'Tahmin: oyuncunun maç başı katkısı (az maçta ortalamaya doğru küçültülerek), takımın kalan maç sayısı ve forma şansı. Krallık olasılığı ilk 15 aday için 5.000 Poisson simülasyonuyla hesaplanır.'}{' '}
        KUR% = kurtarış / (kurtarış + yenilen gol). Veri: ESPN.
      </p>
    </div>
  );
}
