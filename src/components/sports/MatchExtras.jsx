import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import useAsync from '../../hooks/useAsync';
import { translateTexts } from '../../services/translateService';
import { fixMachine, prepareForMachine, translateCommentaryLine } from '../../utils/commentaryTr';
import VideoPlayer from '../VideoPlayer';
import { TeamLogo, teamHref } from './ui';

const fmtStat = (v, unit) => {
  if (unit === '%') return `%${Math.round(v)}`;
  if (unit === 'ratio') return `%${Math.round(v * 100)}`;
  if (unit === 'xg') return v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v;
};

/** Metin listesini Türkçeye çevirir; önceki çeviriler korunur (canlı anlatımda yeni satırlar eklenir) */
function useTranslated(texts, enabled = true) {
  const known = useRef(new Map());
  const key = `${texts.length}:${texts[texts.length - 1] || ''}`;
  const res = useAsync((signal) => translateTexts(texts, { from: 'en', to: 'tr', signal }), key, { enabled: enabled && texts.length > 0 });
  if (res.data && res.key === key) res.data.forEach((t, i) => texts[i] && known.current.set(texts[i], t));
  return { get: (text) => known.current.get(text) || text, status: res.status };
}

/* ------------------------------------------------------------------ */
/* İstatistikler                                                       */
/* ------------------------------------------------------------------ */

function StatRow({ label, h, a, unit, neutral }) {
  const total = h + a;
  const hp = total ? (h / total) * 100 : 50;
  const emph = (mine, other) => (!neutral && mine > other ? 'text-black dark:text-white' : 'text-gray-500');
  return (
    <div>
      <div className="flex justify-between items-baseline text-sm mb-1 tabular">
        <span className={`font-mono font-bold ${emph(h, a)}`}>{fmtStat(h, unit)}</span>
        <span className="text-xs text-gray-600 dark:text-gray-400 text-center px-2">{label}</span>
        <span className={`font-mono font-bold ${emph(a, h)}`}>{fmtStat(a, unit)}</span>
      </div>
      <div className="flex h-1.5 gap-0.5" aria-hidden="true">
        <div className="flex justify-end flex-1 bg-gray-100 dark:bg-gray-800">
          <div className="h-full bg-black dark:bg-white" style={{ width: `${hp}%` }} />
        </div>
        <div className="flex-1 bg-gray-100 dark:bg-gray-800">
          <div className="h-full bg-accent-500" style={{ width: `${100 - hp}%` }} />
        </div>
      </div>
    </div>
  );
}

/** Topla oynama vitrini + gruplu istatistikler (xG varsa hücum grubunun başında) */
export function StatsPanel({ match, xg }) {
  const groups = useMemo(() => {
    const out = new Map();
    if (xg) out.set('Hücum', [{ key: 'xg', label: 'Gol beklentisi (xG)', unit: 'xg', h: xg.home, a: xg.away }]);
    for (const [key, label, unit, group = 'Diğer', neutral = false] of match.teamStatKeys) {
      const h = match.home.stats[key];
      const a = match.away.stats[key];
      if (!Number.isFinite(h) && !Number.isFinite(a)) continue;
      if (!out.has(group)) out.set(group, []);
      out.get(group).push({ key, label, unit, neutral, h: h || 0, a: a || 0 });
    }
    return [...out.entries()];
  }, [match, xg]);
  const ph = match.home.stats.possessionPct;
  const pa = match.away.stats.possessionPct;
  const hasPossession = Number.isFinite(ph) && Number.isFinite(pa) && ph + pa > 0;

  if (!groups.length && !hasPossession) return <p className="text-sm text-gray-500 font-editorial">İstatistikler maç başladığında burada görünecek.</p>;
  return (
    <div>
      <div className="flex justify-between gap-3 text-xs font-bold text-black dark:text-white mb-3">
        <span className="flex items-center gap-1.5 min-w-0">
          <span className="w-2.5 h-2.5 bg-black dark:bg-white shrink-0" aria-hidden="true" />
          <span className="truncate">{match.home.name}</span>
        </span>
        <span className="flex items-center gap-1.5 min-w-0">
          <span className="truncate">{match.away.name}</span>
          <span className="w-2.5 h-2.5 bg-accent-500 shrink-0" aria-hidden="true" />
        </span>
      </div>
      {hasPossession && (
        <div className="mb-6">
          <div className="flex justify-between items-end mb-1.5">
            <span className="font-mono font-black text-3xl tabular text-black dark:text-white">%{Math.round((ph / (ph + pa)) * 100)}</span>
            <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500 pb-1.5">Topla oynama</span>
            <span className="font-mono font-black text-3xl tabular text-black dark:text-white">%{100 - Math.round((ph / (ph + pa)) * 100)}</span>
          </div>
          <div className="flex h-3 gap-0.5" role="img" aria-label={`Topla oynama: ${match.home.name} %${Math.round(ph)}, ${match.away.name} %${Math.round(pa)}`}>
            <div className="h-full bg-black dark:bg-white rounded-l-sm" style={{ width: `${(ph / (ph + pa)) * 100}%` }} />
            <div className="h-full bg-accent-500 rounded-r-sm flex-1" />
          </div>
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-x-8 gap-y-6">
        {groups.map(([group, rows]) => (
          <section key={group} aria-label={group}>
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-gray-500 border-b border-gray-200 dark:border-dark-border pb-1 mb-3">{group}</h3>
            <div className="space-y-3">
              {rows.map((r) => (
                <StatRow key={r.key} {...r} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Puan durumu kesiti                                                  */
/* ------------------------------------------------------------------ */

export function MiniStandings({ rows, match, leagueId }) {
  const ids = [match.home.id, match.away.id].map(String);
  const idx = ids.map((id) => rows.findIndex((r) => String(r.teamId) === id));
  if (!rows.length || idx.some((i) => i < 0)) return null;
  const keep = new Set();
  idx.forEach((i) => [i - 1, i, i + 1].forEach((j) => j >= 0 && j < rows.length && keep.add(j)));
  const list = [...keep].sort((a, b) => a - b);
  const tableHref = `/spor?${leagueId === 'tur.1' ? '' : `lig=${leagueId}&`}sekme=puan`;
  return (
    <div>
      <table className="w-full text-xs">
        <caption className="sr-only">Puan durumunda iki takımın yeri</caption>
        <thead>
          <tr className="text-[10px] font-bold uppercase tracking-widest text-gray-500 border-b border-gray-200 dark:border-dark-border">
            <th scope="col" className="text-left py-1.5 w-7">
              #
            </th>
            <th scope="col" className="text-left py-1.5">
              Takım
            </th>
            <th scope="col" className="text-right py-1.5 px-1">
              O
            </th>
            <th scope="col" className="text-right py-1.5 px-1">
              AV
            </th>
            <th scope="col" className="text-right py-1.5 pl-1">
              P
            </th>
          </tr>
        </thead>
        <tbody>
          {list.map((i, k) => {
            const r = rows[i];
            const mine = ids.includes(String(r.teamId));
            const gap = k > 0 && i - list[k - 1] > 1;
            return [
              gap && (
                <tr key={`gap-${i}`} aria-hidden="true">
                  <td colSpan={5} className="text-center text-gray-400 leading-none py-0.5">
                    ⋯
                  </td>
                </tr>
              ),
              <tr key={r.teamId} className={`border-b border-gray-100 dark:border-dark-border/60 ${mine ? 'bg-gray-50 dark:bg-white/5 font-bold text-black dark:text-white' : 'text-gray-600 dark:text-gray-400'}`}>
                <td className="py-1.5 font-mono" style={r.zoneColor ? { boxShadow: `inset 3px 0 0 ${r.zoneColor}`, paddingLeft: 7 } : undefined}>
                  {r.rank}
                </td>
                <td className="py-1.5 max-w-0 w-full">
                  <Link to={teamHref(leagueId, r.teamId)} className="flex items-center gap-1.5 min-w-0 hover:underline underline-offset-2">
                    <TeamLogo src={r.logo} name={r.name} size={14} />
                    <span className="truncate">{r.name}</span>
                  </Link>
                </td>
                <td className="py-1.5 px-1 text-right font-mono tabular">{r.played}</td>
                <td className="py-1.5 px-1 text-right font-mono tabular">{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                <td className="py-1.5 pl-1 text-right font-mono tabular font-bold">{r.points}</td>
              </tr>,
            ];
          })}
        </tbody>
      </table>
      <Link to={tableHref} className="inline-block mt-3 text-[10px] font-bold uppercase tracking-widest text-gray-500 hover:text-black dark:hover:text-white">
        Tüm tablo →
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Videolar ve maç raporu                                              */
/* ------------------------------------------------------------------ */

const fmtDuration = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export function MatchVideos({ videos }) {
  const list = useMemo(() => videos.slice(0, 4), [videos]);
  const titles = useMemo(() => list.map((v) => v.title), [list]);
  const tr = useTranslated(titles);
  const [active, setActive] = useState(0);
  const current = list[active] || list[0];
  if (!current) return null;
  return (
    <div>
      <VideoPlayer key={current.id} video={{ src: current.src, hls: current.hls }} poster={current.poster} title={tr.get(current.title)} sourceUrl={current.mp4} />
      <p className="mt-2 text-sm font-semibold text-black dark:text-white">{tr.get(current.title)}</p>
      {list.length > 1 && (
        <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {list.map((v, i) =>
            i === active ? null : (
              <li key={v.id}>
                <button type="button" onClick={() => setActive(i)} className="flex gap-3 w-full text-left group">
                  <span className="relative shrink-0 w-28 aspect-video bg-gray-100 dark:bg-gray-800 overflow-hidden">
                    {v.poster && <img src={v.poster} alt="" loading="lazy" className="w-full h-full object-cover" />}
                    <span className="absolute bottom-0.5 right-0.5 bg-black/80 text-white text-[10px] font-mono px-1">{fmtDuration(v.duration)}</span>
                  </span>
                  <span className="text-xs text-gray-700 dark:text-gray-300 group-hover:underline underline-offset-2 line-clamp-3">{tr.get(v.title)}</span>
                </button>
              </li>
            ),
          )}
        </ul>
      )}
      <p className="mt-3 text-[10px] text-gray-500">Kaynak: ESPN · başlıklar otomatik çevrildi.</p>
    </div>
  );
}

export function MatchReport({ report }) {
  const texts = useMemo(() => [report.headline, report.description].filter(Boolean), [report]);
  const tr = useTranslated(texts);
  return (
    <div>
      <p className="font-serif text-xl md:text-2xl font-bold leading-snug text-black dark:text-white">{tr.get(report.headline)}</p>
      {report.description && <p className="mt-2 font-editorial text-gray-700 dark:text-gray-300 leading-relaxed">{tr.get(report.description)}</p>}
      {report.url && (
        <a href={report.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 mt-3 text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-black dark:hover:text-white">
          Raporun tamamı (ESPN, İngilizce) <ExternalLink size={12} />
        </a>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Anlatım (Türkçe)                                                    */
/* ------------------------------------------------------------------ */

const KEY_TYPES = /^(goal|penalty---|own-goal|yellow-card|red-card|yellow-red-card|substitution|shot-on-target|var)/;
const commentaryIcon = (type) => {
  if (/^goal|^penalty---scored|^own-goal/.test(type)) return '⚽';
  if (/^red-card|^yellow-red-card/.test(type)) return '🟥';
  if (/^yellow-card/.test(type)) return '🟨';
  if (/^substitution/.test(type)) return '🔁';
  if (/^penalty---(missed|saved)/.test(type)) return '❌';
  if (/^shot-on-target/.test(type)) return '🎯';
  if (/^corner/.test(type)) return '🚩';
  return null;
};

export function Commentary({ items }) {
  const [onlyKey, setOnlyKey] = useState(false);
  const [original, setOriginal] = useState(false);
  // Bilinen anlatım kalıpları yerelde çevrilir; yalnızca tanınmayan cümleler makine çevirisine gider
  const rows = useMemo(() => items.map((c) => ({ ...c, local: translateCommentaryLine(c.text) })), [items]);
  const machineTexts = useMemo(() => rows.filter((r) => !r.local).map((r) => prepareForMachine(r.text)), [rows]);
  const tr = useTranslated(machineTexts, !original);
  const list = useMemo(() => [...rows].reverse().filter((c) => !onlyKey || KEY_TYPES.test(c.type)), [rows, onlyKey]);
  const shown = (c) => (original ? c.text : c.local || fixMachine(tr.get(prepareForMachine(c.text))));
  const hasKeyFilter = items.length > 25;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        {hasKeyFilter ? (
          <div className="flex gap-1" role="group" aria-label="Anlatım filtresi">
            <button type="button" className={`chip ${!onlyKey ? 'active' : ''}`} onClick={() => setOnlyKey(false)} aria-pressed={!onlyKey}>
              Tümü
            </button>
            <button type="button" className={`chip ${onlyKey ? 'active' : ''}`} onClick={() => setOnlyKey(true)} aria-pressed={onlyKey}>
              Önemli anlar
            </button>
          </div>
        ) : (
          <span />
        )}
        <button type="button" onClick={() => setOriginal((o) => !o)} className="text-[10px] font-bold uppercase tracking-widest text-gray-500 hover:text-black dark:hover:text-white">
          {original ? 'Türkçe göster' : tr.status === 'loading' && machineTexts.length ? 'Çevriliyor…' : 'Orijinali göster'}
        </button>
      </div>
      <ul className="space-y-2 max-h-[28rem] overflow-y-auto pr-2">
        {list.map((c, i) => {
          const icon = commentaryIcon(c.type);
          const key = /^(goal|penalty---scored|own-goal|red-card|yellow-red-card)/.test(c.type) || /^GOL!/.test(c.local || '');
          return (
            <li key={`${c.minute}-${i}`} className={`flex gap-3 text-sm ${key ? 'py-1.5 px-2 -mx-2 bg-gray-50 dark:bg-white/5' : ''}`}>
              <span className="w-10 shrink-0 font-mono text-xs text-gray-500 pt-0.5">{c.minute}</span>
              <span className="w-4 shrink-0 text-xs pt-0.5" aria-hidden="true">
                {icon}
              </span>
              <span className={key ? 'font-semibold text-black dark:text-white' : 'text-gray-700 dark:text-gray-300'}>{shown(c)}</span>
            </li>
          );
        })}
      </ul>
      {!original && <p className="mt-3 text-[10px] text-gray-500">Anlatım ESPN'den alınır ve Türkçeye çevrilir.</p>}
    </div>
  );
}
