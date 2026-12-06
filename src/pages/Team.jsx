import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, HeartPulse, CalendarDays, Crown, Hand, Sparkles, Target } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import StandingsTable from '../components/sports/StandingsTable';
import { FormDots, LoadError, OutcomeBar, PlayerAvatar, POSITION_TR, SkeletonRows, StatTile, TeamLink, TeamLogo, matchHref, playerHref } from '../components/sports/ui';
import useAsync from '../hooks/useAsync';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useLeagueModel from '../hooks/useLeagueModel';
import { fetchRoster, fetchStandings, fetchTeamSeason, leagueById, totalLeagueGames, zoneLabel } from '../services/sportsService';
import { projectTeam } from '../utils/seasonSimulator';

const POSITION_ORDER = ['G', 'D', 'M', 'F'];

function resultFor(match, teamId) {
  const isHome = String(match.home.id) === String(teamId);
  const us = Number(isHome ? match.home.score : match.away.score);
  const them = Number(isHome ? match.away.score : match.home.score);
  if (Number.isNaN(us) || Number.isNaN(them)) return null;
  return { code: us > them ? 'W' : us < them ? 'L' : 'D', us, them, isHome, opponent: isHome ? match.away : match.home };
}

function SquadTable({ leagueId, athletes }) {
  const groups = POSITION_ORDER.map((pos) => ({
    pos,
    players: athletes.filter((a) => a.position === pos).sort((a, b) => b.stats.appearances - a.stats.appearances || Number(a.jersey) - Number(b.jersey)),
  })).filter((g) => g.players.length);
  const others = athletes.filter((a) => !POSITION_ORDER.includes(a.position));
  if (others.length) groups.push({ pos: '?', players: others });

  return (
    <div className="space-y-8">
      {groups.map(({ pos, players }) => (
        <div key={pos}>
          <h3 className="text-xs font-bold uppercase tracking-widest text-gray-500 mb-2">{POSITION_TR[pos] || 'Diğer'} ({players.length})</h3>
          <div className="overflow-x-auto -mx-2">
            <table className="w-full text-sm text-black dark:text-white tabular">
              <thead>
                <tr className="text-[10px] uppercase tracking-widest text-gray-500 border-b border-gray-200 dark:border-dark-border">
                  <th className="text-left py-2 pl-2 w-8">No</th>
                  <th className="text-left py-2">Oyuncu</th>
                  <th className="py-2 w-10" title="Maç">M</th>
                  {pos === 'G' ? (
                    <>
                      <th className="py-2 w-12" title="Kurtarış">KUR</th>
                      <th className="py-2 w-12" title="Yenilen gol">YG</th>
                      <th className="py-2 w-14 hidden sm:table-cell" title="Kurtarış yüzdesi">KUR%</th>
                    </>
                  ) : (
                    <>
                      <th className="py-2 w-10" title="Gol">G</th>
                      <th className="py-2 w-10" title="Asist">A</th>
                      <th className="py-2 w-12 hidden sm:table-cell" title="Şut / isabetli">Şut</th>
                    </>
                  )}
                  <th className="py-2 pr-2 w-14 text-right hidden sm:table-cell" title="Sarı / kırmızı kart">Kart</th>
                </tr>
              </thead>
              <tbody>
                {players.map((p) => {
                  const s = p.stats;
                  const faced = s.saves + s.goalsConceded;
                  return (
                    <tr key={p.id} className={`border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-900 ${s.appearances ? '' : 'opacity-60'}`}>
                      <td className="py-2 pl-2 font-mono text-gray-500">{p.jersey}</td>
                      <td className="py-2">
                        <Link to={playerHref(leagueId, p.id)} className="flex items-center gap-2.5 min-w-0 group">
                          <PlayerAvatar src={p.headshot} name={p.name} size={30} />
                          <span className="min-w-0">
                            <span className="block font-semibold truncate group-hover:underline underline-offset-2">
                              {p.name}
                              {p.injured && <HeartPulse size={12} className="inline ml-1.5 -mt-0.5 text-accent-500" aria-label="Sakat" />}
                            </span>
                            <span className="block text-[10px] text-gray-500 truncate">
                              {[p.age && `${p.age} yaş`, p.nationality].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="text-center">{s.appearances}</td>
                      {pos === 'G' ? (
                        <>
                          <td className="text-center font-bold">{s.saves}</td>
                          <td className="text-center">{s.goalsConceded}</td>
                          <td className="text-center hidden sm:table-cell">{faced ? `%${Math.round((s.saves / faced) * 100)}` : '—'}</td>
                        </>
                      ) : (
                        <>
                          <td className={`text-center ${s.goals ? 'font-black' : 'text-gray-400'}`}>{s.goals}</td>
                          <td className={`text-center ${s.assists ? 'font-bold' : 'text-gray-400'}`}>{s.assists}</td>
                          <td className="text-center hidden sm:table-cell text-gray-600 dark:text-gray-400">
                            {s.shots}/{s.shotsOnTarget}
                          </td>
                        </>
                      )}
                      <td className="text-right pr-2 hidden sm:table-cell">
                        {s.yellow > 0 && <span className="inline-block w-2 h-3 bg-yellow-400 mr-0.5 align-middle" />}
                        <span className="font-mono text-xs">{s.yellow}</span>
                        {s.red > 0 && (
                          <>
                            <span className="inline-block w-2 h-3 bg-red-600 ml-1.5 mr-0.5 align-middle" />
                            <span className="font-mono text-xs">{s.red}</span>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

function Leader({ icon: Icon, label, player, value, leagueId }) {
  if (!player) return null;
  return (
    <Link to={playerHref(leagueId, player.id)} className="flex items-center gap-3 py-3 border-b border-gray-200 dark:border-dark-border last:border-b-0 group">
      <PlayerAvatar src={player.headshot} name={player.name} size={40} />
      <div className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-gray-500">
          <Icon size={11} /> {label}
        </span>
        <span className="block font-semibold truncate group-hover:underline underline-offset-2 text-black dark:text-white">{player.name}</span>
      </div>
      <span className="font-serif font-black text-2xl tabular text-black dark:text-white">{value}</span>
    </Link>
  );
}

export default function Team() {
  const { leagueId, teamId } = useParams();
  const league = leagueById(leagueId);
  const standings = useAsync((signal) => fetchStandings(leagueId, { signal }), leagueId);
  const roster = useAsync((signal) => fetchRoster(leagueId, teamId, { signal }), `${leagueId}:${teamId}`);
  // Kalan maçlar ve son sonuçlar, ligin sezon verisinden (diğer sayfalarla paylaşılan tek önbellek)
  const season = useAsync((signal) => fetchTeamSeason(leagueId, teamId, { signal }), `${leagueId}:${teamId}:season`);
  const fixtures = { status: season.status, data: season.data?.upcoming, reload: season.reload };
  const recent = { status: season.status, data: season.data?.played.slice(0, 6) };

  const rows = useMemo(() => standings.data?.rows || [], [standings.data]);
  const row = rows.find((r) => String(r.teamId) === String(teamId));
  const total = totalLeagueGames(leagueId, rows.length);
  const model = useLeagueModel(leagueId, { rows });
  const projection = useMemo(
    () => (row && fixtures.data ? projectTeam(row, { rows, fixtures: fixtures.data, totalGames: total, ratings: model.ratings }) : null),
    [row, rows, fixtures.data, total, model.ratings]
  );

  const team = roster.data?.team;
  const name = team?.name || row?.name || 'Takım';
  useDocumentTitle(name);

  const athletes = useMemo(() => roster.data?.athletes || [], [roster.data]);
  const topScorer = useMemo(() => [...athletes].sort((a, b) => b.stats.goals - a.stats.goals)[0], [athletes]);
  const topAssist = useMemo(() => [...athletes].sort((a, b) => b.stats.assists - a.stats.assists)[0], [athletes]);
  const keeper = useMemo(() => athletes.filter((a) => a.position === 'G').sort((a, b) => b.stats.appearances - a.stats.appearances)[0], [athletes]);
  const injured = athletes.filter((a) => a.injured);
  const form = (recent.data || []).map((m) => resultFor(m, teamId)?.code).filter(Boolean).reverse().join('');

  return (
    <div>
      <Link to={`/spor${leagueId === 'tur.1' ? '' : `?lig=${leagueId}`}`} className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-black dark:text-white hover:opacity-70 mb-6">
        <ArrowLeft size={16} /> Spor Merkezi
      </Link>

      <PageHeader
        title={
          <span className="flex items-center gap-4">
            <TeamLogo src={team?.logo || row?.logo} name={name} size={56} />
            {name}
          </span>
        }
        subtitle={`${league.flag} ${league.name}${row?.zone ? ` · ${zoneLabel(row.zone)} hattında` : ''}`}
        right={form && <FormDots form={form} />}
      />

      {row ? (
        <dl className="grid grid-cols-3 md:grid-cols-6 gap-3 mb-10">
          <StatTile label="Sıra" value={`${row.rank}.`} />
          <StatTile label="Puan" value={row.points} sub={`${row.played} maç`} />
          <StatTile label="G-B-M" value={`${row.won}-${row.drawn}-${row.lost}`} />
          <StatTile label="Averaj" value={row.gd > 0 ? `+${row.gd}` : row.gd} sub={`${row.gf} atılan · ${row.ga} yenilen`} />
          <StatTile label="Puan/Maç" value={row.played ? (row.points / row.played).toFixed(2) : '—'} />
          <StatTile
            label="Sezon sonu tahmini"
            value={projection ? Math.round(projection.expPoints) : '…'}
            sub={projection ? `%80: ${projection.range[0]}–${projection.range[1]} puan` : 'hesaplanıyor'}
          />
        </dl>
      ) : (
        standings.status === 'loading' && <div className="skeleton h-24 mb-10" />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-10 min-w-0">
          <section aria-labelledby="fixtures-title">
            <h2 id="fixtures-title" className="font-serif font-extrabold text-[26px] tracking-[-0.02em] text-black dark:text-white border-b-2 border-black dark:border-gray-200 pb-2 mb-4 flex items-center gap-2">
              <CalendarDays size={18} /> Kalan Maçlar ve Tahminler
            </h2>
            {fixtures.status === 'loading' || (fixtures.status === 'ready' && !projection && standings.status === 'loading') ? (
              <SkeletonRows count={5} height="h-14" />
            ) : fixtures.status === 'error' ? (
              <LoadError onRetry={fixtures.reload} />
            ) : !projection?.matches.length ? (
              <p className="text-sm text-gray-500 font-editorial">Planlanmış lig maçı bulunmuyor.</p>
            ) : (
              <ul className="divide-y divide-gray-200 dark:divide-dark-border">
                {projection.matches.slice(0, 8).map(({ fixture, isHome, win, draw, loss }) => {
                  const opp = isHome ? fixture.away : fixture.home;
                  return (
                    <li key={fixture.id} className="relative py-3 grid grid-cols-[auto_1fr] sm:grid-cols-[7rem_1fr_12rem] gap-x-4 gap-y-2 items-center hover:bg-gray-50 dark:hover:bg-gray-900">
                      <Link to={matchHref(leagueId, fixture.id)} className="absolute inset-0" aria-label="Maç önizlemesi" />
                      <span className="text-[11px] font-mono text-gray-500 leading-tight">
                        {new Date(fixture.date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'short' })}
                        <span className="block">
                          {fixture.timeKnown ? new Date(fixture.date).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : 'saat belli değil'}
                        </span>
                      </span>
                      <span className="flex items-center gap-2 min-w-0 text-sm text-black dark:text-white">
                        <span className="text-[10px] font-bold uppercase w-6 text-gray-500">{isHome ? 'EV' : 'DEP'}</span>
                        <TeamLink leagueId={leagueId} team={opp} size={22} className="font-semibold" />
                      </span>
                      <div className="col-span-2 sm:col-span-1">
                        <OutcomeBar home={win} draw={draw} away={loss} compact />
                        <span className="flex justify-between text-[9px] uppercase tracking-widest text-gray-500 mt-0.5">
                          <span>Galibiyet</span>
                          <span>Mağlubiyet</span>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {projection && (
              <p className="mt-3 text-[10px] text-gray-500">
                Kalan {projection.matches.length + projection.missing} maçtan beklenen puan: {(projection.expPoints - row.points).toFixed(1)}.{' '}
                {model.ratings
                  ? `Olasılıklar, bu sezonki ${model.ratings.matches} maçın skorlarından öğrenilen takım güçleri (son maçlar daha ağırlıklı, saha avantajı veriden) ile Dixon-Coles modeliyle hesaplandı.`
                  : 'Her maç Poisson modeliyle (saha avantajı dahil) hesaplandı.'}
              </p>
            )}
          </section>

          <section aria-labelledby="recent-title">
            <h2 id="recent-title" className="font-serif font-extrabold text-[26px] tracking-[-0.02em] text-black dark:text-white border-b-2 border-black dark:border-gray-200 pb-2 mb-4">
              Son Maçlar
            </h2>
            {recent.status === 'loading' ? (
              <SkeletonRows count={4} height="h-10" />
            ) : !recent.data?.length ? (
              <p className="text-sm text-gray-500 font-editorial">Son maç verisi bulunamadı.</p>
            ) : (
              <ul className="divide-y divide-gray-200 dark:divide-dark-border">
                {recent.data.map((m) => {
                  const r = resultFor(m, teamId);
                  if (!r) return null;
                  return (
                    <li key={m.id} className="relative py-2.5 flex items-center gap-3 text-sm text-black dark:text-white hover:bg-gray-50 dark:hover:bg-gray-900">
                      <Link to={matchHref(leagueId, m.id)} className="absolute inset-0" aria-label="Maç istatistikleri" />
                      <span
                        className={`w-6 h-6 flex items-center justify-center text-[11px] font-black text-white ${
                          r.code === 'W' ? 'bg-green-600' : r.code === 'L' ? 'bg-accent-500' : 'bg-gray-400'
                        }`}
                      >
                        {r.code === 'W' ? 'G' : r.code === 'L' ? 'M' : 'B'}
                      </span>
                      <span className="text-[11px] font-mono text-gray-500 w-16">{new Date(m.date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</span>
                      <span className="text-[10px] font-bold uppercase w-7 text-gray-500">{r.isHome ? 'EV' : 'DEP'}</span>
                      <TeamLink leagueId={leagueId} team={r.opponent} size={20} className="flex-1 font-semibold" />
                      <span className="font-mono font-bold tabular">
                        {r.us}-{r.them}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="squad-title">
            <h2 id="squad-title" className="font-serif font-extrabold text-[26px] tracking-[-0.02em] text-black dark:text-white border-b-2 border-black dark:border-gray-200 pb-2 mb-4">
              Kadro ve Oyuncu İstatistikleri
            </h2>
            {roster.status === 'loading' ? (
              <SkeletonRows count={10} height="h-10" />
            ) : roster.status === 'error' ? (
              <LoadError onRetry={roster.reload} message="Kadro bilgisi şu an alınamadı." />
            ) : (
              <SquadTable leagueId={leagueId} athletes={athletes} />
            )}
          </section>
        </div>

        <aside className="space-y-8">
          {athletes.length > 0 && (
            <section className="panel p-5">
              <h2 className="panel-title mb-2 flex items-center gap-2">
                <Sparkles size={14} /> Takım Liderleri
              </h2>
              <Leader icon={Crown} label="Gol" player={topScorer} value={topScorer?.stats.goals} leagueId={leagueId} />
              <Leader icon={Target} label="Asist" player={topAssist} value={topAssist?.stats.assists} leagueId={leagueId} />
              <Leader icon={Hand} label="Kurtarış" player={keeper} value={keeper?.stats.saves} leagueId={leagueId} />
            </section>
          )}

          {injured.length > 0 && (
            <section className="panel p-5">
              <h2 className="panel-title mb-3 flex items-center gap-2 text-accent-600 dark:text-accent-400">
                <HeartPulse size={14} /> Sakat / Eksik
              </h2>
              <ul className="space-y-2 text-sm">
                {injured.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2">
                    <Link to={playerHref(leagueId, p.id)} className="hover:underline font-semibold text-black dark:text-white">
                      {p.name}
                    </Link>
                    <span className="text-xs text-gray-500">{p.injuryNote}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="panel p-5">
            <h2 className="panel-title mb-4">Puan Durumu</h2>
            <StandingsTable leagueId={leagueId} standings={standings.data} status={standings.status} highlight={[String(teamId)]} onRetry={standings.reload} />
          </section>
        </aside>
      </div>
    </div>
  );
}
