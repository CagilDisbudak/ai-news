import { useMemo, useState } from 'react';
import MatchCard from './MatchCard';
import { LoadError } from './ui';
import useAsync from '../../hooks/useAsync';
import { fetchLeagueSeason, seasonLabel } from '../../services/sportsService';
import { groupSeasonEvents, teamRecord } from '../../utils/seasonMatches';

const ALL = '__all';
const dayHeading = (t) => new Date(t).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Varsayılan sekme: bu sezonda sıradaki maçın grubu, geçmiş sezonda son grup (sezon finali) */
function defaultGroupKey(groups, isCurrent) {
  if (!groups.length) return null;
  if (isCurrent) {
    const cutoff = Date.now() - 3 * 3600_000;
    const next = groups.find((g) => g.events.some((e) => e.state !== 'post' && e.date > cutoff));
    if (next) return next.key;
  }
  return groups[groups.length - 1].key;
}

function DayList({ events, onPredict, estimate }) {
  const days = [];
  for (const e of events) {
    const label = dayHeading(e.date);
    if (days[days.length - 1]?.label !== label) days.push({ label, events: [] });
    days[days.length - 1].events.push(e);
  }
  return (
    <div className="space-y-6">
      {days.map((d) => (
        <section key={d.label}>
          <h3 className="kicker !text-[11px] text-gray-600 dark:text-gray-400 mb-2.5">{d.label}</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            {d.events.map((m) => (
              <MatchCard key={m.id} match={m} onPredict={onPredict} estimate={estimate} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function SeasonMatches({ league, season, isCurrent, onPredict, estimate }) {
  const { status, data, reload } = useAsync((signal) => fetchLeagueSeason(league.id, season, { signal }), `${league.id}:${season}`);
  const events = useMemo(() => data || [], [data]);
  const byStage = !league.domestic;
  const teams = useMemo(() => {
    const map = new Map();
    for (const e of events) for (const t of [e.home, e.away]) if (t?.id && !map.has(String(t.id))) map.set(String(t.id), t.name);
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  }, [events]);

  // Seçimler sezona/lige bağlı: anahtar değişince sıfırlanır
  const scope = `${league.id}:${season}`;
  const [picked, setPicked] = useState({ scope, group: null, team: '' });
  const current = picked.scope === scope ? picked : { scope, group: null, team: '' };
  const teamId = teams.some((t) => t.id === current.team) ? current.team : '';

  // Takım seçiliyse sekmeler o takımın maçlarından kurulur: ay ay gezilir, "Tüm sezon" ayrıca seçilebilir
  const scoped = useMemo(
    () => (teamId ? events.filter((e) => String(e.home?.id) === teamId || String(e.away?.id) === teamId) : events),
    [events, teamId]
  );
  const groups = useMemo(() => groupSeasonEvents(scoped, byStage), [scoped, byStage]);
  const groupKey =
    (teamId && current.group === ALL) || groups.some((g) => g.key === current.group) ? current.group : defaultGroupKey(groups, isCurrent);
  const visible = useMemo(
    () => (groupKey === ALL ? scoped : groups.find((g) => g.key === groupKey)?.events || []),
    [scoped, groups, groupKey]
  );
  const record = useMemo(() => (teamId ? teamRecord(events, teamId) : null), [events, teamId]);

  if (status === 'loading') {
    return (
      <div className="grid sm:grid-cols-2 gap-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton h-32" />
        ))}
      </div>
    );
  }
  if (status === 'error') return <LoadError onRetry={reload} message="Sezon maçları şu an alınamadı." />;
  if (!events.length) {
    return (
      <div className="panel p-10 text-center">
        <p className="font-serif text-lg font-bold text-black dark:text-white mb-1">
          {seasonLabel(season)} sezonu için {league.name} maçı bulunamadı
        </p>
        <p className="text-sm text-gray-500 font-editorial">Başka bir sezon seçebilirsiniz.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-5">
        <label htmlFor="season-team" className="kicker !text-[11px] text-gray-600 dark:text-gray-400 shrink-0">
          Takım
        </label>
        <select
          id="season-team"
          value={teamId}
          onChange={(e) => setPicked({ scope, group: groupKey, team: e.target.value })}
          className="input !min-h-[40px] text-sm font-bold sm:!w-64"
        >
          <option value="">Tüm takımlar</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <span className="text-[11px] font-mono text-gray-500 sm:ml-auto">
          {seasonLabel(season)} · {events.length} maç
        </span>
      </div>

      {record && (
        <div className="panel p-4 mb-4 flex flex-wrap items-baseline gap-x-6 gap-y-2" aria-live="polite">
          <span className="font-serif font-extrabold text-xl text-black dark:text-white">{teams.find((t) => t.id === teamId)?.name}</span>
          <span className="cond font-bold text-[15px] tabular text-gray-700 dark:text-gray-300">
            {record.played} maç · {record.won}G {record.drawn}B {record.lost}M · {record.gf}–{record.ga}
          </span>
          <button type="button" onClick={() => setPicked({ scope, group: groupKey, team: '' })} className="text-xs font-bold underline underline-offset-4 text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white sm:ml-auto">
            Filtreyi kaldır
          </button>
        </div>
      )}
      <nav aria-label={byStage ? 'Turlar' : 'Aylar'} className="flex gap-2 overflow-x-auto no-scrollbar sm:flex-wrap sm:overflow-visible pb-2 mb-6">
        {teamId && (
          <button
            type="button"
            onClick={() => setPicked({ scope, group: ALL, team: teamId })}
            aria-pressed={groupKey === ALL}
            className={`chip !text-[12px] ${groupKey === ALL ? 'active' : ''}`}
          >
            Tüm sezon
            <span className="opacity-60 font-mono">{scoped.length}</span>
          </button>
        )}
        {groups.map((g) => (
          <button
            key={g.key}
            type="button"
            onClick={() => setPicked({ scope, group: g.key, team: teamId })}
            aria-pressed={g.key === groupKey}
            className={`chip !text-[12px] ${g.key === groupKey ? 'active' : ''}`}
          >
            {g.label}
            <span className="opacity-60 font-mono">{g.events.length}</span>
          </button>
        ))}
      </nav>

      <DayList events={visible} onPredict={onPredict} estimate={estimate} />
    </div>
  );
}
