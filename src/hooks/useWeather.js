import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_LOCATION,
  fetchWeather,
  getPosition,
  hasGeoPermission,
  readWeatherCache,
  writeWeatherCache,
} from '../services/weatherService';

// Aynı anda birden fazla bileşen isterse tek istek atılır
let shared = null;

export default function useWeather() {
  const [weather, setWeather] = useState(() => readWeatherCache());
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (weather) return undefined;
    let cancelled = false;
    shared ||= (async () => {
      // Konum izni önceden verilmişse kullan; yoksa izin penceresi açma, İstanbul göster
      let location = DEFAULT_LOCATION;
      if (await hasGeoPermission()) {
        try {
          location = { ...(await getPosition()), city: null };
        } catch {
          /* varsayılan konum */
        }
      }
      const data = await fetchWeather(location);
      writeWeatherCache(data);
      return data;
    })().finally(() => {
      setTimeout(() => {
        shared = null;
      }, 1000);
    });

    shared.then((data) => !cancelled && setWeather(data)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [weather]);

  // Uzun süre açık kalan sekmelerde 30 dakikada bir sessizce yenile
  useEffect(() => {
    const id = setInterval(async () => {
      if (document.visibilityState !== 'visible' || !weather?.lat) return;
      try {
        const data = await fetchWeather({ lat: weather.lat, lon: weather.lon, city: weather.city });
        writeWeatherCache(data);
        setWeather(data);
      } catch {
        /* mevcut veri kalır */
      }
    }, 30 * 60 * 1000);
    return () => clearInterval(id);
  }, [weather]);

  /** Kullanıcı tıklayınca konum izni ister. */
  const useMyLocation = useCallback(async () => {
    setLocating(true);
    try {
      const pos = await getPosition();
      const data = await fetchWeather({ ...pos, city: null });
      writeWeatherCache(data);
      setWeather(data);
    } catch {
      /* izin reddedildi: mevcut veri kalır */
    } finally {
      setLocating(false);
    }
  }, []);

  return { weather, locating, useMyLocation };
}
