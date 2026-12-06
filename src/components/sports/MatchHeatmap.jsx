import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Crosshair, Flame, Users, X } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';
import useAsync from '../../hooks/useAsync';
import { isProxied } from '../../services/http';
import { fetchMatchPlays } from '../../services/sportsService';
import {
  PITCH_LENGTH,
  PITCH_WIDTH,
  countNear,
  densityGrid,
  densityPixels,
  describeZones,
  heatColor,
  toPitch,
  trPercent,
  zoneSummary,
} from '../../utils/heatmap';
import { LoadError, SkeletonRows, TeamLogo } from './ui';

const LAYERS = [
  { id: 'heat', label: 'Isı haritası', short: 'Isı', icon: Flame },
  { id: 'avg', label: 'Ortalama pozisyon', short: 'Pozisyon', icon: Users },
  { id: 'shots', label: 'Şutlar & xG', short: 'Şut & xG', icon: Crosshair },
];
const PERIODS = [
  { id: 'all', label: 'Tüm maç', short: 'Tümü' },
  { id: '1', label: '1. yarı', short: '1. Y' },
  { id: '2', label: '2. yarı', short: '2. Y' },
  { id: 'last15', label: 'Son 15 dk', short: "Son 15'" },
];

const COLORS = {
  light: {
    pitch: '#f5f5f3',
    line: '#c4c4bf',
    ink: '#191919',
    muted: '#666666',
    surface: '#ffffff',
    sub: '#8c8c8c',
    accent: '#dc2626',
    onTarget: '#4b5563',
  },
  dark: {
    pitch: '#191919',
    line: '#424242',
    ink: '#efefef',
    muted: '#9c9c9c',
    surface: '#1e1e1e',
    sub: '#8a8a8a',
    accent: '#f87171',
    onTarget: '#d1d5db',
  },
};

const inPeriod = (p, period, tMax) => (period === '1' ? p.period === 1 : period === '2' ? p.period >= 2 : period === 'last15' ? p.t >= tMax - 900 : true);

const shotOutcome = (s) => (s.goal ? 'Gol' : s.onTarget ? 'İsabetli' : s.blocked ? 'Engellendi' : 'İsabetsiz');
const shotRadius = (xg) => 0.9 + 3.2 * Math.sqrt(Math.max(0, xg || 0.02));
const fmtXg = (v) =>
  (v || 0).toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** Yoğunluk ızgarasını saha üstüne yerleştirilecek küçük bir PNG'ye çevirir */
function useHeatImage(points, sigma, dark) {
  return useMemo(() => {
    if (!points.length || typeof document === 'undefined') return null;
    try {
      const density = densityGrid(points, { sigma });
      const canvas = document.createElement('canvas');
      canvas.width = density.cols;
      canvas.height = density.rows;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.putImageData(new ImageData(densityPixels(density, dark), density.cols, density.rows), 0, 0);
      return canvas.toDataURL();
    } catch {
      return null; // canvas desteklenmiyor (ör. test ortamı)
    }
  }, [points, sigma, dark]);
}

function PitchLines({ stroke }) {
  const arcDy = Math.sqrt(9.15 ** 2 - 5.5 ** 2);
  const mid = PITCH_WIDTH / 2;
  return (
    <g fill="none" stroke={stroke} strokeWidth={0.35} pointerEvents="none">
      <rect x={0} y={0} width={PITCH_LENGTH} height={PITCH_WIDTH} />
      <line x1={PITCH_LENGTH / 2} y1={0} x2={PITCH_LENGTH / 2} y2={PITCH_WIDTH} />
      <circle cx={PITCH_LENGTH / 2} cy={mid} r={9.15} />
      <circle cx={PITCH_LENGTH / 2} cy={mid} r={0.45} fill={stroke} />
      {/* Sol ceza sahası */}
      <rect x={0} y={mid - 20.16} width={16.5} height={40.32} />
      <rect x={0} y={mid - 9.16} width={5.5} height={18.32} />
      <circle cx={11} cy={mid} r={0.45} fill={stroke} />
      <path d={`M16.5 ${mid - arcDy} A9.15 9.15 0 0 1 16.5 ${mid + arcDy}`} />
      <rect x={-1.6} y={mid - 3.66} width={1.6} height={7.32} />
      {/* Sağ ceza sahası */}
      <rect x={PITCH_LENGTH - 16.5} y={mid - 20.16} width={16.5} height={40.32} />
      <rect x={PITCH_LENGTH - 5.5} y={mid - 9.16} width={5.5} height={18.32} />
      <circle cx={PITCH_LENGTH - 11} cy={mid} r={0.45} fill={stroke} />
      <path d={`M${PITCH_LENGTH - 16.5} ${mid - arcDy} A9.15 9.15 0 0 0 ${PITCH_LENGTH - 16.5} ${mid + arcDy}`} />
      <rect x={PITCH_LENGTH} y={mid - 3.66} width={1.6} height={7.32} />
    </g>
  );
}

function Segmented({ options, value, onChange, label }) {
  return (
    <div
      className="grid w-full sm:flex sm:w-auto items-center border border-gray-200 dark:border-dark-border"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      role="group"
      aria-label={label}
    >
      {options.map((o) => {
        const Icon = o.icon;
        const active = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(o.id)}
            aria-pressed={active}
            className={`flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2 sm:py-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider sm:tracking-widest whitespace-nowrap transition-colors ${
              active ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white'
            }`}
          >
            {Icon && <Icon size={12} className="shrink-0" />}
            <span className="sm:hidden">{o.short || o.label}</span>
            <span className="hidden sm:inline">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Takım ve oyuncu bazında dokunuş istatistikleri (seçili zaman dilimi için) */
function usePlayerRows(match, teamId, teamPlays) {
  return useMemo(() => {
    const lineup = match.lineups.find((l) => l.teamId === teamId);
    const rows = new Map();
    const blank = {
      touches: 0,
      passes: 0,
      shots: 0,
      goals: 0,
      xg: 0,
      def: 0,
      sx: 0,
      sy: 0,
    };
    for (const p of lineup ? [...lineup.starters, ...lineup.bench] : []) {
      if (p.id)
        rows.set(String(p.id), {
          id: String(p.id),
          name: p.name,
          jersey: p.jersey,
          position: p.position,
          starter: p.starter,
          ...blank,
        });
    }
    for (const e of teamPlays) {
      if (!e.playerId || e.kind === 'other') continue;
      let row = rows.get(e.playerId);
      if (!row) {
        row = {
          id: e.playerId,
          name: e.playerName || '—',
          jersey: '',
          position: '',
          starter: false,
          ...blank,
        };
        rows.set(e.playerId, row);
      }
      row.touches++;
      row.sx += e.x;
      row.sy += e.y;
      if (e.kind === 'pass') row.passes++;
      else if (e.kind === 'def') row.def++;
      else if (e.kind === 'shot') {
        row.shots++;
        row.xg += e.xg || 0;
        if (e.goal) row.goals++;
      }
    }
    return [...rows.values()].filter((r) => r.touches > 0).sort((a, b) => b.touches - a.touches);
  }, [match.lineups, teamId, teamPlays]);
}

function HeatLegend({ dark }) {
  const stops = [0.05, 0.2, 0.4, 0.6, 0.8, 1].map((t) => {
    const [r, g, b, a] = heatColor(t, dark);
    return `rgba(${r},${g},${b},${a.toFixed(2)}) ${Math.round(t * 100)}%`;
  });
  return (
    <span className="flex items-center gap-2">
      Az
      <span
        className="inline-block w-24 h-2.5 border border-gray-200 dark:border-dark-border"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${stops.join(', ')})`,
        }}
        aria-hidden="true"
      />
      Çok
    </span>
  );
}

function ShotLegend({ colors }) {
  const dot = (fill, stroke) => (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <circle cx="6" cy="6" r="4.5" fill={fill} stroke={stroke} strokeWidth="1.5" />
    </svg>
  );
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="flex items-center gap-1">{dot(colors.accent, colors.surface)} Gol</span>
      <span className="flex items-center gap-1">{dot(colors.onTarget, colors.surface)} İsabetli</span>
      <span className="flex items-center gap-1">{dot('none', colors.muted)} İsabetsiz / engellendi</span>
      <span>Büyüklük = gol beklentisi (xG)</span>
    </span>
  );
}

function XgCompare({ match, plays, period, tMax }) {
  const sides = [match.home, match.away].map((team) => {
    const shots = plays.filter((p) => p.kind === 'shot' && p.teamId === team.id && inPeriod(p, period, tMax));
    return {
      team,
      shots: shots.length,
      onTarget: shots.filter((s) => s.onTarget).length,
      goals: shots.filter((s) => s.goal).length,
      xg: shots.reduce((a, s) => a + (s.xg || 0), 0),
    };
  });
  const total = sides[0].xg + sides[1].xg || 1;
  return (
    <div className="mb-4">
      <p className="text-center text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">Gol beklentisi (xG)</p>
      <div className="grid grid-cols-2 items-end gap-3">
        {sides.map((s, i) => (
          <div key={s.team.id} className={i === 1 ? 'text-right' : ''}>
            <p className="font-mono font-black text-2xl tabular text-black dark:text-white">{fmtXg(s.xg)}</p>
            <p className="text-[11px] text-gray-500">
              {s.shots} şut · {s.onTarget} isabetli · {s.goals} gol
            </p>
          </div>
        ))}
      </div>
      <div className="flex h-1.5 mt-2 gap-0.5" aria-hidden="true">
        <span className="bg-black dark:bg-white" style={{ width: `${(sides[0].xg / total) * 100}%` }} />
        <span className="bg-gray-300 dark:bg-gray-600" style={{ width: `${(sides[1].xg / total) * 100}%` }} />
      </div>
    </div>
  );
}

export default function MatchHeatmap({ match }) {
  const live = match.state === 'in';
  const { theme } = usePreferences();
  const dark = theme === 'dark';
  const colors = COLORS[dark ? 'dark' : 'light'];
  const markerId = `hm-arrow-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  const plays = useAsync((signal) => fetchMatchPlays(match.leagueId, match.id, { signal, live }), `${match.leagueId}:${match.id}`);
  // Canlı yenilemede geçici bir hata haritayı silmesin: son başarılı veri tutulur
  const lastGood = useRef(null);
  if (plays.data) lastGood.current = plays.data;
  const data = plays.data || lastGood.current;

  const { reload } = plays;
  useEffect(() => {
    if (!live) return undefined;
    const id = setInterval(reload, isProxied('sports.core.api.espn.com') ? 90_000 : 45_000);
    return () => clearInterval(id);
  }, [live, reload]);

  const [side, setSide] = useState('home');
  const [layer, setLayer] = useState('heat');
  const [period, setPeriod] = useState('all');
  const [playerId, setPlayerId] = useState(null);
  const [showPasses, setShowPasses] = useState(false);
  const [tip, setTip] = useState(null);
  const svgRef = useRef(null);
  const wrapRef = useRef(null);

  const team = side === 'home' ? match.home : match.away;
  const all = useMemo(() => data?.plays || [], [data]);
  const tMax = useMemo(() => all.reduce((m, p) => Math.max(m, p.t), 0), [all]);
  const teamPlays = useMemo(() => all.filter((p) => p.teamId === team.id && inPeriod(p, period, tMax)), [all, team.id, period, tMax]);
  const touches = useMemo(() => teamPlays.filter((p) => p.kind !== 'other'), [teamPlays]);
  const selection = useMemo(() => (playerId ? touches.filter((p) => p.playerId === playerId) : touches), [touches, playerId]);
  const rows = usePlayerRows(match, team.id, teamPlays);
  const selectedRow = rows.find((r) => r.id === playerId) || null;
  const heatImage = useHeatImage(layer === 'heat' ? selection : [], playerId ? 5 : 4, dark);
  const summary = useMemo(() => zoneSummary(selection), [selection]);
  const shots = useMemo(() => teamPlays.filter((p) => p.kind === 'shot').sort((a, b) => (b.xg || 0) - (a.xg || 0)), [teamPlays]);
  const passes = useMemo(
    () => (layer === 'heat' && playerId && showPasses ? selection.filter((p) => p.kind === 'pass') : []),
    [layer, selection, playerId, showPasses],
  );

  if (plays.status === 'loading' && !data) return <SkeletonRows count={6} />;
  if (plays.status === 'error' && !data) return <LoadError onRetry={plays.reload} message="Saha olay verisi şu an alınamadı." />;
  if (!data?.positional) {
    return (
      <p className="text-sm text-gray-600 dark:text-gray-400 font-editorial leading-relaxed">
        Bu maç için saha konumu verisi yayınlanmıyor. ESPN koordinatlı olay verisini Premier Lig, La Liga, Bundesliga, Serie A, Ligue 1 ve Avrupa kupalarında
        (Şampiyonlar, Avrupa ve Konferans Ligi) veriyor; Süper Lig maçlarında bu veri yok.{' '}
        {live && 'Maç yeni başladıysa veriler birkaç dakika içinde gelebilir.'}
      </p>
    );
  }

  const selectSide = (s) => {
    setSide(s);
    setPlayerId(null);
    setTip(null);
  };
  const selectPlayer = (id) => {
    setPlayerId((cur) => (cur === id ? null : id));
    setTip(null);
  };

  // Fare konumunu SVG (saha metresi) koordinatına çevirir
  const svgPoint = (evt) => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!m) return null;
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX;
    pt.y = evt.clientY;
    const p = pt.matrixTransform(m.inverse());
    return [p.x, p.y];
  };
  const tipAt = (evt, content, extra = {}) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const left = evt.clientX - rect.left;
    setTip({
      left,
      top: evt.clientY - rect.top,
      flip: left > rect.width / 2,
      content,
      ...extra,
    });
  };
  const onHeatMove = (evt) => {
    if (layer !== 'heat') return;
    const p = svgPoint(evt);
    if (!p || p[0] < 0 || p[0] > PITCH_LENGTH || p[1] < 0 || p[1] > PITCH_WIDTH) {
      setTip(null);
      return;
    }
    const n = countNear(selection, p[0], p[1], 7);
    const share = selection.length ? Math.round((n / selection.length) * 100) : 0;
    tipAt(evt, [`Bu bölgede ${n} dokunuş`, `${selectedRow ? selectedRow.name : team.name} dokunuşlarının ${trPercent(share)}`], { ring: p });
  };

  const shotsView = layer === 'shots';
  const minShotX = shots.reduce((m, s) => Math.min(m, toPitch(s.x, s.y)[0]), PITCH_LENGTH / 2);
  // Şut haritası dikey yarı sahada çizilir (kale üstte): (x, y) → (y, 105 − x)
  const x0 = Math.max(-2, Math.min(PITCH_LENGTH / 2 - 2.5, minShotX - 4));
  const viewBox = shotsView ? `-2 -4 ${PITCH_WIDTH + 4} ${PITCH_LENGTH - x0 + 4}` : `-2 -2 ${PITCH_LENGTH + 4} ${PITCH_WIDTH + 4}`;
  const pitchTransform = shotsView ? `matrix(0 -1 1 0 0 ${PITCH_LENGTH})` : undefined;
  const label = shotsView
    ? `${team.name} şut haritası: ${shots.length} şut, toplam ${fmtXg(shots.reduce((a, s) => a + (s.xg || 0), 0))} xG`
    : `${selectedRow ? selectedRow.name : team.name} ${layer === 'heat' ? 'ısı haritası' : 'ortalama pozisyonları'}: ${selection.length} dokunuş`;

  return (
    <div>
      {/* Filtreler: tek satırda, grafiğin üstünde */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="grid grid-cols-2 w-full sm:flex sm:w-auto border border-gray-200 dark:border-dark-border" role="group" aria-label="Takım">
          {['home', 'away'].map((s) => {
            const t = s === 'home' ? match.home : match.away;
            const active = side === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => selectSide(s)}
                aria-pressed={active}
                className={`flex items-center justify-center gap-1.5 min-w-0 px-3 py-2 sm:py-1.5 text-xs font-bold transition-colors ${
                  active ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white'
                }`}
              >
                <TeamLogo src={t.logo} name={t.name} size={16} /> <span className="min-w-0 max-w-[9rem] truncate">{t.name}</span>
              </button>
            );
          })}
        </div>
        <Segmented
          options={LAYERS}
          value={layer}
          onChange={(v) => {
            setLayer(v);
            setTip(null);
          }}
          label="Görünüm"
        />
        <Segmented
          options={PERIODS}
          value={period}
          onChange={(v) => {
            setPeriod(v);
            setTip(null);
          }}
          label="Zaman dilimi"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3 min-h-[2rem]">
        {selectedRow ? (
          <>
            <button type="button" onClick={() => setPlayerId(null)} className="chip active" aria-label={`${selectedRow.name} seçimini kaldır`}>
              {selectedRow.jersey && <span className="font-mono">{selectedRow.jersey}</span>} {selectedRow.name} <X size={12} />
            </button>
            {layer === 'heat' && (
              <label className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400 cursor-pointer">
                <input type="checkbox" checked={showPasses} onChange={(e) => setShowPasses(e.target.checked)} className="accent-black dark:accent-white" />
                Pas yönlerini göster
              </label>
            )}
          </>
        ) : (
          <span className="text-xs text-gray-500">Tüm takım · oyuncu seçmek için tablodan ya da sahadaki forma numarasından seçin</span>
        )}
      </div>

      {shotsView && <XgCompare match={match} plays={all} period={period} tMax={tMax} />}

      <div ref={wrapRef} className="relative">
        <svg
          ref={svgRef}
          viewBox={viewBox}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={label}
          onMouseMove={onHeatMove}
          onMouseLeave={() => setTip(null)}
        >
          <defs>
            <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill={colors.ink} />
            </marker>
          </defs>
          <g transform={pitchTransform}>
            <rect x={-2} y={-2} width={PITCH_LENGTH + 4} height={PITCH_WIDTH + 4} fill={colors.pitch} />
            {layer === 'heat' && heatImage && (
              <image href={heatImage} x={0} y={0} width={PITCH_LENGTH} height={PITCH_WIDTH} preserveAspectRatio="none" style={{ imageRendering: 'auto' }} />
            )}
            <PitchLines stroke={colors.line} />

            {layer === 'heat' && tip?.ring && (
              <circle cx={tip.ring[0]} cy={tip.ring[1]} r={7} fill="none" stroke={colors.ink} strokeWidth={0.3} strokeDasharray="1 1" pointerEvents="none" />
            )}

            {/* Pas yönleri (yalnızca seçili oyuncu) */}
            {passes.map((p) => {
              const [ax, ay] = toPitch(p.x, p.y);
              const [bx, by] = toPitch(p.x2, p.y2);
              const forward = p.x2 - p.x >= 10;
              return (
                <line
                  key={p.id}
                  x1={ax}
                  y1={ay}
                  x2={bx}
                  y2={by}
                  stroke={forward ? colors.ink : colors.sub}
                  strokeWidth={forward ? 0.4 : 0.25}
                  opacity={forward ? 0.85 : 0.55}
                  markerEnd={`url(#${markerId})`}
                  pointerEvents="none"
                />
              );
            })}

            {/* Seçili oyuncunun ortalama konumu */}
            {layer === 'heat' && selectedRow && summary && (
              <g pointerEvents="none">
                {(() => {
                  const [cx, cy] = toPitch(summary.avgX, summary.avgY);
                  return (
                    <>
                      <circle cx={cx} cy={cy} r={2.4} fill={colors.ink} stroke={colors.surface} strokeWidth={0.5} />
                      <text x={cx} y={cy + 0.85} textAnchor="middle" fontSize={2.3} fontWeight="700" fill={colors.surface}>
                        {selectedRow.jersey || '•'}
                      </text>
                    </>
                  );
                })()}
              </g>
            )}

            {/* Ortalama pozisyonlar: forma numaraları */}
            {layer === 'avg' &&
              rows.map((r) => {
                const [cx, cy] = toPitch(r.sx / r.touches, r.sy / r.touches);
                const selected = r.id === playerId;
                const dim = playerId && !selected;
                const radius = r.starter ? 2.6 : 2.1;
                return (
                  <g
                    key={r.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${r.name}: ${r.touches} dokunuş`}
                    onClick={() => selectPlayer(r.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        selectPlayer(r.id);
                      }
                    }}
                    onMouseEnter={(e) =>
                      tipAt(e, [r.name, `${r.touches} dokunuş · ${r.passes} pas${r.shots ? ` · ${r.shots} şut` : ''}`, r.starter ? 'İlk 11' : 'Sonradan girdi'])
                    }
                    onMouseMove={(e) =>
                      tipAt(e, [r.name, `${r.touches} dokunuş · ${r.passes} pas${r.shots ? ` · ${r.shots} şut` : ''}`, r.starter ? 'İlk 11' : 'Sonradan girdi'])
                    }
                    onMouseLeave={() => setTip(null)}
                    className="cursor-pointer focus:outline-none"
                    opacity={dim ? 0.35 : 1}
                  >
                    <circle cx={cx} cy={cy} r={radius + 1.6} fill="transparent" />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={radius}
                      fill={selected ? colors.accent : r.starter ? colors.ink : colors.sub}
                      stroke={colors.surface}
                      strokeWidth={0.5}
                    />
                    <text x={cx} y={cy + 0.85} textAnchor="middle" fontSize={2.3} fontWeight="700" fill={colors.surface} pointerEvents="none">
                      {r.jersey || '•'}
                    </text>
                  </g>
                );
              })}

            {/* Şut haritası */}
            {shotsView &&
              shots.map((s) => {
                const [cx, cy] = toPitch(s.x, s.y);
                const r = shotRadius(s.xg);
                const dim = playerId && s.playerId !== playerId;
                const fill = s.goal ? colors.accent : s.onTarget ? colors.onTarget : 'none';
                const name = rows.find((x) => x.id === s.playerId)?.name || s.playerName || '—';
                const lines = [
                  `${name} · ${s.minute}`,
                  `${shotOutcome(s)} · xG ${s.xg != null ? fmtXg(s.xg) : '—'}${s.goal && s.penalty ? ' (penaltı)' : ''}`,
                  [s.situation, s.body].filter(Boolean).join(' · '),
                ].filter(Boolean);
                return (
                  <g
                    key={s.id}
                    opacity={dim ? 0.2 : 1}
                    onMouseEnter={(e) => tipAt(e, lines)}
                    onMouseMove={(e) => tipAt(e, lines)}
                    onMouseLeave={() => setTip(null)}
                  >
                    <circle cx={cx} cy={cy} r={Math.max(2.4, r + 1)} fill="transparent" />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={fill}
                      stroke={fill === 'none' ? colors.muted : colors.surface}
                      strokeWidth={fill === 'none' ? 0.35 : 0.4}
                      pointerEvents="none"
                    />
                  </g>
                );
              })}
          </g>
        </svg>

        {tip && (
          <div
            className="absolute z-10 pointer-events-none px-2.5 py-1.5 text-[11px] leading-snug bg-black text-white dark:bg-white dark:text-black shadow-lg whitespace-nowrap"
            style={{
              left: tip.left,
              top: tip.top,
              transform: `translate(${tip.flip ? 'calc(-100% - 12px)' : '12px'}, -50%)`,
            }}
            role="status"
          >
            {tip.content.map((line, i) => (
              <div key={i} className={i === 0 ? 'font-bold' : ''}>
                {line}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[11px] text-gray-500">
        <span>{shotsView ? 'Hücum yönü ↑ · yarı saha' : 'Hücum yönü →'}</span>
        {layer === 'heat' && <HeatLegend dark={dark} />}
        {shotsView && <ShotLegend colors={colors} />}
        {layer === 'avg' && <span>Koyu: ilk 11 · Gri: sonradan girenler</span>}
      </div>

      {/* Özet yorum */}
      {!shotsView && summary && (
        <p className="mt-3 text-sm text-gray-700 dark:text-gray-300">
          <strong className="text-black dark:text-white">{selectedRow ? selectedRow.name : team.name}</strong> · {summary.n} dokunuş
          {selectedRow ? ` · ${selectedRow.passes} pas · ${selectedRow.shots} şut (${fmtXg(selectedRow.xg)} xG) · ${selectedRow.def} savunma aksiyonu` : ''}.{' '}
          {describeZones(summary)}
          {passes.length > 0 && (
            <span className="text-gray-500">
              {' '}
              Oklar: {passes.length} pas denemesi (kalın: 10+ birim ileri); kaynak pasın isabetli olup olmadığını vermiyor.
            </span>
          )}
        </p>
      )}
      {shotsView && shots.length === 0 && <p className="mt-3 text-sm text-gray-500">Bu zaman diliminde {team.name} şut çekmedi.</p>}

      {/* Oyuncu tablosu: hem erişilebilir tablo görünümü hem oyuncu seçici */}
      {rows.length > 0 && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <caption className="sr-only">{team.name} oyuncu bazında dokunuş istatistikleri</caption>
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-wider sm:tracking-widest text-gray-500 border-b border-gray-200 dark:border-dark-border">
                <th scope="col" className="text-left py-2 pr-2 w-8">
                  #
                </th>
                <th scope="col" className="text-left py-2">
                  Oyuncu
                </th>
                <th scope="col" className="text-right py-2 px-1 sm:px-2">
                  Dokunuş
                </th>
                <th scope="col" className="text-right py-2 px-1 sm:px-2">
                  Pas
                </th>
                <th scope="col" className="text-right py-2 px-1 sm:px-2">
                  Şut
                </th>
                <th scope="col" className="text-right py-2 px-1 sm:px-2">
                  xG
                </th>
                <th scope="col" className="hidden sm:table-cell text-right py-2 pl-2" title="Top kapma, pas arası, uzaklaştırma, hava topu, kurtarış">
                  Savunma
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const selected = r.id === playerId;
                return (
                  <tr key={r.id} className={`border-b border-gray-100 dark:border-dark-border/60 ${selected ? 'bg-gray-100 dark:bg-white/10' : ''}`}>
                    <td className="py-1.5 pr-2 font-mono text-xs text-gray-500">{r.jersey}</td>
                    <td className="py-1.5 max-w-[8.5rem] sm:max-w-none truncate whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          selectPlayer(r.id);
                          if (layer === 'avg') setLayer('heat');
                        }}
                        aria-pressed={selected}
                        className={`text-left hover:underline underline-offset-2 ${selected ? 'font-bold text-black dark:text-white' : 'text-gray-800 dark:text-gray-200'}`}
                      >
                        {r.name}
                      </button>
                      {!r.starter && <span className="ml-1.5 text-[10px] text-gray-400">↑</span>}
                    </td>
                    <td className="py-1.5 px-1 sm:px-2 text-right font-mono tabular whitespace-nowrap">{r.touches}</td>
                    <td className="py-1.5 px-1 sm:px-2 text-right font-mono tabular whitespace-nowrap">{r.passes}</td>
                    <td className="py-1.5 px-1 sm:px-2 text-right font-mono tabular whitespace-nowrap">
                      {r.shots}
                      {r.goals ? <span className="text-accent-500"> ({r.goals})</span> : ''}
                    </td>
                    <td className="py-1.5 px-1 sm:px-2 text-right font-mono tabular whitespace-nowrap">{r.shots ? fmtXg(r.xg) : '—'}</td>
                    <td className="hidden sm:table-cell py-1.5 pl-2 text-right font-mono tabular">{r.def}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {shotsView && shots.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-xs font-bold uppercase tracking-widest text-gray-500">Şut listesi ({shots.length})</summary>
          <ul className="mt-2 space-y-1">
            {[...shots]
              .sort((a, b) => a.t - b.t)
              .map((s) => (
                <li key={s.id} className="flex gap-3 text-xs">
                  <span className="w-12 shrink-0 font-mono text-gray-500">{s.minute}</span>
                  <span className="flex-1 truncate">{rows.find((x) => x.id === s.playerId)?.name || s.playerName}</span>
                  <span className="text-gray-500 hidden sm:inline">{[s.situation, s.body].filter(Boolean).join(' · ')}</span>
                  <span className={`w-20 text-right ${s.goal ? 'font-bold text-accent-500' : ''}`}>{shotOutcome(s)}</span>
                  <span className="w-10 text-right font-mono">{s.xg != null ? fmtXg(s.xg) : '—'}</span>
                </li>
              ))}
          </ul>
        </details>
      )}

      <p className="mt-4 text-[10px] text-gray-400">
        Kaynak: ESPN maç olayları ({data.total.toLocaleString('tr-TR')} olay). Isı haritası pas, top sürme, müdahale, şut gibi topla yapılan her aksiyonun
        konumundan Gauss çekirdek yoğunluğuyla hesaplanır; GPS takip verisi değildir.{live ? ' Canlı maçta otomatik yenilenir.' : ''}
      </p>
    </div>
  );
}
