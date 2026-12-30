/**
 * The digital twin: the hill-top as a small 3D model, drawn in SVG so it needs no 3D library and stays
 * sharp. Drag it (or use the buttons or arrow keys) to turn it, and slide time ahead to see the model's
 * forecast. Colours show how stretched each station is; the moving dots are the queue.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Box, Map as MapIcon, Minus, Pause, Play, Plus, RotateCcw, RotateCw } from 'lucide-react';
import { PATHS, QUEUE } from './HillMap';
import { useT, type Key } from '../lib/i18n';
import { ZONES, clamp, stations } from '../lib/sim';
import { useNow } from '../lib/store';
import type { Settings, ZoneId } from '../lib/types';

const HOME_VIEW = { az: -24, tilt: 34, zoom: 1.06 };
const PERSPECTIVE = 3600;
const HOURS_AHEAD = 12;
// buildings are drawn a little larger than to scale, so they read on a phone
const WIDE = 1.2;
const TALL = 1.35;
// the plateau: a rounded rectangle, as half-widths
const LAND = { x: 450, y: 320 };
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type View = typeof HOME_VIEW;
type Spot = { x: number; y: number };

/** From a place on the ground (and a height) to the screen: turned, then tilted, with slight perspective. */
function projector({ az, tilt, zoom }: View) {
  const a = (az * Math.PI) / 180;
  const e = (tilt * Math.PI) / 180;
  const [ca, sa, se, ce] = [Math.cos(a), Math.sin(a), Math.sin(e), Math.cos(e)];
  // seen from above the hill is deeper on screen, so it is drawn a little smaller to stay in the frame
  zoom *= Math.min(1, 520 / (704 * se + 150 * ce));
  return (x: number, y: number, z = 0) => {
    const rx = (x - 500) * ca - (y - 330) * sa;
    const ry = (x - 500) * sa + (y - 330) * ca;
    const p = PERSPECTIVE / (PERSPECTIVE - (ry * ce + z * se));
    return { x: 500 + rx * p * zoom, y: 348 + (ry * se - z * ce) * p * zoom, depth: ry };
  };
}
type Project = ReturnType<typeof projector>;

const poly = (list: Spot[]) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
const stressColour = (s: number) => (s > 0.85 ? 'rgb(var(--red))' : s > 0.6 ? 'rgb(var(--gold-fill))' : 'rgb(var(--green))');
const stressBand = (s: number): Key => (s > 0.85 ? 'busy' : s > 0.6 ? 'moderate' : 'calm');

/** Part of a building: offset from the place, its footprint, and from which height to which. */
type Piece = { dx?: number; dy?: number; w: number; d: number; z0?: number; z1: number; gold?: boolean };

const arch = (width: number, height: number): Piece[] => [
  { dx: -width / 2, w: 14, d: 18, z1: height },
  { dx: width / 2, w: 14, d: 18, z1: height },
  { w: width + 18, d: 22, z0: height, z1: height + 12 },
];
// a gopuram: tiers that narrow as they rise
const tower = (dx: number, dy: number, base: number, tiers: number, z: number): Piece[] =>
  Array.from({ length: tiers }, (_, i) => ({ dx, dy, w: base - i * 9, d: base * 0.62 - i * 5.5, z0: z + i * 17, z1: z + (i + 1) * 17, gold: true }));

const BUILDINGS: Partial<Record<ZoneId, Piece[]>> = {
  busstand: [{ w: 88, d: 42, z1: 22 }, { dx: -16, dy: 42, w: 34, d: 14, z1: 13 }, { dx: 26, dy: 40, w: 34, d: 14, z1: 13 }],
  footpath: [{ w: 34, d: 34, z1: 12 }],
  tonsure: [{ w: 72, d: 50, z1: 32 }],
  gate: arch(58, 44),
  security: [{ w: 64, d: 40, z1: 26 }],
  complex: [{ w: 120, d: 80, z1: 40 }, { dx: -30, dy: -8, w: 44, d: 42, z0: 40, z1: 62 }, { dx: 30, dy: 8, w: 42, d: 44, z0: 40, z1: 54 }],
  lines: [-24, -8, 8, 24].map((dy) => ({ dy, w: 96, d: 4, z1: 11 })),
  mahadwaram: [...arch(50, 52), ...tower(0, 0, 40, 2, 64)],
  temple: [{ w: 132, d: 96, z1: 14 }, ...tower(-30, 12, 62, 6, 14), ...tower(32, -14, 46, 3, 14)],
  laddu: [{ w: 62, d: 44, z1: 24 }, { w: 32, d: 24, z0: 24, z1: 36 }],
  annaprasadam: [{ w: 108, d: 56, z1: 28 }],
  medical: [{ w: 56, d: 44, z1: 28 }],
};
const TOP = Object.fromEntries(Object.entries(BUILDINGS).map(([zone, pieces]) => [zone, Math.max(...pieces.map((p) => p.z1))])) as Partial<Record<ZoneId, number>>;
const STATIONS: ZoneId[] = ['gate', 'security', 'complex', 'lines', 'mahadwaram', 'temple', 'laddu'];

/** A point on the edge of the plateau, a fraction of the way out. */
const edge = (i: number, of: number, out = 1): Spot => {
  const a = (i / of) * Math.PI * 2;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return { x: 500 + Math.sign(c) * Math.abs(c) ** 0.55 * LAND.x * out, y: 330 + Math.sign(s) * Math.abs(s) ** 0.55 * LAND.y * out };
};

// trees around the edge, clear of the buildings
const TREES: Spot[] = Array.from({ length: 52 }, (_, i) => edge(i, 52, 0.88 + 0.08 * Math.sin(i * 12.9))).filter((t) =>
  Object.values(ZONES).every((z) => Math.hypot(z.x - t.x, z.y - t.y) > 90),
);

/** The box's walls that face the viewer, then its roof. */
function Block({ project, az, x, y, w, d, z0 = 0, z1, wall, roof }: { project: Project; az: number; x: number; y: number; w: number; d: number; z0?: number; z1: number; wall: string; roof: string }) {
  const a = (az * Math.PI) / 180;
  const [l, r, n, s] = [x - w / 2, x + w / 2, y - d / 2, y + d / 2];
  const walls: [number, number, number, number, number, number][] = [
    [l, s, r, s, 0, 1],
    [r, n, l, n, 0, -1],
    [r, s, r, n, 1, 0],
    [l, n, l, s, -1, 0],
  ];
  return (
    <g stroke="rgb(0 0 0 / 0.18)" strokeWidth="0.8" strokeLinejoin="round">
      {walls.map(([x1, y1, x2, y2, nx, ny]) => {
        // the wall's outward direction after turning: only walls pointing towards the viewer are drawn
        const towards = nx * Math.sin(a) + ny * Math.cos(a);
        if (towards <= 0.01) return null;
        const side = Math.abs(nx * Math.cos(a) - ny * Math.sin(a));
        const face = poly([project(x1, y1, z0), project(x2, y2, z0), project(x2, y2, z1), project(x1, y1, z1)]);
        return (
          <g key={`${nx}${ny}`}>
            <polygon points={face} fill={wall} />
            <polygon points={face} fill="#000" opacity={0.1 + 0.3 * side} stroke="none" />
          </g>
        );
      })}
      <polygon points={poly([project(l, n, z1), project(r, n, z1), project(r, s, z1), project(l, s, z1)])} fill={roof} />
    </g>
  );
}

export function Twin3D({
  settings,
  selected,
  onPick,
  here,
  way,
  preview = false,
}: {
  settings?: Settings;
  selected?: ZoneId;
  onPick?: (zone: ZoneId) => void;
  here?: ZoneId;
  way?: ZoneId[];
  preview?: boolean;
}) {
  const { t, hour } = useT();
  const id = useId().replace(/:/g, '');
  const now = useNow(4000);
  const [ahead, setAhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useState<View>(() => (still() ? HOME_VIEW : { az: -4, tilt: 84, zoom: 0.84 }));
  const viewNow = useRef(view);
  viewNow.current = view;
  const settingsNow = useRef(settings);
  settingsNow.current = settings;

  // the one flourish: the flat map rises into the model
  const intro = useRef(0);
  useEffect(() => {
    if (still()) return;
    const from = { az: -4, tilt: 84, zoom: 0.84 };
    let start = 0;
    const step = (time: number) => {
      start ||= time;
      const k = Math.min(1, (time - start) / 1300);
      const e = 1 - (1 - k) ** 3;
      setView({ az: from.az + (HOME_VIEW.az - from.az) * e, tilt: from.tilt + (HOME_VIEW.tilt - from.tilt) * e, zoom: from.zoom + (HOME_VIEW.zoom - from.zoom) * e });
      if (k < 1) intro.current = requestAnimationFrame(step);
    };
    intro.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(intro.current);
  }, []);

  const move = (change: (v: View) => Partial<View>) => {
    cancelAnimationFrame(intro.current);
    setView((v) => {
      const next = { ...v, ...change(v) };
      return { az: next.az, tilt: clamp(next.tilt, 20, 90), zoom: clamp(next.zoom, 0.7, 1.6) };
    });
  };

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setAhead((h) => Math.min(HOURS_AHEAD, h + 1)), 900);
    return () => window.clearInterval(timer);
  }, [playing]);
  useEffect(() => {
    if (ahead >= HOURS_AHEAD) setPlaying(false);
  }, [ahead]);

  // a narrow screen keeps only the names that matter, drawn larger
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

  // the queue walks: dots move along the route while the model is on screen
  const dots = useRef<(SVGCircleElement | null)[]>([]);
  const offset = useRef(0);
  useEffect(() => {
    const legs = QUEUE.slice(1).map((z, i) => ({ a: ZONES[QUEUE[i]], b: ZONES[z] }));
    const lengths = legs.map(({ a, b }) => Math.hypot(b.x - a.x, b.y - a.y));
    const total = lengths.reduce((x, y) => x + y, 0);
    const place = () => {
      const project = projector(viewNow.current);
      dots.current.forEach((dot, i) => {
        if (!dot) return;
        let at = (((i / dots.current.length) * total + offset.current) % total + total) % total;
        let leg = 0;
        while (leg < legs.length - 1 && at > lengths[leg]) at -= lengths[leg++];
        const k = at / lengths[leg];
        const { a, b } = legs[leg];
        const p = project(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, 6);
        dot.setAttribute('cx', p.x.toFixed(1));
        dot.setAttribute('cy', p.y.toFixed(1));
      });
    };
    let frame = 0;
    let last = 0;
    let seen = true;
    const watch = new IntersectionObserver(([entry]) => (seen = entry.isIntersecting));
    if (box.current) watch.observe(box.current);
    const moving = !still();
    const tick = (time: number) => {
      // faster darshan, faster queue
      const pace = (settingsNow.current?.throughput ?? 4000) / 4000;
      if (seen && moving && last) offset.current += Math.min(64, time - last) * 0.045 * pace;
      last = time;
      if (seen) place();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, []);

  // drag to turn; a small movement is still a tap on a building
  const drag = useRef<{ x: number; y: number; view: View; moved: boolean } | null>(null);
  const down = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, view: viewNow.current, moved: false };
  };
  const drift = (e: ReactPointerEvent<SVGSVGElement>) => {
    const from = drag.current;
    if (!from) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (!from.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      from.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    // on touch screens an up-and-down swipe scrolls the page, so only a mouse tilts
    move(() => ({ az: from.view.az + dx * 0.35, tilt: e.pointerType === 'mouse' ? from.view.tilt + dy * 0.25 : from.view.tilt }));
  };
  const up = () => {
    window.setTimeout(() => (drag.current = null));
  };
  const keys = (e: KeyboardEvent) => {
    const actions: Record<string, (v: View) => Partial<View>> = {
      ArrowLeft: (v) => ({ az: v.az - 15 }),
      ArrowRight: (v) => ({ az: v.az + 15 }),
      ArrowUp: (v) => ({ tilt: v.tilt + 10 }),
      ArrowDown: (v) => ({ tilt: v.tilt - 10 }),
      '+': (v) => ({ zoom: v.zoom * 1.15 }),
      '=': (v) => ({ zoom: v.zoom * 1.15 }),
      '-': (v) => ({ zoom: v.zoom / 1.15 }),
    };
    if (!actions[e.key]) return;
    e.preventDefault();
    move(actions[e.key]);
  };

  // ahead of now there is nothing measured yet, so the model's crowd stands in
  const shown = settings && (ahead ? { ...settings, demoCrowd: true } : settings);
  const stress = new Map(shown ? stations(now + ahead * 3_600_000, shown).map((s) => [s.zone, s.stress]) : []);

  const project = projector(view);
  const ground = (z: number, out: number) =>
    poly(Array.from({ length: 64 }, (_, i) => edge(i, 64, out)).map((p) => project(p.x, p.y, z)));
  const line = (zones: ZoneId[], z: number) => poly(zones.map((zone) => project(ZONES[zone].x, ZONES[zone].y, z)));
  const squash = Math.max(0.34, Math.sin((view.tilt * Math.PI) / 180));
  const order = (Object.keys(ZONES) as ZoneId[]).map((zone) => ({ zone, depth: project(ZONES[zone].x, ZONES[zone].y).depth })).sort((a, b) => a.depth - b.depth);
  const named = (zone: ZoneId) =>
    zone === selected || zone === here || zone === 'temple' || (!small && (!preview || zone === 'complex' || zone === 'gate' || zone === 'laddu' || zone === 'annaprasadam'));
  const font = small ? 31 : 17;
  const chosen = selected ? stress.get(selected) : undefined;
  const timeLabel = ahead ? `${t('tw_ahead', { n: ahead })} (${hour((new Date(now).getHours() + ahead) % 24)})` : t('c_now');

  return (
    <div ref={box}>
      <div tabIndex={0} role="group" aria-label={t('tw_label')} onKeyDown={keys} className="rounded-2xl">
        <svg
          viewBox="0 40 1000 590"
          className="block w-full cursor-grab select-none active:cursor-grabbing"
          style={{ touchAction: 'pan-y' }}
          onPointerDown={down}
          onPointerMove={drift}
          onPointerUp={up}
          onPointerCancel={up}
          aria-hidden="true"
        >
          <defs>
            {(['green', 'gold-fill', 'red'] as const).map((name) => (
              <radialGradient key={name} id={`${id}-${name}`}>
                <stop offset="0" stopColor={`rgb(var(--${name}))`} stopOpacity="0.85" />
                <stop offset="1" stopColor={`rgb(var(--${name}))`} stopOpacity="0" />
              </radialGradient>
            ))}
          </defs>

          {/* the hill: a slab of rock with its top */}
          <polygon points={ground(-34, 1)} fill="rgb(var(--line))" opacity="0.55" />
          <polygon points={ground(0, 1)} fill="rgb(var(--raised))" stroke="rgb(var(--line))" strokeWidth="2" />
          <polygon points={ground(0, 0.86)} fill="rgb(var(--surface))" opacity="0.55" />
          {TREES.map((tree, i) => {
            const foot = project(tree.x, tree.y);
            const head = project(tree.x, tree.y, 18 + (i % 3) * 5);
            return (
              <g key={i} fill="rgb(var(--green))" opacity="0.42">
                <line x1={foot.x} y1={foot.y} x2={head.x} y2={head.y} stroke="rgb(var(--green))" strokeWidth="3" />
                <circle cx={head.x} cy={head.y} r={8 + (i % 4)} />
              </g>
            );
          })}

          {PATHS.map(([a, b]) => (
            <polyline key={a + b} points={line([a, b], 1)} fill="none" stroke="rgb(var(--line))" strokeWidth="11" strokeLinecap="round" />
          ))}
          <polyline points={line(QUEUE, 2)} fill="none" stroke="rgb(var(--gold-fill))" strokeWidth="5" strokeDasharray="3 11" strokeLinecap="round" />
          {way && way.length > 1 && <polyline points={line(way, 3)} fill="none" stroke="rgb(var(--ink))" strokeWidth="6" strokeDasharray="14 12" strokeLinecap="round" strokeLinejoin="round" />}

          {/* heat on the ground */}
          {STATIONS.map((zone) => {
            const value = stress.get(zone);
            if (value === undefined) return null;
            const p = project(ZONES[zone].x, ZONES[zone].y, 1);
            const r = 52 + 62 * value;
            const name = value > 0.85 ? 'red' : value > 0.6 ? 'gold-fill' : 'green';
            return <ellipse key={zone} cx={p.x} cy={p.y} rx={r * view.zoom} ry={r * squash * view.zoom} fill={`url(#${id}-${name})`} opacity={clamp(0.45 + value * 0.5, 0.4, 1)} />;
          })}

          {Array.from({ length: 30 }, (_, i) => (
            <circle key={i} ref={(el) => (dots.current[i] = el)} r={small ? 7 : 4.6} fill="rgb(var(--ink))" opacity="0.9" />
          ))}

          {order.map(({ zone }) => {
            const { x, y } = ZONES[zone];
            const value = stress.get(zone);
            const active = selected === zone;
            const ring = project(x, y, 1);
            const pieces = [...(BUILDINGS[zone] ?? [])].sort((a, b) => (a.z0 ?? 0) - (b.z0 ?? 0) || project(x + (a.dx ?? 0), y + (a.dy ?? 0)).depth - project(x + (b.dx ?? 0), y + (b.dy ?? 0)).depth);
            return (
              <g key={zone} onClick={() => !drag.current?.moved && onPick?.(zone)} className={onPick ? 'cursor-pointer' : undefined}>
                <ellipse cx={ring.x} cy={ring.y} rx={82 * view.zoom} ry={82 * squash * view.zoom} fill="transparent" stroke={active ? 'rgb(var(--ink))' : 'none'} strokeWidth="4" strokeDasharray="10 8" />
                {zone === 'pushkarini' && (
                  <>
                    <polygon points={poly([project(x - 54, y - 36, 2), project(x + 54, y - 36, 2), project(x + 54, y + 36, 2), project(x - 54, y + 36, 2)])} fill="rgb(var(--teal))" opacity="0.75" />
                    <polygon points={poly([project(x - 36, y - 22, 3), project(x + 36, y - 22, 3), project(x + 36, y + 22, 3), project(x - 36, y + 22, 3)])} fill="none" stroke="rgb(var(--ink))" strokeWidth="2" opacity="0.45" />
                  </>
                )}
                {pieces.map((piece, i) => (
                  <Block
                    key={i}
                    project={project}
                    az={view.az}
                    x={x + (piece.dx ?? 0) * WIDE}
                    y={y + (piece.dy ?? 0) * WIDE}
                    w={piece.w * WIDE}
                    d={piece.d * WIDE}
                    z0={(piece.z0 ?? 0) * TALL}
                    z1={piece.z1 * TALL}
                    wall={piece.gold ? 'rgb(var(--gold-fill))' : 'rgb(var(--raised))'}
                    roof={piece.gold ? 'rgb(var(--gold-fill))' : value !== undefined ? stressColour(value) : 'rgb(var(--teal))'}
                  />
                ))}
                {zone === 'temple' &&
                  [tower(-30, 12, 62, 6, 14), tower(32, -14, 46, 3, 14)].map((tiers, i) => {
                    const last = tiers[tiers.length - 1];
                    const [px, py] = [x + (last.dx ?? 0) * WIDE, y + (last.dy ?? 0) * WIDE];
                    const foot = project(px, py, last.z1 * TALL);
                    const tip = project(px, py, last.z1 * TALL + 24);
                    return (
                      <g key={i} stroke="rgb(var(--gold-fill))" fill="rgb(var(--gold-fill))">
                        <line x1={foot.x} y1={foot.y} x2={tip.x} y2={tip.y} strokeWidth="4" />
                        <circle cx={tip.x} cy={tip.y} r="6" />
                      </g>
                    );
                  })}
                {/* people waiting: more dots where it is more crowded */}
                {value !== undefined &&
                  Array.from({ length: Math.round(value * 26) }, (_, i) => {
                    const a = i * 2.39996;
                    const r = 50 + (i % 5) * 7;
                    const p = project(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, 3);
                    return <circle key={i} cx={p.x} cy={p.y} r={small ? 5 : 3.2} fill={stressColour(value)} stroke="rgb(var(--raised))" strokeWidth="1" />;
                  })}
              </g>
            );
          })}

          {order.filter(({ zone }) => named(zone)).map(({ zone }) => {
            const p = project(ZONES[zone].x, ZONES[zone].y, (TOP[zone] ?? 8) * TALL + (zone === 'temple' ? 40 : 20));
            return (
              <text key={zone} x={clamp(p.x, small ? 120 : 70, small ? 880 : 930)} y={Math.max(40 + font, p.y)} textAnchor="middle" fontSize={font} fontWeight="700" fill="rgb(var(--ink))" stroke="rgb(var(--bg))" strokeWidth={font / 3} paintOrder="stroke" pointerEvents="none">
                {t(`z_${zone}` as Key)}
              </text>
            );
          })}

          {here && (() => {
            const p = project(ZONES[here].x, ZONES[here].y, (TOP[here] ?? 8) * TALL + (small ? 90 : 52));
            return (
              <g transform={`translate(${p.x} ${p.y}) scale(${small ? 2 : 1.2})`} pointerEvents="none">
                <path d="M0 16 L-9 0 A12 12 0 1 1 9 0 Z" fill="rgb(var(--ink))" />
                <circle cy="-8" r="5" fill="rgb(var(--gold-fill))" />
              </g>
            );
          })()}
        </svg>
      </div>

      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-sm font-semibold" aria-live="polite">
          {selected && (chosen === undefined ? t(`z_${selected}` as Key) : `${t('tw_load', { zone: t(`z_${selected}` as Key), n: Math.round(chosen * 100) })}, ${t(stressBand(chosen)).toLowerCase()}`)}
        </p>
        <div className="ml-auto flex gap-1">
          <button type="button" className="btn-quiet !min-h-[2.75rem] !px-3" onClick={() => move((v) => ({ az: v.az - 30 }))} title={t('tw_left')} aria-label={t('tw_left')}>
            <RotateCcw className="h-4 w-4" />
          </button>
          <button type="button" className="btn-quiet !min-h-[2.75rem] !px-3" onClick={() => move((v) => ({ az: v.az + 30 }))} title={t('tw_right')} aria-label={t('tw_right')}>
            <RotateCw className="h-4 w-4" />
          </button>
          <button type="button" className="btn-quiet !min-h-[2.75rem] !px-3" onClick={() => move((v) => (v.tilt > 70 ? HOME_VIEW : { tilt: 90 }))} title={t(view.tilt > 70 ? 'tw_3d' : 'tw_top')} aria-label={t(view.tilt > 70 ? 'tw_3d' : 'tw_top')}>
            {view.tilt > 70 ? <Box className="h-4 w-4" /> : <MapIcon className="h-4 w-4" />}
          </button>
          {!preview && (
            <>
              <button type="button" className="btn-quiet !min-h-[2.75rem] !px-3" onClick={() => move((v) => ({ zoom: v.zoom / 1.15 }))} title={t('tw_out')} aria-label={t('tw_out')}>
                <Minus className="h-4 w-4" />
              </button>
              <button type="button" className="btn-quiet !min-h-[2.75rem] !px-3" onClick={() => move((v) => ({ zoom: v.zoom * 1.15 }))} title={t('tw_in')} aria-label={t('tw_in')}>
                <Plus className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {settings && (
        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            className="btn-line !min-h-[2.75rem] shrink-0 !px-3"
            onClick={() => {
              if (!playing && ahead >= HOURS_AHEAD) setAhead(0);
              setPlaying(!playing);
            }}
            title={t(playing ? 'tw_pause' : 'tw_play')}
            aria-label={t(playing ? 'tw_pause' : 'tw_play')}
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <label className="min-w-0 flex-1">
            <span className="flex justify-between gap-2 text-sm">
              <span className="font-semibold">{timeLabel}</span>
              {ahead > 0 && <span className="text-muted">{t('tw_forecast')}</span>}
            </span>
            <input
              type="range"
              className="h-7 w-full accent-[#f4b942]"
              min={0}
              max={HOURS_AHEAD}
              value={ahead}
              aria-label={t('tw_time')}
              aria-valuetext={timeLabel}
              onChange={(e) => {
                setPlaying(false);
                setAhead(Number(e.target.value));
              }}
            />
          </label>
        </div>
      )}

      {!preview && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label={t('tw_stations')}>
          {STATIONS.map((zone) => {
            const value = stress.get(zone) ?? 0;
            return (
              <li key={zone}>
                <button type="button" aria-pressed={selected === zone} onClick={() => onPick?.(zone)} className={`chip min-h-[2.75rem] gap-2 ${selected === zone ? '!border-gold !bg-raised' : ''}`}>
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: stressColour(value) }} />
                  {t(`z_${zone}` as Key)}
                  <span className="tabular-nums text-muted">{Math.round(value * 100)}%</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
