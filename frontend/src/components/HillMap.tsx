import { useLayoutEffect, useRef, useState } from 'react';
import { Gopuram } from './Art';
import { useT, type Key } from '../lib/i18n';
import { ZONES, stations } from '../lib/sim';
import { useDB, useNow } from '../lib/store';
import type { ZoneId } from '../lib/types';

/** Walkways between places. Directions follow these, not straight lines. */
export const PATHS: [ZoneId, ZoneId][] = [
  ['busstand', 'gate'],
  ['busstand', 'medical'],
  ['footpath', 'gate'],
  ['footpath', 'tonsure'],
  ['tonsure', 'gate'],
  ['tonsure', 'security'],
  ['gate', 'security'],
  ['gate', 'medical'],
  ['security', 'complex'],
  ['medical', 'complex'],
  ['medical', 'annaprasadam'],
  ['complex', 'lines'],
  ['lines', 'mahadwaram'],
  ['lines', 'annaprasadam'],
  ['mahadwaram', 'temple'],
  ['mahadwaram', 'pushkarini'],
  ['pushkarini', 'temple'],
  ['temple', 'laddu'],
  ['laddu', 'annaprasadam'],
];
export const QUEUE: ZoneId[] = ['gate', 'security', 'complex', 'lines', 'mahadwaram', 'temple', 'laddu'];
const dist = (a: ZoneId, b: ZoneId) => Math.hypot(ZONES[a].x - ZONES[b].x, ZONES[a].y - ZONES[b].y);

/** Shortest walking route (Dijkstra over the walkways). */
export function route(from: ZoneId, to: ZoneId) {
  const cost = new Map<ZoneId, number>([[from, 0]]);
  const prev = new Map<ZoneId, ZoneId>();
  const todo = new Set(Object.keys(ZONES) as ZoneId[]);
  while (todo.size) {
    const here = [...todo].reduce((a, b) => ((cost.get(a) ?? Infinity) <= (cost.get(b) ?? Infinity) ? a : b));
    todo.delete(here);
    if (here === to) break;
    for (const [a, b] of PATHS) {
      const next = a === here ? b : b === here ? a : null;
      if (!next || !todo.has(next)) continue;
      const c = (cost.get(here) ?? Infinity) + dist(here, next);
      if (c < (cost.get(next) ?? Infinity)) {
        cost.set(next, c);
        prev.set(next, here);
      }
    }
  }
  const way: ZoneId[] = [to];
  while (way[0] !== from && prev.has(way[0])) way.unshift(prev.get(way[0])!);
  return { way, minutes: Math.max(1, Math.round((cost.get(to) ?? 0) / 40)) };
}

const toPath = (zones: ZoneId[]) => zones.map((z, i) => `${i ? 'L' : 'M'}${ZONES[z].x} ${ZONES[z].y}`).join(' ');

export interface Marker {
  zone: ZoneId;
  label: string;
  alert?: boolean;
}

export function HillMap({
  selected,
  here,
  way,
  markers = [],
  onPick,
  className = '',
}: {
  selected?: ZoneId;
  here?: ZoneId;
  way?: ZoneId[];
  markers?: Marker[];
  onPick?: (z: ZoneId) => void;
  className?: string;
}) {
  const { t } = useT();
  const settings = useDB((d) => d.settings);
  const now = useNow(4000);
  const stress = new Map(stations(now, settings).map((s) => [s.zone, s.stress]));
  const colour = (z: ZoneId) => {
    const s = stress.get(z);
    if (s === undefined) return 'rgb(var(--teal))';
    return s > 0.85 ? 'rgb(var(--red))' : s > 0.6 ? 'rgb(var(--gold-fill))' : 'rgb(var(--green))';
  };
  const counts = new Map<ZoneId, number>();

  // a narrow screen shows the whole hill, with bigger dots and only the labels that matter
  const box = useRef<HTMLDivElement>(null);
  const [small, setSmall] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSmall(el.clientWidth < 540);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const named = (z: ZoneId) => !small || z === selected || z === 'temple' || z === here || markers.some((m) => m.zone === z);
  // names near the sides start or end at their dot so that they stay on the map
  const anchor = (x: number) => (small && x < 160 ? 'start' : small && x > 780 ? 'end' : 'middle');
  const offset = (x: number) => (small && x < 160 ? -22 : small && x > 780 ? 22 : 0);
  const radius = (active: boolean) => (small ? (active ? 34 : 24) : active ? 25 : 17);

  return (
    <div ref={box}>
      <svg viewBox="0 0 1000 640" className={`mx-auto block w-full select-none ${className}`} role="group" aria-label={t('mapTitle')}>
        <rect width="1000" height="640" rx="28" fill="rgb(var(--raised))" />
        {/* hills and woods */}
        <g fill="rgb(var(--surface))">
          <path d="M0 250 C110 120 200 210 300 130 C400 60 500 160 600 90 C700 20 780 110 860 60 C920 30 970 80 1000 70 V0 H0Z" opacity="0.85" />
          <path d="M0 640 V580 C150 540 250 640 420 590 C600 540 720 640 1000 560 V640Z" opacity="0.85" />
        </g>
        <g fill="rgb(var(--green))" opacity="0.28">
          {Array.from({ length: 70 }, (_, i) => {
            const x = (i * 211.7) % 1000;
            const y = i % 2 ? 24 + ((i * 53) % 110) : 560 + ((i * 29) % 70);
            return <circle key={i} cx={x} cy={y} r={7 + (i % 4) * 2.5} />;
          })}
        </g>
        {/* temple tank and temple */}
        <rect x="592" y="112" width="104" height="62" rx="8" fill="rgb(var(--teal))" opacity="0.45" />
        <rect x="604" y="122" width="80" height="42" rx="4" fill="none" stroke="rgb(var(--teal))" strokeWidth="2" />
        <rect x="742" y="112" width="150" height="112" rx="10" fill="rgb(var(--gold-fill))" opacity="0.18" stroke="rgb(var(--gold-fill))" strokeWidth="3" />
        <g transform="translate(775 74)">
          <Gopuram className="h-[86px] w-[80px]" />
        </g>

        {PATHS.map(([a, b]) => (
          <path key={a + b} d={toPath([a, b])} stroke="rgb(var(--line))" strokeWidth="13" strokeLinecap="round" />
        ))}
        <path d={toPath(QUEUE)} fill="none" stroke="rgb(var(--gold-fill))" strokeWidth="4" strokeDasharray="2 12" strokeLinecap="round" opacity="0.9" />
        {way && way.length > 1 && (
          <path d={toPath(way)} fill="none" stroke="rgb(var(--ink))" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="14 14">
            <animate attributeName="stroke-dashoffset" from="56" to="0" dur="1.2s" repeatCount="indefinite" />
          </path>
        )}

        {(Object.keys(ZONES) as ZoneId[]).map((z) => {
          const { x, y } = ZONES[z];
          const active = selected === z;
          return (
            <g
              key={z}
              transform={`translate(${x} ${y})`}
              onClick={() => onPick?.(z)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick?.(z))}
              tabIndex={onPick ? 0 : undefined}
              role={onPick ? 'button' : 'img'}
              aria-label={t(`z_${z}` as Key)}
              className={onPick ? 'cursor-pointer' : ''}
            >
              {/* an unseen ring makes small dots easy to tap */}
              <circle r="44" fill="transparent" />
              <circle r={radius(active)} fill={colour(z)} stroke={active ? 'rgb(var(--ink))' : 'rgb(var(--surface))'} strokeWidth={active ? 5 : 3} />
              {named(z) && (
                <text
                  x={offset(x)}
                  y={small ? radius(active) + 34 : 41}
                  textAnchor={anchor(x)}
                  fontSize={small ? 33 : 17}
                  fontWeight="700"
                  fill="rgb(var(--ink))"
                  stroke="rgb(var(--raised))"
                  strokeWidth={small ? 9 : 5}
                  paintOrder="stroke"
                >
                  {t(`z_${z}` as Key)}
                </text>
              )}
            </g>
          );
        })}

        {here && (
          <g transform={`translate(${ZONES[here].x} ${ZONES[here].y - (small ? 42 : 30)})`} pointerEvents="none">
            <g transform={small ? 'scale(1.7)' : undefined}>
              <path d="M0 18 L-9 2 A13 13 0 1 1 9 2 Z" fill="rgb(var(--ink))" />
              <circle cy="-7" r="5" fill="rgb(var(--gold-fill))" />
            </g>
            <text
              x={offset(ZONES[here].x)}
              y={small ? -44 : -26}
              textAnchor={anchor(ZONES[here].x)}
              fontSize={small ? 30 : 15}
              fontWeight="700"
              fill="rgb(var(--ink))"
              stroke="rgb(var(--raised))"
              strokeWidth={small ? 9 : 5}
              paintOrder="stroke"
            >
              {t('youAreHere')}
            </text>
          </g>
        )}

        {markers.map((m, i) => {
          const n = counts.get(m.zone) ?? 0;
          counts.set(m.zone, n + 1);
          const { x, y } = ZONES[m.zone];
          const size = small ? 1.85 : 1;
          const width = (m.label.length * 9 + 18) * size;
          return (
            // name tags stack above their place, clear of the place name below it
            <g key={i} transform={`translate(${x} ${y - 36 * size - n * 29 * size})`}>
              <rect x={-width / 2} y={-14 * size} width={width} height={26 * size} rx={13 * size} fill={m.alert ? 'rgb(var(--red-fill))' : 'rgb(var(--gold-fill))'} />
              <text textAnchor="middle" y={4 * size} fontSize={15 * size} fontWeight="700" fill={m.alert ? '#fff' : 'rgb(var(--on-gold))'}>
                {m.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
