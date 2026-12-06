// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cachedJSON } from '../services/http';

afterEach(() => vi.unstubAllGlobals());

describe('cachedJSON', () => {
  it('aynı URL için tek istek atar; bir çağıranın iptali diğerini etkilemez', async () => {
    let resolveFetch;
    const fetchMock = vi.fn(() => new Promise((r) => { resolveFetch = r; }));
    vi.stubGlobal('fetch', fetchMock);

    const first = new AbortController();
    const p1 = cachedJSON('https://example.test/a', { signal: first.signal });
    const p2 = cachedJSON('https://example.test/a');
    first.abort();
    resolveFetch(new Response(JSON.stringify({ ok: 1 }), { status: 200 }));

    await expect(p1).rejects.toBeTruthy();
    await expect(p2).resolves.toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('hata alan isteği önbellekten siler, sonraki çağrı yeniden dener', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('x', { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: 2 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(cachedJSON('https://example.test/b')).rejects.toThrow('HTTP 500');
    await expect(cachedJSON('https://example.test/b')).resolves.toEqual({ ok: 2 });
  });
});

describe('fetchJSON okuyucu vekil yedeği', () => {
  it('doğrudan istek engellenince vekile geçer ve alan adını oturum boyunca vekilden çeker', async () => {
    const { fetchJSON, READER_PROXY, isProxied } = await import('../services/http');
    const calls = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        calls.push(String(url));
        if (String(url).startsWith(READER_PROXY)) return new Response(JSON.stringify({ via: 'proxy' }), { status: 200 });
        throw new TypeError('Failed to fetch'); // CORS / reklam engelleyici
      })
    );
    await expect(fetchJSON('https://blocked.example/a', { proxyFallback: true, retries: 2 })).resolves.toEqual({ via: 'proxy' });
    expect(calls).toEqual(['https://blocked.example/a', `${READER_PROXY}https://blocked.example/a`]); // tekrar denemeden vekile
    expect(isProxied('blocked.example')).toBe(true);
    await fetchJSON('https://blocked.example/b', { proxyFallback: true });
    expect(calls.at(-1)).toBe(`${READER_PROXY}https://blocked.example/b`); // doğrudan deneme yok
  });

  it('proxyFallback kapalıysa hata aynen döner', async () => {
    const { fetchJSON } = await import('../services/http');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(fetchJSON('https://other.example/x')).rejects.toThrow('Failed to fetch');
  });
});
