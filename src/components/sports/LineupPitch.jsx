import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { usePreferences } from '../../context/PreferencesContext';
import useMediaQuery from '../../hooks/useMediaQuery';
import { contrast, kitColors, textOn } from '../../utils/colors';
import { formationLayout, shortName } from '../../utils/formation';
import { PITCH_COLORS, PITCH_LENGTH, PITCH_WIDTH } from '../../utils/heatmap';
import { PitchLines } from './Pitch';
import { TeamLogo, playerHref } from './ui';

// Dikey (mobil) sahada boy biraz uzatılır: hatlar arasında oyuncu adlarına yer kalsın
const MOBILE_LENGTH = 122;

/** Değişiklik olaylarından oyuncu adına göre giriş/çıkış dakikası */
function useSubMinutes(events) {
  return useMemo(() => {
    const out = new Map();
    const inn = new Map();
    for (const e of events) {
      if (e.kind !== 'sub') continue;
      if (e.playerOut) out.set(e.playerOut, { minute: e.minute, other: e.player });
      if (e.player) inn.set(e.player, { minute: e.minute, other: e.playerOut });
    }
    return { out, inn };
  }, [events]);
}

function Marker({ entry, leagueId, kit, ringColor, subOut, left, top }) {
  const p = entry.player;
  const goals = p.goals || 0;
  const title = [
    `${p.jersey ? `${p.jersey} · ` : ''}${p.name}${p.position ? ` (${p.position})` : ''}`,
    goals ? `${goals} gol` : '',
    p.ownGoals ? 'Kendi kalesine gol' : '',
    p.assists ? `${p.assists} asist` : '',
    p.red ? 'Kırmızı kart' : p.yellow ? 'Sarı kart' : '',
    subOut ? `${subOut.minute} oyundan çıktı${subOut.other ? ` (yerine ${subOut.other})` : ''}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const body = (
    <>
      <span className="relative">
        <span
          className="flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-[11px] sm:text-xs font-bold font-mono shadow-sm transition-transform group-hover:scale-110"
          style={{ background: kit, color: textOn(kit), boxShadow: `0 0 0 2px ${ringColor}` }}
        >
          {p.jersey || '•'}
        </span>
        {(p.red > 0 || p.yellow > 0) && (
          <span
            className={`absolute -top-1 -left-1.5 w-2 h-2.5 rounded-[1px] ring-1 ring-white dark:ring-black ${p.red ? 'bg-red-600' : 'bg-yellow-400'}`}
            aria-hidden="true"
          />
        )}
        {(goals > 0 || p.ownGoals > 0 || p.assists > 0) && (
          <span className="absolute -top-2 -right-3 flex items-center gap-px text-[9px] leading-none font-bold" aria-hidden="true">
            {goals > 0 && (
              <span className="flex items-center rounded-full bg-white dark:bg-black px-0.5 py-px shadow-sm">
                ⚽{goals > 1 && <span className="text-black dark:text-white">{goals}</span>}
              </span>
            )}
            {p.ownGoals > 0 && <span className="rounded-full bg-accent-500 text-white px-1 py-0.5">KK</span>}
            {p.assists > 0 && <span className="rounded-full bg-black text-white dark:bg-white dark:text-black px-1 py-0.5">A{p.assists > 1 ? p.assists : ''}</span>}
          </span>
        )}
        {subOut && (
          <span
            className="absolute -bottom-1.5 -right-4 rounded-full bg-white dark:bg-black px-1 text-[9px] leading-tight font-bold font-mono text-accent-500 shadow-sm whitespace-nowrap"
            aria-hidden="true"
          >
            ↓{subOut.minute.replace(/'$/, '')}
          </span>
        )}
      </span>
      <span className="mt-1 max-w-full truncate rounded-sm px-1 text-[10px] sm:text-[11px] font-semibold leading-tight bg-white/90 text-black dark:bg-black/70 dark:text-white">
        {shortName(p.name)}
      </span>
    </>
  );
  const cls = 'group absolute z-10 flex w-[4.25rem] sm:w-[5.5rem] -translate-x-1/2 -translate-y-1/2 flex-col items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500';
  const style = { left: `${left}%`, top: `${top}%` };
  return p.id ? (
    <Link to={playerHref(leagueId, p.id)} className={cls} style={style} title={title} aria-label={title}>
      {body}
    </Link>
  ) : (
    <span className={cls} style={style} title={title}>
      {body}
    </span>
  );
}

function TeamTag({ team, lineup, align = 'left' }) {
  return (
    <div className={`flex items-center gap-2 min-w-0 ${align === 'right' ? 'flex-row-reverse text-right' : ''}`}>
      <TeamLogo src={team.logo} name={team.name} size={22} />
      <span className="min-w-0 truncate font-semibold text-sm text-black dark:text-white">{team.name}</span>
      {lineup?.formation && <span className="shrink-0 font-mono text-xs text-gray-500">{lineup.formation}</span>}
    </div>
  );
}

function Bench({ team, lineup, subs, leagueId, kit }) {
  const used = lineup.bench.filter((p) => p.subbedIn || subs.inn.has(p.name));
  const unused = lineup.bench.filter((p) => !used.includes(p));
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1.5">
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: kit }} aria-hidden="true" /> {team.name} · Yedekler
      </p>
      <ul className="text-sm space-y-0.5">
        {used.map((p) => {
          const sub = subs.inn.get(p.name);
          return (
            <li key={p.id || p.name} className="flex items-center gap-2 min-w-0">
              <span className="w-6 text-right font-mono text-xs text-gray-500 shrink-0">{p.jersey}</span>
              <span className="text-green-600 dark:text-green-400 font-mono text-xs shrink-0">↑{sub?.minute || ''}</span>
              {p.id ? (
                <Link to={playerHref(leagueId, p.id)} className="truncate text-black dark:text-white hover:underline underline-offset-2">
                  {p.name}
                </Link>
              ) : (
                <span className="truncate">{p.name}</span>
              )}
              {p.goals > 0 && <span className="text-xs shrink-0">{'⚽'.repeat(Math.min(3, p.goals))}</span>}
              {(p.red > 0 || p.yellow > 0) && <span className={`w-2 h-2.5 rounded-[1px] shrink-0 ${p.red ? 'bg-red-600' : 'bg-yellow-400'}`} aria-label={p.red ? 'Kırmızı kart' : 'Sarı kart'} />}
              {sub?.other && <span className="hidden sm:inline truncate text-[11px] text-gray-500">↓ {sub.other}</span>}
            </li>
          );
        })}
        {unused.length > 0 && (
          <li className="pt-1 text-xs text-gray-500 leading-relaxed">
            {unused.map((p, i) => (
              <span key={p.id || p.name}>
                {i > 0 && ', '}
                {p.jersey && <span className="font-mono">{p.jersey} </span>}
                {p.name}
              </span>
            ))}
          </li>
        )}
      </ul>
    </div>
  );
}

/**
 * İlk 11'ler sahada: masaüstünde yatay saha (ev sahibi solda), mobilde dikey
 * saha (ev sahibi üstte). Forma renkleri ESPN'in maçta giyilen forma bilgisinden.
 */
export default function LineupPitch({ match }) {
  const wide = useMediaQuery('(min-width: 640px)');
  const { theme } = usePreferences();
  const dark = theme === 'dark';
  const colors = PITCH_COLORS[dark ? 'dark' : 'light'];
  const subs = useSubMinutes(match.events);

  const sides = useMemo(() => {
    const homeL = match.lineups.find((l) => l.teamId === match.home.id);
    const awayL = match.lineups.find((l) => l.teamId === match.away.id);
    const kits = kitColors({ kit: homeL?.kit, kitAlt: homeL?.kitAlt, color: match.home.color, altColor: match.home.altColor }, { kit: awayL?.kit, kitAlt: awayL?.kitAlt, color: match.away.color, altColor: match.away.altColor });
    return [
      { key: 'home', team: match.home, lineup: homeL, kit: kits.home, layout: formationLayout(homeL?.starters, homeL?.formation) },
      { key: 'away', team: match.away, lineup: awayL, kit: kits.away, layout: formationLayout(awayL?.starters, awayL?.formation) },
    ];
  }, [match]);

  // Forma rengi zemine çok yakınsa (ör. koyu temada siyah forma) halka belirgin olsun
  const ring = (kit) => (contrast(kit, colors.pitch) < 1.6 ? colors.ink : colors.surface);

  // Yatay koordinat (%): ev sahibi soldan sağa, sol kanadı üstte; deplasman ayna
  const place = (side, e) => {
    const x = side === 'home' ? 2 + e.depth * 46 : 98 - e.depth * 46;
    const y = side === 'home' ? e.lateral * 100 : 100 - e.lateral * 100;
    return wide ? [x, y] : [100 - y, x];
  };

  const [home, away] = sides;
  return (
    <div>
      <div className={`flex items-center justify-between gap-3 mb-2 ${wide ? '' : 'hidden'}`}>
        <TeamTag team={home.team} lineup={home.lineup} />
        <TeamTag team={away.team} lineup={away.lineup} align="right" />
      </div>
      {!wide && (
        <div className="mb-2">
          <TeamTag team={home.team} lineup={home.lineup} />
        </div>
      )}
      <div className="relative w-full" style={{ aspectRatio: wide ? `${PITCH_LENGTH} / ${PITCH_WIDTH}` : `${PITCH_WIDTH} / ${MOBILE_LENGTH}` }}>
        <svg
          viewBox={wide ? `0 0 ${PITCH_LENGTH} ${PITCH_WIDTH}` : `0 0 ${PITCH_WIDTH} ${PITCH_LENGTH}`}
          className="absolute inset-0 w-full h-full overflow-visible"
          aria-hidden="true"
          preserveAspectRatio="none"
        >
          <g transform={wide ? undefined : `matrix(0 1 -1 0 ${PITCH_WIDTH} 0)`}>
            <rect x={0} y={0} width={PITCH_LENGTH} height={PITCH_WIDTH} fill={colors.pitch} />
            {/* Çim şeritleri */}
            {Array.from({ length: 10 }, (_, i) =>
              i % 2 ? <rect key={i} x={(i * PITCH_LENGTH) / 10} y={0} width={PITCH_LENGTH / 10} height={PITCH_WIDTH} fill={colors.ink} opacity={0.025} /> : null,
            )}
            <PitchLines stroke={colors.line} width={0.3} />
          </g>
        </svg>
        <ul aria-label="İlk 11'ler" className="absolute inset-0">
          {sides.flatMap((s) =>
            s.layout.map((e) => {
              const [left, top] = place(s.key, e);
              return (
                <li key={`${s.key}-${e.player.id || e.player.name}`}>
                  <Marker entry={e} leagueId={match.leagueId} kit={s.kit} ringColor={ring(s.kit)} subOut={subs.out.get(e.player.name)} left={left} top={top} />
                </li>
              );
            }),
          )}
        </ul>
      </div>
      {!wide && (
        <div className="mt-2">
          <TeamTag team={away.team} lineup={away.lineup} />
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-5 mt-5">
        {sides.map((s) => s.lineup && s.lineup.bench.length > 0 && <Bench key={s.key} team={s.team} lineup={s.lineup} subs={subs} leagueId={match.leagueId} kit={s.kit} />)}
      </div>
      <p className="mt-3 text-[10px] text-gray-500">
        ⚽ gol · A asist · KK kendi kalesine · <span className="inline-block w-1.5 h-2 bg-yellow-400 align-middle" /> /{' '}
        <span className="inline-block w-1.5 h-2 bg-red-600 align-middle" /> kart · <span className="text-accent-500 font-mono">↓</span> oyundan çıktı. Oyuncuya dokunarak profiline gidebilirsiniz.
      </p>
    </div>
  );
}
