import { useMemo } from 'react';
import useAsync from './useAsync';
import { fetchPreviousStandings, fetchSeasonResults } from '../services/sportsService';
import { blendPriors, fitRatings, priorsFromStandings, rollingBacktest } from '../utils/ratingModel';

/**
 * Lig tahmin modeli: bu sezonun maç sonuçları + önceki iki sezonun puan
 * durumundan önsel → zaman ağırlıklı Dixon-Coles takım güçleri.
 * Önceki sezon verisi alınamazsa model önselsiz çalışır.
 */
export default function useLeagueModel(leagueId, { rows = [], enabled = true } = {}) {
  const results = useAsync((signal) => fetchSeasonResults(leagueId, { signal }), `${leagueId}:results`, { enabled });
  const previous = useAsync((signal) => fetchPreviousStandings(leagueId, { signal }), `${leagueId}:prev`, { enabled });
  const teamKey = rows.map((r) => r.teamId).join(',');

  const priors = useMemo(() => {
    if (previous.status !== 'ready' || !previous.data) return {};
    const [last, before] = previous.data;
    return blendPriors(priorsFromStandings(last), priorsFromStandings(before));
  }, [previous.status, previous.data]);

  const settled = results.status !== 'loading' && previous.status !== 'loading';
  const ratings = useMemo(() => {
    if (!settled || !results.data?.length) return null;
    return fitRatings(results.data, { priors, teamIds: teamKey ? teamKey.split(',') : [] });
  }, [settled, results.data, priors, teamKey]);

  const backtest = useMemo(() => (ratings && results.data ? rollingBacktest(results.data, { priors }) : null), [ratings, results.data, priors]);

  return {
    status: !enabled ? 'idle' : !settled ? 'loading' : ratings ? 'ready' : 'error',
    ratings,
    priors,
    results: results.data || [],
    backtest,
    reload: results.reload,
  };
}
