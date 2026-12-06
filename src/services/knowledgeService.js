/**
 * Genel bilgi ve deprem verisi (anahtarsız, CORS açık kaynaklar):
 * - Türkçe Vikipedi arama + sayfa özeti
 * - USGS deprem kataloğu (Türkiye ve çevresi, M2.5+)
 */
import { cachedJSON } from './http';

const WIKI = 'https://tr.wikipedia.org';

/**
 * Sorguya en uygun Vikipedi maddesinin kısa özeti.
 * @returns {Promise<{title:string, extract:string, url:string, description?:string} | null>}
 */
export async function searchWikipedia(query, { signal } = {}) {
  const q = query.trim();
  if (!q) return null;
  const search = await cachedJSON(
    `${WIKI}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=3&format=json&origin=*`,
    { signal, ttl: 60 * 60_000, timeout: 8000 },
  );
  const hits = (search?.query?.search || []).filter((r) => !/\(anlam ayrımı\)/i.test(r.title));
  // Başlığı sorguyla birebir aynı olan madde önce ("Türkiye" → "Türkiye", "Türkiye Kupası" değil)
  const norm = (t) => t.toLocaleLowerCase('tr-TR').trim();
  const hit = hits.find((r) => norm(r.title) === norm(q)) || hits[0];
  if (!hit) return null;
  const page = await cachedJSON(`${WIKI}/api/rest_v1/page/summary/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`, {
    signal,
    ttl: 60 * 60_000,
    timeout: 8000,
  });
  if (!page?.extract || page.type === 'disambiguation') return null;
  return {
    title: page.title,
    extract: page.extract,
    description: page.description || '',
    url: page.content_urls?.desktop?.page || `${WIKI}/wiki/${encodeURIComponent(hit.title)}`,
  };
}

const DIRECTIONS = {
  N: 'kuzeyi',
  NNE: 'kuzey-kuzeydoğusu',
  NE: 'kuzeydoğusu',
  ENE: 'doğu-kuzeydoğusu',
  E: 'doğusu',
  ESE: 'doğu-güneydoğusu',
  SE: 'güneydoğusu',
  SSE: 'güney-güneydoğusu',
  S: 'güneyi',
  SSW: 'güney-güneybatısı',
  SW: 'güneybatısı',
  WSW: 'batı-güneybatısı',
  W: 'batısı',
  WNW: 'batı-kuzeybatısı',
  NW: 'kuzeybatısı',
  NNW: 'kuzey-kuzeybatısı',
};
const COUNTRY_TR = { Turkey: 'Türkiye', Türkiye: 'Türkiye', Greece: 'Yunanistan', Iran: 'İran', Syria: 'Suriye', Georgia: 'Gürcistan', Armenia: 'Ermenistan', Bulgaria: 'Bulgaristan', Cyprus: 'Kıbrıs' };

/** "8 km SW of Sındırgı, Turkey" → "Sındırgı'nın 8 km güneybatısı (Türkiye)" */
export function placeTr(place = '') {
  const m = place.match(/^(\d+)\s*km\s+([NSEW]{1,3})\s+of\s+(.+?)(?:,\s*(.+))?$/);
  if (m) {
    const country = COUNTRY_TR[m[4]] || m[4];
    return `${m[3]}, ${m[1]} km ${DIRECTIONS[m[2]] || m[2]}${country ? ` (${country})` : ''}`;
  }
  return place.replace(/,\s*(\w+)$/, (_, c) => `, ${COUNTRY_TR[c] || c}`);
}

/** Türkiye ve çevresindeki son depremler (USGS, en yeni önce) */
export async function fetchEarthquakes({ minMagnitude = 2.5, limit = 8, signal } = {}) {
  const url =
    'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&orderby=time' +
    `&minlatitude=35.5&maxlatitude=42.5&minlongitude=25.5&maxlongitude=45&minmagnitude=${minMagnitude}&limit=${limit}`;
  const data = await cachedJSON(url, { signal, ttl: 3 * 60_000, timeout: 10000 });
  return (data?.features || []).map((f) => ({
    id: f.id,
    magnitude: f.properties.mag,
    place: placeTr(f.properties.place || ''),
    time: f.properties.time,
    depth: f.geometry?.coordinates?.[2] ?? null,
    url: f.properties.url,
  }));
}
