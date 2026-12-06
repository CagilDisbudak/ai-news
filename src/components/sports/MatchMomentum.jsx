import { useMemo, useState } from 'react';
import { usePreferences } from '../../context/PreferencesContext';
import useElementWidth from '../../hooks/useElementWidth';
import { dominantSpell, eventSeconds, firstHalfEnd, minuteLabel, momentumSeries, xgRace } from '../../utils/momentum';
import { PITCH_COLORS } from '../../utils/heatmap';

const fmtXg = (v) => (v || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Tooltip({ tip }) {
  if (!tip) return null;
  return (
    <div
      className="absolute z-10 pointer-events-none px-2.5 py-1.5 text-[11px] leading-snug bg-black text-white dark:bg-white dark:text-black shadow-lg whitespace-nowrap"
      style={{ left: tip.x, top: tip.y, transform: `translate(${tip.flip ? 'calc(-100% - 10px)' : '10px'}, -50%)` }}
      role="status"
    >
      {tip.lines.map((l, i) => (
        <div key={i} className={i === 0 ? 'font-bold' : ''}>
          {l}
        </div>
      ))}
    </div>
  );
}

function Axis({ ticks, x, y, color }) {
  return ticks.map(([t, label]) => (
    <text key={label} x={x(t)} y={y} textAnchor="middle" fontSize="10" fill={color} fontFamily="ui-monospace, monospace">
      {label}
    </text>
  ));
}

function MomentumChart({ match, series, tMax, endT, half1End, colors, markers }) {
  const [ref, width] = useElementWidth();
  const [tip, setTip] = useState(null);
  const W = Math.max(280, width);
  const H = W < 480 ? 132 : 150;
  const padL = 8;
  const padR = 8;
  const top = 16;
  const bottom = 30;
  const innerW = W - padL - padR;
  const mid = top + (H - top - bottom) / 2;
  const half = (H - top - bottom) / 2 - 2;
  const x = (t) => padL + (t / tMax) * innerW;
  const ticks = [
    [0, "0'"],
    [half1End, 'İY'],
    [half1End + 45 * 60, "90'"],
  ];
  if (W >= 480) ticks.push([900, "15'"], [1800, "30'"], [half1End + 900, "60'"], [half1End + 1800, "75'"]);

  const onMove = (evt) => {
    const rect = evt.currentTarget.getBoundingClientRect();
    const px = evt.clientX - rect.left;
    const t = ((px - padL) / innerW) * tMax;
    const b = series.bins.find((bin) => t >= bin.t0 && t < bin.t1) || series.bins[series.bins.length - 1];
    if (!b || b.t0 > endT) {
      setTip(null);
      return;
    }
    const lead = Math.abs(b.value) < series.max * 0.12 ? 'Dengeli' : `${b.value > 0 ? match.home.name : match.away.name} baskısı`;
    setTip({
      x: x((b.t0 + b.t1) / 2),
      y: mid,
      flip: px > W / 2,
      bin: b,
      lines: [`${minuteLabel(b.t0, half1End)} – ${minuteLabel(Math.max(b.t0, b.t1 - 1), half1End)}`, lead, b.shots.home + b.shots.away ? `Şut: ${match.home.name} ${b.shots.home} · ${match.away.name} ${b.shots.away}` : 'Şut yok'],
    });
  };

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg width={W} height={H} className="block select-none" role="img" aria-label={`${match.home.name} ve ${match.away.name} maç momentumu grafiği`} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setTip(null)}>
          <text x={padL} y={top - 4} fontSize="10" fill={colors.muted}>
            ▲ {match.home.name}
          </text>
          <text x={padL} y={H - bottom + 12} fontSize="10" fill={colors.muted}>
            ▼ {match.away.name}
          </text>
          {endT < tMax && <Remaining x0={x(endT)} x1={x(tMax)} top={top} bottom={H - bottom} colors={colors} />}
          <line x1={x(half1End)} x2={x(half1End)} y1={top} y2={H - bottom} stroke={colors.line} strokeDasharray="3 3" />
          {series.bins.map((b) => {
            const h = series.max ? (Math.abs(b.value) / series.max) * half : 0;
            if (h < 0.5) return null;
            const bx = x(b.t0) + 1;
            const bw = Math.max(1, x(b.t1) - x(b.t0) - 2);
            const homeSide = b.value > 0;
            const active = tip?.bin === b;
            return (
              <rect
                key={b.t0}
                x={bx}
                y={homeSide ? mid - h : mid}
                width={bw}
                height={h}
                rx={Math.min(2, bw / 2)}
                fill={homeSide ? colors.ink : colors.accent}
                opacity={tip && !active ? 0.55 : 1}
              />
            );
          })}
          <line x1={padL} x2={W - padR} y1={mid} y2={mid} stroke={colors.line} />
          {markers.map((m, i) => (
            <text key={i} x={x(Math.min(tMax, m.t))} y={m.home ? top + 10 : H - bottom - 2} textAnchor="middle" fontSize="11">
              {m.kind === 'red' ? '🟥' : '⚽'}
            </text>
          ))}
          <Axis ticks={ticks} x={x} y={H - 6} color={colors.muted} />
        </svg>
      )}
      <Tooltip tip={tip} />
    </div>
  );
}

function Remaining({ x0, x1, top, bottom, colors }) {
  if (x1 - x0 < 4) return null;
  return (
    <g pointerEvents="none">
      <rect x={x0} y={top} width={x1 - x0} height={bottom - top} fill={colors.grid} opacity={0.45} />
      {x1 - x0 > 60 && (
        <text x={(x0 + x1) / 2} y={(top + bottom) / 2 + 3} textAnchor="middle" fontSize="10" fill={colors.muted}>
          kalan süre
        </text>
      )}
    </g>
  );
}

function XgRaceChart({ match, plays, tMax, endT, half1End, colors }) {
  const [ref, width] = useElementWidth();
  const [tip, setTip] = useState(null);
  const race = useMemo(() => xgRace(plays, match.home.id, endT), [plays, match.home.id, endT]);
  const W = Math.max(280, width);
  const H = W < 480 ? 170 : 190;
  const padL = 30;
  const padR = 44;
  const top = 10;
  const bottom = 22;
  const maxXg = Math.max(1, race.totals.home, race.totals.away);
  const step = maxXg > 3 ? 1 : 0.5;
  const yMax = Math.ceil((maxXg * 1.08) / step) * step;
  const x = (t) => padL + (t / tMax) * (W - padL - padR);
  const y = (v) => top + (1 - v / yMax) * (H - top - bottom);
  const path = (pts) => pts.reduce((d, p, i) => (i === 0 ? `M${x(p.t)},${y(p.xg)}` : `${d} H${x(p.t)} V${y(p.xg)}`), '');
  const gridVals = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step);
  const ticks = [
    [0, "0'"],
    [half1End, 'İY'],
    [half1End + 45 * 60, "90'"],
  ];
  const at = (pts, t) => pts.reduce((v, p) => (p.t <= t ? p.xg : v), 0);

  const onMove = (evt) => {
    const rect = evt.currentTarget.getBoundingClientRect();
    const px = evt.clientX - rect.left;
    const t = Math.max(0, Math.min(endT, ((px - padL) / (W - padL - padR)) * tMax));
    setTip({ x: x(t), y: top + (H - top - bottom) / 2, flip: px > W / 2, t, lines: [minuteLabel(t, half1End), `${match.home.name}: ${fmtXg(at(race.home, t))} xG`, `${match.away.name}: ${fmtXg(at(race.away, t))} xG`] });
  };

  const sides = [
    { key: 'home', pts: race.home, color: colors.ink, total: race.totals.home },
    { key: 'away', pts: race.away, color: colors.accent, total: race.totals.away },
  ];
  // Uç etiketleri çakışmasın
  const endY = sides.map((s) => y(s.total));
  if (Math.abs(endY[0] - endY[1]) < 12) {
    const midY = (endY[0] + endY[1]) / 2;
    const homeAbove = race.totals.home >= race.totals.away;
    endY[0] = midY + (homeAbove ? -6 : 6);
    endY[1] = midY + (homeAbove ? 6 : -6);
  }

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg width={W} height={H} className="block select-none" role="img" aria-label={`Birikimli gol beklentisi: ${match.home.name} ${fmtXg(race.totals.home)}, ${match.away.name} ${fmtXg(race.totals.away)}`} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setTip(null)}>
          {gridVals.map((v) => (
            <g key={v}>
              <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke={colors.grid} />
              <text x={padL - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fill={colors.muted} fontFamily="ui-monospace, monospace">
                {v.toLocaleString('tr-TR')}
              </text>
            </g>
          ))}
          {endT < tMax && <Remaining x0={x(endT)} x1={x(tMax)} top={top} bottom={H - bottom} colors={colors} />}
          <line x1={x(half1End)} x2={x(half1End)} y1={top} y2={H - bottom} stroke={colors.line} strokeDasharray="3 3" />
          {sides.map((s) => (
            <path key={s.key} d={path(s.pts)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
          ))}
          {sides.map((s) =>
            s.pts
              .filter((p) => p.shot?.goal)
              .map((p) => <circle key={`${s.key}-${p.shot.id}`} cx={x(p.t)} cy={y(p.xg)} r={4.5} fill={s.color} stroke={colors.surface} strokeWidth="2" />),
          )}
          {sides.map((s, i) => (
            <text key={s.key} x={x(endT) + 6} y={endY[i] + 3} fontSize="11" fontWeight="700" fill={colors.ink} fontFamily="ui-monospace, monospace">
              {fmtXg(s.total)}
            </text>
          ))}
          {tip && <line x1={tip.x} x2={tip.x} y1={top} y2={H - bottom} stroke={colors.muted} strokeWidth="1" />}
          <Axis ticks={ticks} x={x} y={H - 6} color={colors.muted} />
        </svg>
      )}
      <Tooltip tip={tip} />
    </div>
  );
}

/**
 * Maç momentumu (baskı çubukları) ve birikimli xG akışı.
 * @param {{match: object, plays: Array}} props plays: mapPlays çıktısı (konumlu)
 */
export default function MatchMomentum({ match, plays }) {
  const { theme } = usePreferences();
  const colors = PITCH_COLORS[theme === 'dark' ? 'dark' : 'light'];
  const half1End = useMemo(() => firstHalfEnd(plays), [plays]);
  const live = match.state === 'in';
  const lastT = useMemo(() => plays.reduce((m, p) => Math.max(m, p.t), 0), [plays]);
  // Eksen en az 90 dakikayı kapsar; canlı maçta henüz oynanmamış süre boş kalır
  const tMax = Math.max(lastT + 30, half1End + 45 * 60);
  const endT = live ? lastT : tMax;
  const markers = useMemo(
    () =>
      match.events
        .filter((e) => ['goal', 'penaltyGoal', 'ownGoal', 'red'].includes(e.kind))
        .map((e) => {
          const t = eventSeconds(e.minute, half1End);
          // ESPN kendi kalesine golü golden yararlanan takıma yazar
          return t == null ? null : { t, kind: e.kind === 'red' ? 'red' : 'goal', home: e.teamId === match.home.id };
        })
        .filter(Boolean),
    [match.events, match.home.id, half1End],
  );
  const series = useMemo(() => momentumSeries(plays, match.home.id, { bin: 120, tMax }), [plays, match.home.id, tMax]);
  const spells = ['home', 'away']
    .map((side) => ({ side, spell: dominantSpell(series.bins, side, 0.35, series.max) }))
    .filter((s) => s.spell)
    .sort((a, b) => b.spell.sum - a.spell.sum);
  const strongest = spells[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-600 dark:text-gray-400">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm" style={{ background: colors.ink }} aria-hidden="true" /> {match.home.name}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm" style={{ background: colors.accent }} aria-hidden="true" /> {match.away.name}
        </span>
      </div>
      <figure>
        <figcaption className="mb-2">
          <span className="block text-xs font-bold uppercase tracking-widest text-gray-500">Baskı grafiği</span>
          {strongest && (
            <span className="block text-sm text-gray-700 dark:text-gray-300 mt-0.5">
              En baskılı dönem: <strong className="text-black dark:text-white">{strongest.side === 'home' ? match.home.name : match.away.name}</strong>,{' '}
              {minuteLabel(strongest.spell.t0, half1End)} – {minuteLabel(Math.max(strongest.spell.t0, strongest.spell.t1 - 1), half1End)} arası.
            </span>
          )}
        </figcaption>
        <MomentumChart match={match} series={series} tMax={tMax} endT={endT} half1End={half1End} colors={colors} markers={markers} />
      </figure>
      <figure>
        <figcaption className="mb-2">
          <span className="block text-xs font-bold uppercase tracking-widest text-gray-500">xG akışı (birikimli gol beklentisi)</span>
          <span className="block text-sm text-gray-700 dark:text-gray-300 mt-0.5">Her basamak bir şut; yükseklik şutun gol olma olasılığı. Dolu noktalar gol.</span>
        </figcaption>
        <XgRaceChart match={match} plays={plays} tMax={tMax} endT={endT} half1End={half1End} colors={colors} />
      </figure>
      <p className="text-[10px] text-gray-500 leading-relaxed">
        Baskı, rakip yarı sahadaki dokunuşların kaleye yakınlığı ve şutların gol beklentisiyle 2 dakikalık dilimlerde hesaplanır.{live ? ' Canlı maçta otomatik yenilenir.' : ''} Kaynak: ESPN maç olayları.
      </p>
    </div>
  );
}
