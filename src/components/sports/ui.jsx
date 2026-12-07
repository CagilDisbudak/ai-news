/* eslint-disable react-refresh/only-export-components */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';

export const POSITION_TR = { G: 'Kaleci', D: 'Defans', M: 'Orta Saha', F: 'Forvet' };
export const teamHref = (leagueId, teamId) => `/spor/takim/${leagueId}/${teamId}`;
export const playerHref = (leagueId, athleteId) => `/spor/oyuncu/${leagueId}/${athleteId}`;
export const matchHref = (leagueId, eventId) => `/spor/mac/${leagueId}/${eventId}`;
export const pct = (p, digits = 0) => {
  if (p == null) return '—';
  if (digits === 0 && p > 0 && p < 0.005) return '<%1';
  if (digits === 0 && p > 0.995) return '>%99'; // simülasyon kesinlik kanıtlamaz: %100 yazma
  return `%${(p * 100).toFixed(digits)}`;
};

/** className ile duyarlı boyut verilebilir (ör. "!w-16 !h-16 md:!w-20 md:!h-20") */
export function TeamLogo({ src, name, size = 28, className = '' }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full bg-gray-200 dark:bg-gray-700 text-[10px] font-bold text-gray-600 dark:text-gray-300 shrink-0 ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        {name?.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className={`object-contain shrink-0 ${className}`}
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}

/** fallbackLogo: fotoğraf yoksa baş harfler yerine takım logosu (tablolarda daha okunur) */
export function PlayerAvatar({ src, name, size = 36, fallbackLogo }) {
  const [failed, setFailed] = useState(false);
  if ((!src || failed) && fallbackLogo) {
    return (
      <span className="inline-flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800 shrink-0" style={{ width: size, height: size }} aria-hidden="true">
        <TeamLogo src={fallbackLogo} name={name} size={Math.round(size * 0.62)} />
      </span>
    );
  }
  const initials = (name || '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  if (!src || failed) {
    return (
      <span
        className="inline-flex items-center justify-center rounded-full bg-gray-200 dark:bg-gray-700 font-bold text-gray-600 dark:text-gray-300 shrink-0"
        style={{ width: size, height: size, fontSize: size * 0.34 }}
        aria-hidden="true"
      >
        {initials}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      className="rounded-full object-cover object-top bg-gray-100 dark:bg-gray-800 shrink-0"
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}

export function FormDots({ form }) {
  if (!form) return null;
  return (
    <span className="flex gap-0.5" aria-label={`Son maçlar: ${form}`}>
      {form
        .slice(-5)
        .split('')
        .map((c, i) => (
          <span
            key={i}
            title={c === 'W' ? 'Galibiyet' : c === 'D' ? 'Beraberlik' : 'Mağlubiyet'}
            className={`w-1.5 h-1.5 rounded-full ${c === 'W' ? 'bg-green-500' : c === 'D' ? 'bg-gray-400' : c === 'L' ? 'bg-red-500' : 'bg-gray-300'}`}
          />
        ))}
    </span>
  );
}

export function TeamLink({ leagueId, team, size = 18, className = '' }) {
  if (!team?.id) return <span className={className}>{team?.name || '—'}</span>;
  return (
    <Link to={teamHref(leagueId, team.id)} className={`relative z-10 inline-flex items-center gap-2 min-w-0 hover:underline underline-offset-2 ${className}`}>
      <TeamLogo src={team.logo} name={team.name} size={size} />
      <span className="truncate">{team.name}</span>
    </Link>
  );
}

/** Galibiyet / beraberlik / mağlubiyet olasılık çubuğu */
export function OutcomeBar({ home, draw, labels, compact = false }) {
  const h = Math.round(home * 100);
  const d = Math.round(draw * 100);
  const a = 100 - h - d; // yuvarlama sonrası toplam 100 olsun
  return (
    <div>
      <div className={`flex w-full overflow-hidden border border-gray-300 dark:border-gray-700 font-black text-white ${compact ? 'h-5 text-[9px]' : 'h-7 text-[10px]'}`}>
        <div style={{ width: `${h}%` }} className="bg-black dark:bg-white dark:text-black flex items-center justify-center">{h >= 12 && `%${h}`}</div>
        <div style={{ width: `${d}%` }} className="bg-gray-400 dark:bg-gray-600 flex items-center justify-center">{d >= 12 && `%${d}`}</div>
        <div style={{ width: `${a}%` }} className="bg-hl text-ink flex items-center justify-center">{a >= 12 && `%${a}`}</div>
      </div>
      {labels && (
        <div className="flex justify-between text-[10px] font-mono text-gray-500 mt-1 gap-2">
          <span className="truncate">{labels[0]}</span>
          <span>Beraberlik</span>
          <span className="truncate text-right">{labels[1]}</span>
        </div>
      )}
    </div>
  );
}

/** Yüzde için yatay mini çubuk */
export function MiniBar({ value, tone = 'black' }) {
  const color = tone === 'red' ? 'bg-accent-500' : tone === 'green' ? 'bg-green-600' : 'bg-black dark:bg-white';
  return (
    <span className="inline-flex items-center gap-1.5 justify-end w-full">
      <span className="font-mono tabular text-[11px]">{pct(value)}</span>
      <span className="hidden sm:block w-12 h-1.5 bg-gray-200 dark:bg-gray-800 overflow-hidden">
        <span className={`block h-full ${color}`} style={{ width: `${Math.min(100, value * 100)}%` }} />
      </span>
    </span>
  );
}

export function StatTile({ label, value, sub }) {
  return (
    <div className="border border-gray-200 dark:border-dark-border p-3 text-center">
      <dt className="text-[10px] font-bold uppercase tracking-widest text-gray-500">{label}</dt>
      <dd className="font-serif font-bold text-2xl text-black dark:text-white tabular mt-1">{value}</dd>
      {sub && <dd className="text-[10px] font-mono text-gray-500 mt-0.5">{sub}</dd>}
    </div>
  );
}

export function LoadError({ onRetry, message = 'Veri şu an alınamadı.' }) {
  return (
    <div className="panel p-8 text-center">
      <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">{message}</p>
      {onRetry && (
        <button type="button" className="btn-outline" onClick={onRetry}>
          <RefreshCw size={13} /> Tekrar dene
        </button>
      )}
    </div>
  );
}

export function SkeletonRows({ count = 8, height = 'h-8' }) {
  return (
    <div className="space-y-2" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`skeleton ${height}`} />
      ))}
    </div>
  );
}
