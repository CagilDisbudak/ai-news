import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, MapPin, Moon, Sun } from 'lucide-react';
import useWeather from '../hooks/useWeather';

const ICONS = {
  clear: [Sun, Moon],
  partly: [CloudSun, CloudMoon],
  cloudy: [Cloud, Cloud],
  fog: [CloudFog, CloudFog],
  drizzle: [CloudDrizzle, CloudDrizzle],
  rain: [CloudRain, CloudRain],
  snow: [CloudSnow, CloudSnow],
  storm: [CloudLightning, CloudLightning],
};

export default function WeatherWidget({ showDetails = false }) {
  const { weather, locating, useMyLocation } = useWeather();

  if (!weather) {
    return <div className="h-4 w-28 skeleton" aria-hidden="true" />;
  }

  const [DayIcon, NightIcon] = ICONS[weather.icon] || ICONS.cloudy;
  const Icon = weather.isDay ? DayIcon : NightIcon;
  const tooltip = `${weather.city}: ${weather.desc}, ${weather.temp}°C (hissedilen ${weather.feelsLike}°C) · En yüksek ${weather.max}° / en düşük ${weather.min}° · Rüzgâr ${weather.wind} km/s · Nem %${weather.humidity}`;

  return (
    <div className={`flex items-center gap-x-2 gap-y-1 text-xs font-mono text-black dark:text-white ${showDetails ? 'flex-wrap' : ''}`} title={tooltip}>
      <button
        type="button"
        onClick={useMyLocation}
        disabled={locating}
        className="flex items-center gap-1 hover:underline underline-offset-2 disabled:opacity-50"
        aria-label={`Hava durumu: ${weather.city}. Konumumu kullan`}
        title="Konumumu kullan"
      >
        <MapPin size={12} className={`opacity-60 ${locating ? 'animate-pulse' : ''}`} />
        <span className="font-bold">{weather.city}</span>
      </button>
      <Icon size={15} aria-hidden="true" />
      <span className="tabular">{weather.temp}°C</span>
      <span className={`${showDetails ? 'inline' : 'hidden lg:inline'} opacity-60 whitespace-nowrap`}>{weather.desc}</span>
      {showDetails && (
        <span className="opacity-60 tabular">
          · {weather.max}°/{weather.min}°
        </span>
      )}
    </div>
  );
}
