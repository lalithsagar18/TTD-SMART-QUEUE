/**
 * The queue drawn as a river of people. Each dot slows where a station is
 * stretched, so dots bunch up exactly where the crowd does.
 */
import { useEffect, useRef } from 'react';
import { useT, type Key } from '../lib/i18n';
import { clamp, stations } from '../lib/sim';
import { useDB, useNow, usePrefs } from '../lib/store';
import type { ZoneId } from '../lib/types';

export const stressColour = (s: number) => (s > 0.85 ? 'text-kumkum' : s > 0.6 ? 'text-gold' : 'text-tulasi');

export function LiveRiver({ picked, onPick }: { picked: ZoneId; onPick: (z: ZoneId) => void }) {
  const { t } = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const settings = useDB((d) => d.settings);
  const { theme } = usePrefs();
  const list = stations(useNow(2500), settings);
  const live = useRef(list);
  live.current = list;

  useEffect(() => {
    const el = canvas.current!;
    const g = el.getContext('2d')!;
    const css = getComputedStyle(document.documentElement);
    const rgb = (name: string, a = 1) => `rgb(${css.getPropertyValue(name).trim()} / ${a})`;
    const colours = { low: rgb('--green'), mid: rgb('--gold-fill'), high: rgb('--red'), bed: rgb('--raised', 0.85) };
    const dots = Array.from({ length: 520 }, () => ({ x: Math.random(), y: Math.random() - 0.5, v: 0.55 + Math.random() * 0.9, shown: [...'1234567'] }));
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let last = performance.now();

    const stressAt = (x: number) => {
      const s = live.current;
      const f = x * s.length - 0.5;
      const i = clamp(Math.floor(f), 0, s.length - 1);
      const j = Math.min(i + 1, s.length - 1);
      const k = clamp(f - i, 0, 1);
      return s[i].stress * (1 - k) + s[j].stress * k;
    };
    const halfWidth = (x: number, h: number) => h * (0.1 + Math.min(stressAt(x), 1.15) * 0.3);

    const draw = (time: number) => {
      const dt = Math.min(50, time - last) / 1000;
      last = time;
      const w = el.clientWidth;
      const h = el.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);

      g.beginPath();
      for (let i = 0; i <= 60; i++) g.lineTo((i / 60) * w, h / 2 - halfWidth(i / 60, h) - 4);
      for (let i = 60; i >= 0; i--) g.lineTo((i / 60) * w, h / 2 + halfWidth(i / 60, h) + 4);
      g.fillStyle = colours.bed;
      g.fill();

      for (const d of dots) {
        const s = stressAt(d.x);
        d.x += dt * 0.085 * d.v * Math.max(0.14, 1.2 - s);
        if (d.x > 1) {
          d.x -= 1;
          d.y = Math.random() - 0.5;
        }
        g.fillStyle = s > 0.85 ? colours.high : s > 0.6 ? colours.mid : colours.low;
        g.beginPath();
        g.arc(d.x * w, h / 2 + d.y * halfWidth(d.x, h) * 2, 2.3, 0, Math.PI * 2);
        g.fill();
      }
      if (!still) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [theme]);

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[40rem]">
        <canvas ref={canvas} className="block h-52 w-full" aria-hidden="true" />
        <div className="mt-2 grid grid-cols-7 gap-1">
          {list.map(({ zone, stress }) => (
            <button
              key={zone}
              type="button"
              aria-pressed={picked === zone}
              onClick={() => onPick(zone)}
              className={`rounded-xl border px-1 py-2 text-center transition ${picked === zone ? 'border-gold bg-raised' : 'border-transparent hover:border-line'}`}
            >
              <span className={`block font-display text-2xl ${stressColour(stress)}`}>{Math.round(stress * 100)}%</span>
              <span className="block text-xs font-semibold leading-tight text-muted">{t(`z_${zone}` as Key)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
