import { zoneLabel } from '../../services/sportsService';
import { LoadError, SkeletonRows, TeamLink } from './ui';

/**
 * full: tüm sütunlar (G/B/M, atılan/yenilen, maç başı puan); compact: kenar çubuğu için
 */
export default function StandingsTable({ leagueId, standings, status, highlight = [], full = false, limit, onRetry }) {
  if (status === 'loading') return <SkeletonRows count={full ? 14 : 8} height="h-7" />;
  if (status === 'error') return <LoadError onRetry={onRetry} message="Puan durumu şu an alınamadı." />;
  if (!standings?.rows.length) return <p className="text-sm text-gray-500 font-editorial">Bu turnuva için puan durumu şu an mevcut değil.</p>;

  const rows = limit ? standings.rows.slice(0, limit) : standings.rows;
  const zones = [...new Map(standings.rows.filter((r) => r.zone).map((r) => [zoneLabel(r.zone), r.zoneColor])).entries()];
  const cell = full ? 'py-2' : 'py-1.5';

  return (
    <>
      <div className="overflow-x-auto -mx-2">
        <table className={`w-full ${full ? 'text-sm' : 'text-xs'} text-black dark:text-white tabular`}>
          <thead>
            <tr className="text-[10px] uppercase tracking-widest text-gray-500 border-b border-gray-200 dark:border-dark-border">
              <th className="text-left py-2 pl-2 w-7">#</th>
              <th className="text-left py-2">Takım</th>
              <th className="py-2 w-8" title="Oynanan">O</th>
              <th className={`py-2 w-8 ${full ? 'hidden sm:table-cell' : 'hidden'}`} title="Galibiyet">G</th>
              <th className={`py-2 w-8 ${full ? 'hidden sm:table-cell' : 'hidden'}`} title="Beraberlik">B</th>
              <th className={`py-2 w-8 ${full ? 'hidden sm:table-cell' : 'hidden'}`} title="Mağlubiyet">M</th>
              {full && <th className="py-2 w-14 hidden md:table-cell" title="Atılan:Yenilen">A:Y</th>}
              <th className="py-2 w-10" title="Averaj">AV</th>
              {full && <th className="py-2 w-12 hidden md:table-cell" title="Maç başı puan">P/M</th>}
              <th className="py-2 w-9 pr-2 text-right" title="Puan">P</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.teamId}
                className={`border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-900 ${
                  highlight.includes(r.teamId) ? 'bg-yellow-50 dark:bg-yellow-900/20' : ''
                }`}
              >
                <td className={`${cell} pl-2 font-bold relative`}>
                  {r.zoneColor && <span className="absolute left-0 top-1 bottom-1 w-[3px]" style={{ backgroundColor: r.zoneColor }} aria-hidden="true" />}
                  {r.rank}
                </td>
                <td className={cell}>
                  <TeamLink leagueId={leagueId} team={{ id: r.teamId, name: r.name, logo: r.logo }} size={full ? 22 : 18} className="font-semibold" />
                </td>
                <td className="text-center">{r.played}</td>
                <td className={`text-center ${full ? 'hidden sm:table-cell' : 'hidden'}`}>{r.won}</td>
                <td className={`text-center ${full ? 'hidden sm:table-cell' : 'hidden'}`}>{r.drawn}</td>
                <td className={`text-center ${full ? 'hidden sm:table-cell' : 'hidden'}`}>{r.lost}</td>
                {full && (
                  <td className="text-center hidden md:table-cell text-gray-600 dark:text-gray-400">
                    {r.gf}:{r.ga}
                  </td>
                )}
                <td className="text-center">{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                {full && <td className="text-center hidden md:table-cell text-gray-600 dark:text-gray-400">{r.played ? (r.points / r.played).toFixed(2) : '—'}</td>}
                <td className="text-right pr-2 font-black">{r.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {zones.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-gray-500">
          {zones.map(([zone, color]) => (
            <li key={zone} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5" style={{ backgroundColor: color }} aria-hidden="true" /> {zone}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
