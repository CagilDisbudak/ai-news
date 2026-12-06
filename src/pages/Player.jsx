import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Crown, Sparkles } from 'lucide-react';
import { LoadError, PlayerAvatar, POSITION_TR, SkeletonRows, StatTile, TeamLink, pct } from '../components/sports/ui';
import { PageSpinner } from '../components/Skeletons';
import useAsync from '../hooks/useAsync';
import useDocumentTitle from '../hooks/useDocumentTitle';
import useLeagueModel from '../hooks/useLeagueModel';
import { projectKeeperWithModel, projectPlayerWithModel, teamRemainingGoals } from '../utils/playerModel';
import { fetchAthlete, fetchLeaders, fetchStandings, fetchTeamSeason, leagueById, totalLeagueGames } from '../services/sportsService';
import { projectKeeper, projectPlayer } from '../utils/seasonSimulator';

// [anahtar, etiket] — yalnızca veride bulunan istatistikler gösterilir
const GROUPS = {
  general: {
    title: 'Genel',
    items: [
      ['appearances', 'Maç'],
      ['starts', 'İlk 11'],
      ['subIns', 'Yedekten giriş'],
      ['minutes', 'Dakika'],
      ['yellowCards', 'Sarı kart'],
      ['redCards', 'Kırmızı kart'],
      ['foulsCommitted', 'Yaptığı faul'],
      ['foulsSuffered', 'Maruz kaldığı faul'],
    ],
  },
  attack: {
    title: 'Hücum',
    items: [
      ['totalGoals', 'Gol'],
      ['goalAssists', 'Asist'],
      ['totalShots', 'Şut'],
      ['shotsOnTarget', 'İsabetli şut'],
      ['headedGoals', 'Kafa golü'],
      ['penaltyKickGoals', 'Penaltı golü'],
      ['freeKickGoals', 'Frikik golü'],
      ['gameWinningGoals', 'Galibiyet golü'],
      ['accuratePasses', 'İsabetli pas'],
      ['accurateCrosses', 'İsabetli orta'],
      ['offsides', 'Ofsayt'],
    ],
  },
  defense: {
    title: 'Savunma',
    items: [
      ['totalTackles', 'Top kapma'],
      ['interceptions', 'Pas arası'],
      ['totalClearance', 'Uzaklaştırma'],
      ['blockedShots', 'Engellenen şut'],
      ['recoveries', 'Top kazanma'],
      ['duelsWon', 'Kazanılan ikili mücadele'],
    ],
  },
  keeper: {
    title: 'Kalecilik',
    items: [
      ['saves', 'Kurtarış'],
      ['goalsConceded', 'Yenilen gol'],
      ['cleanSheet', 'Gol yemediği maç'],
      ['penaltyKicksSaved', 'Kurtarılan penaltı'],
      ['penaltyKicksFaced', 'Karşılaştığı penaltı'],
      ['crossesCaught', 'Yakalanan orta'],
      ['punches', 'Yumrukla uzaklaştırma'],
    ],
  },
};

function StatGroup({ group, stats }) {
  const items = group.items.filter(([key]) => stats[key] != null && (stats[key] !== 0 || ['appearances', 'totalGoals', 'goalAssists', 'saves', 'cleanSheet'].includes(key)));
  if (!items.length) return null;
  return (
    <section className="panel p-5">
      <h2 className="panel-title mb-3">{group.title}</h2>
      <dl className="divide-y divide-gray-100 dark:divide-gray-800">
        {items.map(([key, label]) => (
          <div key={key} className="flex justify-between py-1.5 text-sm">
            <dt className="text-gray-600 dark:text-gray-400">{label}</dt>
            <dd className="font-mono font-bold tabular text-black dark:text-white">{Number(stats[key]).toLocaleString('tr-TR')}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function Player() {
  const { leagueId, athleteId } = useParams();
  const league = leagueById(leagueId);
  const athlete = useAsync((signal) => fetchAthlete(leagueId, athleteId, { signal }), `${leagueId}:${athleteId}`);
  const standings = useAsync((signal) => fetchStandings(leagueId, { signal }), leagueId);
  const leaders = useAsync((signal) => fetchLeaders(leagueId, { signal }), leagueId);
  const a = athlete.data;
  const isKeeper = a?.position === 'G';
  const fixtures = useAsync((signal) => fetchTeamSeason(leagueId, a.teamId, { signal }).then((d) => d.upcoming), `${leagueId}:${a?.teamId}:upcoming`, { enabled: Boolean(a?.teamId) });

  useDocumentTitle(a?.name || 'Oyuncu');

  const rows = useMemo(() => standings.data?.rows || [], [standings.data]);
  const row = rows.find((r) => String(r.teamId) === String(a?.teamId));
  const total = totalLeagueGames(leagueId, rows.length);
  const remaining = row ? Math.max(0, total - row.played) : 0;
  const s = useMemo(() => a?.stats || {}, [a]);
  const model = useLeagueModel(leagueId, { rows });

  const ranks = useMemo(() => {
    if (!leaders.data || !a) return {};
    const rankIn = (list, key) => {
      const sorted = [...list].sort((x, y) => y[key] - x[key]);
      const idx = sorted.findIndex((p) => String(p.id) === String(a.id));
      if (idx < 0) return null;
      return sorted.findIndex((p) => p[key] === sorted[idx][key]) + 1; // eşitlikte aynı sıra
    };
    return { goals: rankIn(leaders.data.goals, 'goals'), assists: rankIn(leaders.data.assists, 'assists') };
  }, [leaders.data, a]);

  const projection = useMemo(() => {
    if (!a || !row) return null;
    const ratings = model.ratings;
    if (ratings) {
      if (isKeeper) {
        return projectKeeperWithModel(
          { appearances: s.appearances, saves: s.saves, goalsConceded: s.goalsConceded, cleanSheets: s.cleanSheet },
          { ratings, teamId: row.teamId, teamRow: row, fixtures: fixtures.data || [], remaining }
        );
      }
      return projectPlayerWithModel(
        { goals: s.totalGoals || 0, assists: s.goalAssists || 0, appearances: s.appearances || 0 },
        { played: row.played, remaining, goals: row.gf, remainingGoals: teamRemainingGoals(ratings, row.teamId, { fixtures: fixtures.data || [], remaining }) }
      );
    }
    if (isKeeper) {
      return projectKeeper(
        { appearances: s.appearances, saves: s.saves, goalsConceded: s.goalsConceded, cleanSheets: s.cleanSheet },
        { teamRow: row, rows, fixtures: fixtures.data || [], teamRemaining: remaining }
      );
    }
    return projectPlayer({ goals: s.totalGoals || 0, assists: s.goalAssists || 0, appearances: s.appearances || 0 }, { teamPlayed: row.played, teamRemaining: remaining });
  }, [a, row, rows, s, isKeeper, fixtures.data, remaining, model.ratings]);

  if (athlete.status === 'loading') return <PageSpinner label="Oyuncu bilgileri yükleniyor..." />;
  if (athlete.status === 'error' || !a) return <LoadError onRetry={athlete.reload} message="Oyuncu bilgisi şu an alınamadı." />;

  const minutes = s.minutes || 0;
  const per90 = (v) => (minutes > 0 ? ((v || 0) / minutes) * 90 : null);
  const passTotal = (s.accuratePasses || 0) + (s.inaccuratePasses || 0);
  const faced = (s.saves || 0) + (s.goalsConceded || 0);
  const teamForLink = row ? { id: row.teamId, name: row.name, logo: row.logo } : a.teamId ? { id: a.teamId, name: 'Takım' } : null;

  return (
    <div>
      <Link
        to={teamForLink ? `/spor/takim/${leagueId}/${teamForLink.id}` : '/spor'}
        className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-black dark:text-white hover:opacity-70 mb-6"
      >
        <ArrowLeft size={16} /> {row?.name || 'Spor Merkezi'}
      </Link>

      <header className="mb-10 border-b-4 border-black dark:border-white pb-6 flex flex-col sm:flex-row gap-6 sm:items-end">
        <PlayerAvatar src={a.headshot} name={a.name} size={120} />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-gray-500 mb-1">
            {POSITION_TR[a.position] || a.positionName}
            {a.jersey && ` · #${a.jersey}`} · {league.flag} {league.name}
          </p>
          <h1 className="text-4xl md:text-5xl font-serif font-black text-black dark:text-white leading-tight">{a.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
            {teamForLink && <TeamLink leagueId={leagueId} team={teamForLink} size={20} className="font-semibold text-black dark:text-white" />}
            {a.age && <span>{a.age} yaş</span>}
            {a.nationality && <span>{a.nationality}</span>}
            {a.height && <span>{a.height}</span>}
            {a.weight && <span>{a.weight}</span>}
            {a.birthPlace && <span>Doğum yeri: {a.birthPlace}</span>}
          </div>
        </div>
        {(ranks.goals || ranks.assists) && (
          <div className="flex gap-2">
            {ranks.goals && ranks.goals <= 50 && (
              <span className="chip !cursor-default">
                <Crown size={12} /> Gol krallığında {ranks.goals}.
              </span>
            )}
            {ranks.assists && ranks.assists <= 50 && <span className="chip !cursor-default">Asistte {ranks.assists}.</span>}
          </div>
        )}
      </header>

      <dl className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-10">
        <StatTile label="Maç" value={s.appearances ?? 0} sub={s.starts != null ? `${s.starts} ilk 11 · ${minutes.toLocaleString('tr-TR')} dk` : null} />
        {isKeeper ? (
          <>
            <StatTile label="Kurtarış" value={s.saves ?? 0} sub={faced ? `Kurtarış oranı ${pct(s.saves / faced)}` : null} />
            <StatTile label="Gol yemediği maç" value={s.cleanSheet ?? 0} />
            <StatTile label="Yenilen gol" value={s.goalsConceded ?? 0} sub={s.appearances ? `maç başı ${(s.goalsConceded / s.appearances).toFixed(2)}` : null} />
          </>
        ) : (
          <>
            <StatTile label="Gol" value={s.totalGoals ?? 0} sub={per90(s.totalGoals) != null ? `90 dk'da ${per90(s.totalGoals).toFixed(2)}` : null} />
            <StatTile label="Asist" value={s.goalAssists ?? 0} sub={per90(s.goalAssists) != null ? `90 dk'da ${per90(s.goalAssists).toFixed(2)}` : null} />
            <StatTile
              label="Gol + Asist"
              value={(s.totalGoals || 0) + (s.goalAssists || 0)}
              sub={s.totalGoals ? `${Math.round(minutes / s.totalGoals)} dakikada bir gol` : passTotal ? `Pas isabeti ${pct(s.accuratePasses / passTotal)}` : null}
            />
          </>
        )}
      </dl>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 grid sm:grid-cols-2 gap-6 content-start">
          {isKeeper && <StatGroup group={GROUPS.keeper} stats={s} />}
          <StatGroup group={GROUPS.general} stats={s} />
          {!isKeeper && <StatGroup group={GROUPS.attack} stats={s} />}
          <StatGroup group={GROUPS.defense} stats={s} />
          {Object.keys(s).length === 0 && <p className="text-sm text-gray-500 font-editorial">Bu sezon için istatistik bulunamadı.</p>}
        </div>

        <aside>
          <section className="panel p-6 border-2 !border-black dark:!border-white">
            <h2 className="panel-title mb-4 flex items-center gap-2">
              <Sparkles size={14} /> Sezon Sonu Tahmini
            </h2>
            {!projection ? (
              standings.status === 'loading' ? (
                <SkeletonRows count={3} />
              ) : (
                <p className="text-sm text-gray-500">Tahmin için takım verisi bulunamadı.</p>
              )
            ) : isKeeper ? (
              <dl className="space-y-4">
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Gol yemediği maç</dt>
                  <dd className="font-serif font-black text-4xl text-black dark:text-white tabular">{projection.projCleanSheets.toFixed(1)}</dd>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Kurtarış</dt>
                    <dd className="font-mono font-bold text-xl text-black dark:text-white">{Math.round(projection.projSaves)}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Yenilecek gol</dt>
                    <dd className="font-mono font-bold text-xl text-black dark:text-white">{Math.round(projection.projConceded)}</dd>
                  </div>
                </div>
                {projection.concededPerGame != null && (
                  <p className="text-xs text-gray-600 dark:text-gray-400">Kalan maçlarda beklenen: maç başı {projection.concededPerGame.toFixed(2)} gol.</p>
                )}
              </dl>
            ) : (
              <dl className="space-y-4">
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Gol</dt>
                  <dd className="font-serif font-black text-4xl text-black dark:text-white tabular">{projection.projGoals.toFixed(1)}</dd>
                  <dd className="text-xs font-mono text-gray-500">
                    %80 olasılıkla {projection.goalsRange[0]}–{projection.goalsRange[1]}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Asist</dt>
                  <dd className="font-serif font-black text-3xl text-black dark:text-white tabular">{projection.projAssists.toFixed(1)}</dd>
                  <dd className="text-xs font-mono text-gray-500">
                    %80 olasılıkla {projection.assistsRange[0]}–{projection.assistsRange[1]}
                  </dd>
                </div>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  Takımın kalan {remaining} maçının yaklaşık {projection.remainingApps.toFixed(0)} tanesinde oynaması bekleniyor (forma şansı{' '}
                  {pct(projection.availability)}).
                </p>
              </dl>
            )}
            <p className="mt-5 pt-4 border-t border-gray-200 dark:border-dark-border text-[10px] text-gray-500 leading-relaxed">
              {isKeeper
                ? 'Gol yememe olasılığı, kalan her maçta rakibin modelden beklenen golünden (Poisson) hesaplanır.'
                : 'Oyuncunun takım gollerindeki payı (küçültülerek) × takımın kalan maçlarda rakiplerine göre beklenen golleri × forma şansı; aralık paydaki belirsizlik de örneklenerek hesaplanır.'}{' '}
              Bilgilendirme amaçlıdır. Veri: ESPN.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
