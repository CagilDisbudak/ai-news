import { fetchJSON } from './http';
import { readJSON, writeJSON } from '../utils/storage';

export const DEFAULT_LOCATION = { lat: 41.0082, lon: 28.9784, city: 'İstanbul' };
const CACHE_KEY = 'ai-news:weather:v2';
const CACHE_TTL = 30 * 60 * 1000;

// WMO hava durumu kodları -> Türkçe açıklama + ikon anahtarı
export const WMO = {
  0: ['Açık', 'clear'],
  1: ['Çoğunlukla açık', 'clear'],
  2: ['Parçalı bulutlu', 'partly'],
  3: ['Kapalı', 'cloudy'],
  45: ['Sisli', 'fog'],
  48: ['Kırağılı sis', 'fog'],
  51: ['Hafif çisenti', 'drizzle'],
  53: ['Çisenti', 'drizzle'],
  55: ['Yoğun çisenti', 'drizzle'],
  56: ['Donan çisenti', 'drizzle'],
  57: ['Donan çisenti', 'drizzle'],
  61: ['Hafif yağmur', 'rain'],
  63: ['Yağmurlu', 'rain'],
  65: ['Şiddetli yağmur', 'rain'],
  66: ['Donan yağmur', 'rain'],
  67: ['Donan yağmur', 'rain'],
  71: ['Hafif kar', 'snow'],
  73: ['Karlı', 'snow'],
  75: ['Yoğun kar', 'snow'],
  77: ['Kar taneleri', 'snow'],
  80: ['Sağanak', 'rain'],
  81: ['Kuvvetli sağanak', 'rain'],
  82: ['Şiddetli sağanak', 'rain'],
  85: ['Kar sağanağı', 'snow'],
  86: ['Yoğun kar sağanağı', 'snow'],
  95: ['Gök gürültülü fırtına', 'storm'],
  96: ['Dolu ile fırtına', 'storm'],
  99: ['Şiddetli dolu fırtınası', 'storm'],
};

async function reverseGeocode(lat, lon) {
  try {
    const data = await fetchJSON(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=tr`,
      { timeout: 6000 }
    );
    return data.city || data.locality || data.principalSubdivision || 'Konumunuz';
  } catch {
    return 'Konumunuz';
  }
}

export async function fetchWeather({ lat, lon, city }) {
  const data = await fetchJSON(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day' +
      '&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto',
    { timeout: 8000, retries: 1 }
  );
  const cur = data?.current;
  if (!cur) throw new Error('Hava durumu alınamadı');
  const [desc, icon] = WMO[cur.weather_code] || ['—', 'cloudy'];
  return {
    lat,
    lon,
    city: city || (await reverseGeocode(lat, lon)),
    temp: Math.round(cur.temperature_2m),
    feelsLike: Math.round(cur.apparent_temperature),
    humidity: cur.relative_humidity_2m,
    wind: Math.round(cur.wind_speed_10m),
    isDay: cur.is_day === 1,
    max: Math.round(data.daily?.temperature_2m_max?.[0]),
    min: Math.round(data.daily?.temperature_2m_min?.[0]),
    desc,
    icon,
    fetchedAt: Date.now(),
  };
}

/** Günlük tahmin (bugün + sonraki günler): sohbet asistanının "yarın yağmur var mı?" sorusu için */
export async function fetchForecast({ lat, lon, city }, days = 4) {
  const data = await fetchJSON(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max&forecast_days=${days}&timezone=auto`,
    { timeout: 8000, retries: 1 }
  );
  const d = data?.daily;
  if (!d?.time?.length) throw new Error('Tahmin alınamadı');
  return {
    city,
    days: d.time.map((date, i) => ({
      date,
      desc: (WMO[d.weather_code[i]] || ['—'])[0],
      code: d.weather_code[i],
      max: Math.round(d.temperature_2m_max[i]),
      min: Math.round(d.temperature_2m_min[i]),
      rainChance: d.precipitation_probability_max?.[i] ?? null,
      rain: d.precipitation_sum?.[i] ?? null,
      wind: Math.round(d.wind_speed_10m_max?.[i] ?? 0),
    })),
  };
}

export function readWeatherCache() {
  const cached = readJSON(CACHE_KEY);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) return cached;
  return null;
}

export function writeWeatherCache(weather) {
  writeJSON(CACHE_KEY, weather);
}

/** Konum izni zaten verilmişse true; kullanıcıya izin penceresi açmaz. */
export async function hasGeoPermission() {
  try {
    if (!navigator.permissions?.query) return false;
    const status = await navigator.permissions.query({ name: 'geolocation' });
    return status.state === 'granted';
  } catch {
    return false;
  }
}

export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Konum desteklenmiyor'));
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      reject,
      { timeout: 10000, maximumAge: 30 * 60 * 1000 }
    );
  });
}
