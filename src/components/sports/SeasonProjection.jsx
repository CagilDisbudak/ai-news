import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Shield, TrendingDown, Trophy } from 'lucide-react';
import useAsync from '../../hooks/useAsync';
import { fetchLeaders, fetchRemainingFixtures, headshotUrl, leagueById, totalLeagueGames, zoneLabel } from '../../services/sportsService';
import { simulateSeason, simulateSeasonWithModel } from '../../utils/seasonSimulator';
import { kingOdds, teamRemainingGoals } from '../../utils/playerModel';
import { goldenBootOdds } from '../../utils/seasonSimulator';
import { LoadError, MiniBar, PlayerAvatar, SkeletonRows, TeamLink, TeamLogo, pct, playerHref, teamHref } from './ui';

const SIMS = 4000;

function Highlight({ icon: Icon, label, title, value, href, logo }) {
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-gray-500">
        <Icon size={12} /> {label}
      </span>
      <span className="flex items-center gap-2 mt-2 min-w-0">
        {logo}
        <span className="font-serif font-bold text-base leading-tight line-clamp-2 text-black dark:text-white">{title}</span>
      </span>
      <span className="block font-mono text-2xl font-black mt-1 text-black dark:text-white">{value}</span>
    </>
  );
  return href ? (
    <Link to={href} className="panel p-4 block hover:border-black dark:hover:border-white transition-colors">
      {body}
    </Link>
  ) : (
    <div className="panel p-4">{body}</div>
  );
}

export default function SeasonProjection({ leagueId, rows, standingsStatus, onRetry, model }) {
  const league = leagueById(leagueId);
  const fixtures = useAsync((signal) => fetchRemainingFixtures(leagueId, { signal }), leagueId);
  const leaders = useAsync((signal) => fetchLeaders(leagueId, { signal }), leagueId);
  const total = totalLeagueGames(leagueId, rows.length);
  const [sim, setSim] = useState(null);

  const ratings = model?.ratings || null;
  const modelSettled = !model || model.status !== 'loading';

  // Simülasyon ~150 ms sürer: iskelet görünsün diye bir sonraki karede çalıştır
  useEffect(() => {
    if (!fixtures.data || !rows.length || !modelSettled) return undefined;
    setSim(null);
    const t = setTimeout(() => {
      setSim(
        ratings
          ? simulateSeasonWithModel({ rows, fixtures: fixtures.data, ratings, totalGames: total, sims: SIMS })
          : simulateSeason({ rows, fixtures: fixtures.data, totalGames: total, sims: SIMS })
      );
    }, 30);
    return () => clearTimeout(t);
  }, [fixtures.data, rows, total, ratings, modelSettled]);

  const boot = useMemo(() => {
    const list = leaders.data?.goals;
    if (!list?.length || !rows.length) return null;
    const info = (id) => {
      const r = rows.find((x) => String(x.teamId) === String(id));
      if (!r) return null;
      const remaining = Math.max(0, total - r.played);
      return { played: r.played, remaining, goals: r.gf, remainingGoals: teamRemainingGoals(ratings, id, { fixtures: fixtures.data || [], remaining }) };
    };
    const odds = ratings ? kingOdds(list, info) : goldenBootOdds(list, info);
    const best = [...list].sort((a, b) => (odds[b.id] || 0) - (odds[a.id] || 0))[0];
    return best ? { player: best, p: odds[best.id] || 0 } : null;
  }, [leaders.data, rows, total, ratings, fixtures.data]);

  if (standingsStatus === 'error') return <LoadError onRetry={onRetry} message="Tahmin için puan durumu alınamadı." />;
  if (fixtures.status === 'error') return <LoadError onRetry={fixtures.reload} message="Kalan fikstür şu an alınamadı." />;
  if (!sim) {
    return (
      <div>
        <p className="text-sm font-mono text-gray-500 mb-4 animate-pulse">{SIMS.toLocaleString('tr-TR')} sezon simüle ediliyor…</p>
        <SkeletonRows count={12} height="h-9" />
      </div>
    );
  }

  const favourite = sim.teams[0];
  const relegationFav = league.domestic ? [...sim.teams].sort((a, b) => b.relegation - a.relegation)[0] : null;
  const europeRace = league.domestic
    ? [...sim.teams].filter((t) => t.europe > 0.15 && t.europe < 0.85).sort((a, b) => b.europe - a.europe)[0]
    : null;
  const zoneColumns = league.domestic ? null : sim.zoneOrder.slice(0, 3);
  // Puan çubukları tüm takımların aralığına göre ölçeklenir (0'dan değil): farklar okunabilsin
  const minPts = Math.min(...sim.teams.map((t) => t.pointsLow));
  const maxPts = Math.max(...sim.teams.map((t) => t.pointsHigh), minPts + 1);
  const scale = (v) => ((v - minPts) / (maxPts - minPts)) * 100;

  return (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
        <Highlight
          icon={Trophy}
          label="Şampiyonluk favorisi"
          title={favourite.name}
          value={pct(favourite.title)}
          href={teamHref(leagueId, favourite.teamId)}
          logo={<TeamLogo src={favourite.logo} name={favourite.name} size={24} />}
        />
        {europeRace ? (
          <Highlight
            icon={Shield}
            label="Avrupa yarışında"
            title={europeRace.name}
            value={pct(europeRace.europe)}
            href={teamHref(leagueId, europeRace.teamId)}
            logo={<TeamLogo src={europeRace.logo} name={europeRace.name} size={24} />}
          />
        ) : (
          <Highlight icon={Shield} label="Beklenen puan (lider)" title={favourite.name} value={favourite.expPoints.toFixed(1)} />
        )}
        {relegationFav ? (
          <Highlight
            icon={TrendingDown}
            label="Küme düşme riski en yüksek"
            title={relegationFav.name}
            value={pct(relegationFav.relegation)}
            href={teamHref(leagueId, relegationFav.teamId)}
            logo={<TeamLogo src={relegationFav.logo} name={relegationFav.name} size={24} />}
          />
        ) : (
          <Highlight icon={TrendingDown} label="Kalan maç" title={league.name} value={sim.fixtures} />
        )}
        {boot ? (
          <Highlight
            icon={Crown}
            label="Gol kralı favorisi"
            title={boot.player.name}
            value={pct(boot.p)}
            href={playerHref(leagueId, boot.player.id)}
            logo={<PlayerAvatar src={headshotUrl(boot.player.id)} name={boot.player.name} size={24} />}
          />
        ) : (
          <Highlight icon={Crown} label="Gol kralı favorisi" title="—" value="—" />
        )}
      </div>

      <div className="overflow-x-auto -mx-2">
        <table className="w-full text-sm text-black dark:text-white tabular">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest text-gray-500 border-b border-gray-200 dark:border-dark-border">
              <th className="text-left py-2 pl-2 w-8" title="Tahmini sıra">#</th>
              <th className="text-left py-2">Takım</th>
              <th className="py-2 w-12 whitespace-nowrap" title="Bugünkü puan">Şu an</th>
              <th className="py-2 w-40 hidden md:table-cell text-left" title="Tahmini sezon sonu puanı ve %80 aralık">Tahmini puan</th>
              <th className="py-2 w-12 md:hidden" title="Tahmini puan">Tah.</th>
              <th className="py-2 w-20 text-right" title="Şampiyonluk olasılığı">Şamp.</th>
              {league.domestic ? (
                <>
                  <th className="py-2 w-20 text-right hidden sm:table-cell" title="Avrupa kupalarına katılma olasılığı">Avrupa</th>
                  <th className="py-2 pr-2 w-20 text-right" title="Küme düşme olasılığı">Düşme</th>
                </>
              ) : (
                zoneColumns.map((z) => (
                  <th key={z} className="py-2 pr-2 w-24 text-right hidden sm:table-cell">
                    {zoneLabel(z)}
                  </th>
                ))
              )}
            </tr>
          </thead>
          <tbody>
            {sim.teams.map((t, i) => (
              <tr key={t.teamId} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-900">
                <td className="py-2 pl-2 font-bold">{i + 1}</td>
                <td className="py-2">
                  <TeamLink leagueId={leagueId} team={{ id: t.teamId, name: t.name, logo: t.logo }} size={20} className="font-semibold" />
                  <span className="block text-[10px] text-gray-500">Şu an {t.rank}. · ort. sıra {t.expRank.toFixed(1)}</span>
                </td>
                <td className="text-center text-gray-600 dark:text-gray-400">{t.points}</td>
                <td className="hidden md:table-cell pr-3">
                  <div className="flex items-center gap-2">
                    <span className="font-black w-9 text-right">{Math.round(t.expPoints)}</span>
                    <span className="relative flex-1 h-2 bg-gray-100 dark:bg-gray-800" title={`%80 olasılıkla ${t.pointsLow}–${t.pointsHigh} puan`}>
                      <span
                        className="absolute h-full bg-gray-400 dark:bg-gray-600"
                        style={{ left: `${scale(t.pointsLow)}%`, width: `${Math.max(2, scale(t.pointsHigh) - scale(t.pointsLow))}%` }}
                      />
                      <span className="absolute h-full w-0.5 bg-black dark:bg-white" style={{ left: `${scale(t.expPoints)}%` }} />
                    </span>
                    <span className="text-[10px] text-gray-500 w-12">
                      {t.pointsLow}–{t.pointsHigh}
                    </span>
                  </div>
                </td>
                <td className="text-center font-black md:hidden">{Math.round(t.expPoints)}</td>
                <td className="pl-2">
                  <MiniBar value={t.title} />
                </td>
                {league.domestic ? (
                  <>
                    <td className="pl-2 hidden sm:table-cell">
                      <MiniBar value={t.europe} tone="green" />
                    </td>
                    <td className="pl-2 pr-2">
                      <MiniBar value={t.relegation} tone="red" />
                    </td>
                  </>
                ) : (
                  zoneColumns.map((z) => (
                    <td key={z} className="pl-2 pr-2 hidden sm:table-cell">
                      <MiniBar value={t.zoneProbs[z] || 0} />
                    </td>
                  ))
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-[10px] text-gray-500 leading-relaxed">
        Yöntem: Kalan {sim.fixtures} maç {sim.sims.toLocaleString('tr-TR')} kez oynatıldı.{' '}
        {ratings
          ? `Takım güçleri bu sezonki ${ratings.matches} maçın skorlarından (son maçlar daha ağırlıklı) ve geçen sezonların önselinden öğrenildi; her simülasyonda güçler belirsizlikleriyle yeniden örneklenir, bu yüzden sezon başında olasılıklar aşırı kesin çıkmaz.`
          : 'Takım güçleri puan durumundaki atılan/yenilen gollerden hesaplandı.'}
        {sim.virtualGames ? ` Fikstürü henüz açıklanmamış ${sim.virtualGames} maç ortalama rakibe karşı simüle edildi.` : ''} Eşitlikte averaj kullanılır. Olasılıklar
        bilgilendirme amaçlıdır; bahis tavsiyesi değildir.
        {model?.backtest &&
          ` Geçmiş sezonda yapılan geriye dönük testte bu model sezon sonu puanlarını ortalama ±4,6 puan hatayla tahmin etti; bu sezonun son ${model.backtest.matches} maçında maç sonucu isabeti %${Math.round(model.backtest.hitRate * 100)}.`}
      </p>
    </div>
  );
}
