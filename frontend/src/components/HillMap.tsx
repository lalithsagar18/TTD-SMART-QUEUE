import { useEffect, useRef } from 'react';
import { Gopuram } from './Art';
import { useT, type Key } from '../lib/i18n';
import { ZONES, stations } from '../lib/sim';
import { useDB, useNow } from '../lib/store';
import type { ZoneId } from '../lib/types';

/** Walkways between places. Directions follow these, not straight lines. */
const PATHS: [ZoneId, ZoneId][] = [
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
const QUEUE: ZoneId[] = ['gate', 'security', 'complex', 'lines', 'mahadwaram', 'temple', 'laddu'];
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

  // on a narrow screen the map scrolls sideways, so bring the chosen place into view
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || !selected || el.scrollWidth <= el.clientWidth) return;
    el.scrollTo({ left: (ZONES[selected].x / 1000) * el.scrollWidth - el.clientWidth / 2, behavior: 'smooth' });
  }, [selected]);

  return (
    <div ref={box} className="overflow-x-auto">
      <svg viewBox="0 0 1000 640" className={`mx-auto block w-full min-w-[34rem] select-none ${className}`} role="group" aria-label={t('mapTitle')}>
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
              role={onPick ? 'button' : undefined}
              aria-label={t(`z_${z}` as Key)}
              className={onPick ? 'cursor-pointer' : ''}
            >
              <circle r={active ? 25 : 17} fill={colour(z)} stroke={active ? 'rgb(var(--ink))' : 'rgb(var(--surface))'} strokeWidth={active ? 5 : 3} />
              <text y="41" textAnchor="middle" fontSize="17" fontWeight="700" fill="rgb(var(--ink))" stroke="rgb(var(--raised))" strokeWidth="5" paintOrder="stroke">
                {t(`z_${z}` as Key)}
              </text>
            </g>
          );
        })}

        {here && (
          <g transform={`translate(${ZONES[here].x} ${ZONES[here].y - 30})`}>
            <path d="M0 18 L-9 2 A13 13 0 1 1 9 2 Z" fill="rgb(var(--ink))" />
            <circle cy="-7" r="5" fill="rgb(var(--gold-fill))" />
            <text y="-26" textAnchor="middle" fontSize="15" fontWeight="700" fill="rgb(var(--ink))" stroke="rgb(var(--raised))" strokeWidth="5" paintOrder="stroke">
              {t('youAreHere')}
            </text>
          </g>
        )}

        {markers.map((m, i) => {
          const n = counts.get(m.zone) ?? 0;
          counts.set(m.zone, n + 1);
          const { x, y } = ZONES[m.zone];
          const width = m.label.length * 9 + 18;
          return (
            // name tags stack above their place, clear of the place name below it
            <g key={i} transform={`translate(${x} ${y - 36 - n * 29})`}>
              <rect x={-width / 2} y="-14" width={width} height="26" rx="13" fill={m.alert ? 'rgb(var(--red))' : 'rgb(var(--gold-fill))'} />
              <text textAnchor="middle" y="4" fontSize="15" fontWeight="700" fill={m.alert ? '#fff' : 'rgb(var(--on-gold))'}>
                {m.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
