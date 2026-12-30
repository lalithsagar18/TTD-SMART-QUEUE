/** The weather on the hill, so pilgrims climbing on foot can come ready. Left out when it cannot be had. */
import { useEffect, useState } from 'react';
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, Sun, Umbrella } from 'lucide-react';
import { api } from '../lib/api';
import { useT, type Key } from '../lib/i18n';

export interface Weather {
  temp: number;
  humidity: number;
  rain: number;
  wind: number;
  code: number;
  hours: { at: string; temp: number; rainChance: number; code: number }[];
}

let kept: { at: number; data: Weather } | null = null;

export function useWeather() {
  const [data, setData] = useState<Weather | null>(kept?.data ?? null);
  useEffect(() => {
    if (kept && Date.now() - kept.at < 15 * 60_000) return;
    let alive = true;
    api<Weather>('GET', '/weather')
      .then((weather) => {
        kept = { at: Date.now(), data: weather };
        if (alive) setData(weather);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return data;
}

/** The meaning of the weather codes Open-Meteo uses (from the World Meteorological Organization). */
export function sky(code: number): { key: Key; Icon: typeof Sun } {
  if (code === 0) return { key: 'w_clear', Icon: Sun };
  if (code <= 2) return { key: 'w_partly', Icon: CloudSun };
  if (code === 3) return { key: 'w_cloudy', Icon: Cloud };
  if (code <= 48) return { key: 'w_fog', Icon: CloudFog };
  if (code <= 57) return { key: 'w_drizzle', Icon: CloudDrizzle };
  if (code >= 95) return { key: 'w_storm', Icon: CloudLightning };
  return { key: 'w_rain', Icon: CloudRain };
}

/** What to carry, judged from the next six hours. */
export function advice(w: Weather): Key {
  const soon = w.hours.slice(0, 6);
  if (w.rain > 0 || soon.some((h) => h.rainChance >= 50 || (h.code >= 61 && h.code <= 99))) return 'w_umbrella';
  return Math.max(w.temp, ...soon.map((h) => h.temp)) >= 30 ? 'w_water' : 'w_fine';
}

export function WeatherLine({ className = '' }: { className?: string }) {
  const { t } = useT();
  const weather = useWeather();
  if (!weather) return null;
  const { key, Icon } = sky(weather.code);
  const tip = advice(weather);
  return (
    <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-sm ${className}`}>
      <Icon className="h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
      <span className="font-semibold">{t('w_now', { n: Math.round(weather.temp), sky: t(key) })}</span>
      <span className="flex items-center gap-1.5 text-muted">
        {tip === 'w_umbrella' && <Umbrella className="h-4 w-4" aria-hidden="true" />}
        {t(tip)}
      </span>
      <a className="text-xs text-muted underline decoration-line underline-offset-2" href="https://open-meteo.com/" target="_blank" rel="noreferrer">
        Open-Meteo
      </a>
    </p>
  );
}
