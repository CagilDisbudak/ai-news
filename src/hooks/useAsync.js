import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Asenkron veri yükleme: `key` değişince yeniden yükler, eski isteği iptal eder.
 * Anahtar değişince eski veri temizlenir (başka takıma geçince öncekinin verisi görünmesin).
 */
export default function useAsync(loader, key, { enabled = true } = {}) {
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState({ status: enabled ? 'loading' : 'idle', data: null, error: null, key });

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    setState((s) => ({ status: 'loading', data: s.key === key ? s.data : null, error: null, key }));
    loaderRef
      .current(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ status: 'ready', data, error: null, key });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setState({ status: 'error', data: null, error, key });
      });
    return () => controller.abort();
  }, [key, nonce, enabled]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, reload };
}
