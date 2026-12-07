import { stageLabel } from '../services/sportsService';

const monthKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const monthLabel = (t) => new Date(t).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });

/**
 * Maçları sekmelere böler: ligde aylar, kupalarda turlar (Lig aşaması, Son 16, Final...).
 * Sıra kronolojiktir; her grup ilk maçının tarihine göre dizilir.
 */
export function groupSeasonEvents(events, byStage) {
  const groups = new Map();
  for (const e of events) {
    const key = byStage ? e.stage || 'diğer' : monthKey(e.date);
    if (!groups.has(key)) groups.set(key, { key, label: byStage ? stageLabel(e.stage) || 'Diğer' : monthLabel(e.date), events: [] });
    groups.get(key).events.push(e);
  }
  return [...groups.values()];
}

/** Takımın sezon özeti: oynanan, G/B/M, attığı/yediği */
export function teamRecord(events, teamId) {
  const id = String(teamId);
  const rec = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 };
  for (const e of events) {
    if (e.state !== 'post' || e.home?.score == null || e.away?.score == null) continue;
    const home = String(e.home.id) === id;
    if (!home && String(e.away.id) !== id) continue;
    const own = Number(home ? e.home.score : e.away.score);
    const opp = Number(home ? e.away.score : e.home.score);
    if (!Number.isFinite(own) || !Number.isFinite(opp)) continue;
    rec.played++;
    rec.gf += own;
    rec.ga += opp;
    if (own > opp) rec.won++;
    else if (own < opp) rec.lost++;
    else rec.drawn++;
  }
  return rec;
}
