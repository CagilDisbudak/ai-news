import { useEffect, useRef } from 'react';
import useAsync from './useAsync';
import { isProxied } from '../services/http';
import { fetchMatchPlays } from '../services/sportsService';

/**
 * Maçın konumlu olayları (ısı haritası, momentum, xG). Canlı maçta düzenli
 * yenilenir; geçici bir hata eldeki veriyi silmez (son başarılı yanıt tutulur).
 */
export default function useMatchPlays(match, { enabled = true } = {}) {
  const live = match?.state === 'in';
  const on = enabled && Boolean(match) && match.state !== 'pre';
  const res = useAsync((signal) => fetchMatchPlays(match.leagueId, match.id, { signal, live }), `${match?.leagueId}:${match?.id}`, { enabled: on });
  const lastGood = useRef(null);
  if (res.data) lastGood.current = res.data;
  const { reload } = res;
  useEffect(() => {
    if (!live || !on) return undefined;
    const id = setInterval(reload, isProxied('sports.core.api.espn.com') ? 90_000 : 45_000);
    return () => clearInterval(id);
  }, [live, on, reload]);
  return { ...res, data: res.data || lastGood.current };
}
