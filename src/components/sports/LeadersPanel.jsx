import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown } from 'lucide-react';
import useAsync from '../../hooks/useAsync';
import { fetchKeepers, fetchLeaders, headshotUrl, totalLeagueGames } from '../../services/sportsService';
import { goldenBootOdds, projectPlayer } from '../../utils/seasonSimulator';
import { kingOdds, projectKeeperWithModel, projectPlayerWithModel, teamRemainingGoals } from '../../utils/playerModel';
import { LoadError, MiniBar, PlayerAvatar, SkeletonRows, pct, playerHref } from './ui';

const TABS = [
  { key: 'goals', label: 'Gol krallığı', unit: 'gol' },
  { key: 'assists', label: 'Asist krallığı', unit: 'asist' },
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

const th = 'py-2 px-1 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 leading-tight align-bottom';

/** Sıralama + sezon sonu tahmini + krallık olasılığı: lider kartı ve tablo aynı hesabı kullanır */
function useRace(list, statKey, rows, total, ratings) {
  const teamInfo = useCallback(
    (id) => {
      const r = rows.find((x) => String(x.teamId) === String(id));
      if (!r) return null;
      const remaining = Math.max(0, total - r.played);
      return { played: r.played, remaining, goals: r.gf, remainingGoals: ratings ? teamRemainingGoals(ratings, id, { remaining }) : null };
    },
    [rows, total, ratings]
  );
  const sorted = useMemo(() => [...(list || [])].sort((a, b) => b[statKey] - a[statKey] || a.appearances - b.appearances), [list, statKey]);
  const odds = useMemo(() => {
    if (!rows.length || !sorted.length) return {};
    return ratings ? kingOdds(sorted, teamInfo, { key: statKey }) : goldenBootOdds(sorted, teamInfo, { key: statKey });
  }, [sorted, teamInfo, statKey, rows.length, ratings]);
  return { sorted, odds, teamInfo };
}

/** Lider(ler) ve krallık favorisi. Eşitlikte "ortak lider" yazar. */
function LeaderCard({ leagueId, race, statKey, unit }) {
  const { sorted, odds } = race;
  if (!sorted.length) return null;
  const top = sorted[0][statKey];
  const leaders = sorted.filter((p) => p[statKey] === top);
  const favorite = Object.keys(odds).length ? [...sorted].sort((a, b) => (odds[b.id] || 0) - (odds[a.id] || 0))[0] : null;
  const main = leaders[0];
  const title = statKey === 'goals' ? 'Gol krallığı' : 'Asist krallığı';

  return (
    <div className="mb-6 border-2 border-black dark:border-white p-4 sm:p-5 grid sm:grid-cols-[minmax(0,1fr)_auto] gap-4 items-center">
      <div className="flex items-center gap-4 min-w-0">
        <PlayerAvatar src={headshotUrl(main.id)} name={main.name} size={60} fallbackLogo={main.team?.logo} />
        <div className="min-w-0">
          <span className="flex items-center gap-1.5 kicker !text-[11px] text-gray-600 dark:text-gray-400">
            <Crown size={12} /> {title} · {leaders.length > 1 ? `${leaders.length} oyuncu ortak lider` : 'lider'}
          </span>
          <span className="block font-serif font-black text-2xl leading-tight text-black dark:text-white">
            {leaders.slice(0, 3).map((p, i) => (
              <span key={p.id}>
                {i > 0 && <span className="text-gray-400 font-normal"> · </span>}
                <Link to={playerHref(leagueId, p.id)} className="hover:underline underline-offset-4">
                  {p.name}
                </Link>
              </span>
            ))}
            {leaders.length > 3 && <span className="text-gray-500 text-lg font-normal"> +{leaders.length - 3}</span>}
          </span>
          <span className="text-xs text-gray-600 dark:text-gray-400">{leaders.map((p) => p.team?.name).filter((v, i, a) => a.indexOf(v) === i).join(', ')}</span>
        </div>
      </div>
      <div className="flex sm:flex-col items-baseline sm:items-end gap-x-4 gap-y-1">
        <span className="cond font-extrabold text-[44px] leading-none tabular text-black dark:text-white">
          {top} <span className="text-base font-bold">{unit}</span>
        </span>
        {favorite && odds[favorite.id] > 0 && (
          <span className="text-xs text-gray-600 dark:text-gray-400 sm:text-right">
            Krallık favorisi: <strong className="text-black dark:text-white">{favorite.name}</strong> {pct(odds[favorite.id])}
          </span>
        )}
      </div>
    </div>
  );
}

function ChanceCell({ value }) {
  // %1'in altı pratikte şanssız: çubuk yerine soluk yazı
  if (!value || value < 0.01) return <span className="block text-right font-mono text-[11px] text-gray-400">{value > 0 ? '<%1' : '—'}</span>;
  return <MiniBar value={value} />;
}

function ScorersTable({ leagueId, race, statKey, ratings }) {
  const [showAll, setShowAll] = useState(false);
  const { sorted, odds, teamInfo } = race;
  const rankList = ranks(sorted, statKey);
  const visible = showAll ? sorted : sorted.slice(0, 20);
  const label = statKey === 'goals' ? 'Gol' : 'Asist';

  return (
    <>
      <div className="overflow-x-auto -mx-2">
        <table className="w-full text-sm text-black dark:text-white tabular">
          <thead>
            <tr className="border-b-2 border-black dark:border-gray-200">
              <th className={`${th} text-left pl-2 w-8`}>#</th>
              <th className={`${th} text-left`}>Oyuncu</th>
              <th className={`${th} w-12 text-center`}>Maç</th>
              <th className={`${th} w-12 text-center`}>{label}</th>
              <th className={`${th} w-16 text-center hidden sm:table-cell`}>Maç başı</th>
              <th className={`${th} w-24 text-center hidden md:table-cell`} title="Bugünkü temposu ve takımının kalan maçlarına göre sezonu bitirmesi beklenen sayı; altındaki aralık %80 olasılıklı">
                Sezon sonu tahmini
              </th>
              <th className={`${th} w-24 text-right pr-2`} title={`${label} krallığını kazanma olasılığı`}>
                Krallık şansı
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p, i) => {
              const info = teamInfo(p.team.id) || {};
              const proj = ratings ? projectPlayerWithModel(p, info) : projectPlayer(p, { teamPlayed: info.played, teamRemaining: info.remaining });
              const projValue = statKey === 'goals' ? proj.projGoals : proj.projAssists;
              const range = statKey === 'goals' ? proj.goalsRange : proj.assistsRange;
              return (
                <tr key={p.id} className="border-b border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-900">
                  <td className="py-2.5 pl-2 font-bold text-gray-500">{rankList[i]}</td>
                  <td className="py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar src={headshotUrl(p.id)} name={p.name} size={30} fallbackLogo={p.team?.logo} />
                      <div className="min-w-0">
                        <Link to={playerHref(leagueId, p.id)} className="block font-semibold truncate hover:underline underline-offset-2">
                          {p.name}
                        </Link>
                        <span className="block text-[11px] text-gray-500 truncate">{p.team?.name}</span>
                      </div>
                    </div>
                  </td>
                  <td className="text-center text-gray-600 dark:text-gray-400">{p.appearances}</td>
                  <td className="text-center font-black text-base">{p[statKey]}</td>
                  <td className="text-center hidden sm:table-cell text-gray-600 dark:text-gray-400">{p.appearances ? (p[statKey] / p.appearances).toFixed(2) : '—'}</td>
                  <td className="text-center hidden md:table-cell" title={`%80 olasılıkla ${range[0]} ile ${range[1]} arası`}>
                    <span className="font-bold">≈{Math.round(projValue)}</span>
                    <span className="text-[11px] text-gray-500"> ({range[0]}–{range[1]})</span>
                  </td>
                  <td className="pr-2">
                    <ChanceCell value={odds[p.id] || 0} />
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
          <tr className="border-b-2 border-black dark:border-gray-200">
            <th className={`${th} text-left pl-2 w-8`}>#</th>
            <th className={`${th} text-left`}>Kaleci</th>
            <th className={`${th} w-12 text-center`}>Maç</th>
            <th className={`${th} w-16 text-center`}>Kurtarış</th>
            <th className={`${th} w-16 text-center hidden sm:table-cell`}>Yenilen gol</th>
            <th className={`${th} w-16 text-center`} title="Kurtarış / (kurtarış + yenilen gol)">
              Kurtarış oranı
            </th>
            <th className={`${th} w-20 text-center`}>Gol yemediği maç</th>
            <th className={`${th} w-20 text-right pr-2 hidden md:table-cell`} title="Sezon sonunda beklenen gol yemediği maç sayısı">
              Sezon sonu tahmini
            </th>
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
              <tr key={k.id} className="border-b border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-900">
                <td className="py-2.5 pl-2 font-bold text-gray-500">{i + 1}</td>
                <td className="py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatar src={headshotUrl(k.id)} name={k.name} size={30} fallbackLogo={row?.logo} />
                    <div className="min-w-0">
                      <Link to={playerHref(leagueId, k.id)} className="block font-semibold truncate hover:underline underline-offset-2">
                        {k.name}
                      </Link>
                      {row && <span className="block text-[11px] text-gray-500 truncate">{row.name}</span>}
                    </div>
                  </div>
                </td>
                <td className="text-center text-gray-600 dark:text-gray-400">{k.appearances}</td>
                <td className="text-center font-black text-base">{k.saves}</td>
                <td className="text-center hidden sm:table-cell">{k.goalsConceded}</td>
                <td className="text-center">{pct(k.savePct)}</td>
                <td className="text-center font-bold">{k.cleanSheets}</td>
                <td className="text-right pr-2 hidden md:table-cell">≈{Math.round(projCs)}</td>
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
  const statKey = tab === 'assists' ? 'assists' : 'goals';
  const race = useRace(statKey === 'goals' ? leaders.data?.goals : leaders.data?.assists, statKey, rows, total, ratings);
  const current = TABS.find((t) => t.key === tab);

  return (
    <div>
      <div className="flex border-[1.5px] border-black dark:border-gray-200 w-fit mb-6" role="tablist" aria-label="İstatistik türü">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`min-h-[40px] px-4 text-xs font-bold uppercase tracking-wider transition-colors ${
              tab === t.key ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-gray-700 dark:text-gray-300 hover:text-black dark:hover:text-white'
            }`}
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
          <>
            <LeaderCard leagueId={leagueId} race={race} statKey={statKey} unit={current.unit} />
            <ScorersTable leagueId={leagueId} race={race} statKey={statKey} ratings={ratings} />
          </>
        ))}

      {tab === 'keepers' &&
        (keepers.status === 'loading' ? (
          <SkeletonRows count={10} height="h-10" />
        ) : keepers.status === 'error' || !keepers.data?.length ? (
          <LoadError onRetry={keepers.reload} message="Kaleci istatistikleri şu an alınamadı." />
        ) : (
          <KeepersTable leagueId={leagueId} keepers={keepers.data} rows={rows} total={total} ratings={ratings} />
        ))}

      <div className="mt-5 text-xs text-gray-600 dark:text-gray-400 leading-relaxed space-y-1">
        {tab === 'keepers' ? (
          <p>
            <strong>Kurtarış oranı:</strong> kaleye gelen isabetli şutların yüzde kaçını kurtardığı. <strong>Sezon sonu tahmini:</strong> sezonu kaç maçta gol yemeden bitirmesinin beklendiği.
          </p>
        ) : (
          <p>
            <strong>Sezon sonu tahmini:</strong> oyuncunun bugünkü temposu ve takımının kalan maçlarına göre sezonu kaç {current.unit}le bitirmesinin beklendiği; parantez içi %80 olasılıklı aralık.{' '}
            <strong>Krallık şansı:</strong> kalan maçlar 5.000 kez simüle edilerek bulunan, krallığı kazanma olasılığı.
          </p>
        )}
        <details className="text-[11px] text-gray-500">
          <summary className="cursor-pointer select-none hover:text-black dark:hover:text-white">Nasıl hesaplanıyor?</summary>
          <p className="mt-1">
            {ratings
              ? 'Oyuncunun takım gollerindeki payı (az maçta lig ortalamasına doğru küçültülerek, Gamma-Poisson) × takımın kalan maçlarda modelden beklenen golleri × forma şansı. Krallık olasılığı ilk 15 aday için, paydaki belirsizlik de örneklenerek 5.000 simülasyonla hesaplanır.'
              : 'Oyuncunun maç başı katkısı (az maçta ortalamaya doğru küçültülerek), takımın kalan maç sayısı ve forma şansı. Krallık olasılığı ilk 15 aday için 5.000 Poisson simülasyonuyla hesaplanır.'}{' '}
            Veri: ESPN.
          </p>
        </details>
      </div>
    </div>
  );
}
