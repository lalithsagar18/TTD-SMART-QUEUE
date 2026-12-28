/**
 * Demo model of the queue. Every number is a pure function of time and settings,
 * so two tabs always agree and nothing needs to be saved while it "runs".
 * These are illustrative figures, not TTD data.
 */
import type { Booking, DarshanType, Settings, Tunable, ZoneId } from './types';

export const TYPES: DarshanType[] = ['ssd', 'special', 'divya', 'priority'];

export const DARSHAN: Record<DarshanType, { price: number; base: number }> = {
  ssd: { price: 0, base: 170 },
  special: { price: 300, base: 115 },
  divya: { price: 0, base: 220 },
  priority: { price: 0, base: 55 },
};

export const DEFAULT_SETTINGS: Tunable = {
  gatesOpen: 3,
  throughput: 4000,
  arrivals: 3700,
  festival: false,
  shares: { ssd: 40, special: 30, divya: 18, priority: 12 },
};

/** how far ahead the demo calendar takes bookings */
export const BOOKING_DAYS = 35;

export const SLOT_HOURS = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
export const STAGES = ['issued', 'gate', 'security', 'compartment', 'line', 'mahadwaram', 'darshan'] as const;
export const COMPARTMENT_CAP = 500;

/** Map positions on a 1000 x 640 drawing of the hill-top, not to scale. */
export const ZONES: Record<ZoneId, { x: number; y: number }> = {
  busstand: { x: 92, y: 556 },
  footpath: { x: 78, y: 392 },
  gate: { x: 226, y: 470 },
  security: { x: 332, y: 404 },
  complex: { x: 462, y: 330 },
  lines: { x: 610, y: 392 },
  mahadwaram: { x: 700, y: 278 },
  temple: { x: 800, y: 184 },
  pushkarini: { x: 644, y: 162 },
  laddu: { x: 872, y: 346 },
  annaprasadam: { x: 720, y: 500 },
  medical: { x: 420, y: 512 },
  tonsure: { x: 250, y: 252 },
};

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function dateKey(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function parseKey(k: string) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Smooth, repeatable wiggle in [-1, 1]. */
export const wobble = (t: number, seed: number) =>
  (Math.sin(t * 0.9 + seed * 7.3) + Math.sin(t * 0.37 + seed * 3.1) + Math.sin(t * 1.7 + seed)) / 3;

const HOLIDAYS = ['01-01', '01-14', '01-15', '01-26', '08-15', '10-02', '12-25', '12-31'];
export const isHoliday = (key: string) => HOLIDAYS.includes(key.slice(5));

/** Expected crowd, 0..1, for a day and hour. Peaks late morning and early evening. */
export function crowd(key: string, hour: number) {
  const d = parseKey(key);
  const day = d.getDay();
  let c = 0.2 + 0.32 * Math.exp(-((hour - 10) ** 2) / 10) + 0.26 * Math.exp(-((hour - 18) ** 2) / 9);
  if (day === 0 || day === 6) c += 0.2;
  if (day === 5) c += 0.08;
  if (isHoliday(key)) c += 0.26;
  if (d.getMonth() === 4 || d.getMonth() === 5) c += 0.1;
  c += 0.07 * wobble(d.getDate() * 1.3 + hour * 0.4, 3);
  return clamp(c, 0.08, 1);
}
export const crowdBand = (c: number): 'calm' | 'moderate' | 'busy' => (c < 0.45 ? 'calm' : c < 0.68 ? 'moderate' : 'busy');

export function waitMinutes(type: DarshanType, key: string, hour: number, s: Settings) {
  const load = s.arrivals / s.throughput;
  const gates = 1 + (3 - s.gatesOpen) * 0.11;
  const festival = s.festival ? 1.45 : 1;
  const share = (DEFAULT_SETTINGS.shares[type] / Math.max(s.shares[type], 4)) ** 0.6;
  const raw = DARSHAN[type].base * (0.45 + crowd(key, hour)) * load * gates * festival * share;
  return Math.max(15, Math.round(raw / 5) * 5);
}

export function waitNow(type: DarshanType, now: number, s: Settings) {
  const d = new Date(now);
  return waitMinutes(type, dateKey(d), d.getHours(), s);
}

export function compartments(now: number, s: Settings) {
  const seat = (people: number, i: number) => {
    const count = Math.min(COMPARTMENT_CAP, people);
    return { id: i + 1, fill: count / COMPARTMENT_CAP, count };
  };
  // without the made-up demo crowd, only pilgrims counted by the server are shown
  if (!s.demoCrowd) return s.real.compartments.map(seat);
  const d = new Date(now);
  const pressure = clamp(
    (0.25 + crowd(dateKey(d), d.getHours())) * (s.arrivals / s.throughput) * (s.festival ? 1.3 : 1) * (1 + (3 - s.gatesOpen) * 0.1),
    0,
    1.15,
  );
  return Array.from({ length: 32 }, (_, i) => {
    const made = clamp(pressure * (1.12 - i * 0.012) + 0.24 * wobble(now / 40000 + i * 0.7, i), 0.04, 1);
    return seat(Math.round(made * COMPARTMENT_CAP) + s.real.compartments[i], i);
  });
}

export function liveStats(now: number, s: Settings) {
  const d = new Date(now);
  const inComplex = compartments(now, s).reduce((a, c) => a + c.count, 0);
  const avgWait = waitNow('ssd', now, s);
  if (!s.demoCrowd) return { inQueue: inComplex, inComplex, perHour: s.real.admittedLastHour, darshanToday: s.real.admittedToday, avgWait };
  const inQueue = Math.round(inComplex * 1.38 + 600 * wobble(now / 50000, 9));
  const perHour = Math.round(s.throughput * (0.7 + s.gatesOpen * 0.1) * (0.96 + 0.04 * wobble(now / 20000, 2)));
  const darshanToday = Math.round(s.throughput * 0.82 * (d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600));
  return { inQueue, inComplex, perHour, darshanToday, avgWait };
}

/** The stations pilgrims flow through, with how stretched each one is (0..1.2). */
export function stations(now: number, s: Settings) {
  const comps = compartments(now, s);
  const complex = comps.reduce((a, c) => a + c.fill, 0) / comps.length;
  const load = s.demoCrowd ? s.arrivals / s.throughput : 1;
  const w = (i: number) => (s.demoCrowd ? 0.09 * wobble(now / 25000 + i, i + 11) : 0);
  const gates = 1 + (3 - s.gatesOpen) * 0.22;
  const list: [ZoneId, number][] = [
    ['gate', clamp(complex * 0.8 * gates + w(1), 0.05, 1.2)],
    ['security', clamp(complex * 0.9 * gates + w(2), 0.05, 1.2)],
    ['complex', clamp(complex + w(3), 0.05, 1.2)],
    ['lines', clamp(complex * 0.95 * load + w(4), 0.05, 1.2)],
    ['mahadwaram', clamp(complex * 0.85 * load + w(5), 0.05, 1.2)],
    ['temple', clamp((s.demoCrowd ? 0.62 * load + (s.festival ? 0.18 : 0) : complex) + w(6), 0.05, 1.2)],
    ['laddu', clamp(complex * 0.6 + w(7), 0.05, 1.2)],
  ];
  return list.map(([zone, stress]) => ({ zone, stress }));
}

export function journey(b: Booking, now: number, s: Settings) {
  const total = waitMinutes(b.type, b.date, b.hour, s);
  if (b.status === 'completed') return { stage: 6, progress: 1, left: 0, total, ahead: 0 };
  if (!b.journeyStart) {
    const ahead = Math.round((total / 60) * s.throughput * (s.shares[b.type] / 100));
    return { stage: 0, progress: 0, left: total, total, ahead };
  }
  const elapsed = ((now - b.journeyStart) * (b.journeySpeed ?? 1)) / 60000;
  const progress = clamp(elapsed / total, 0, 1);
  const stage = progress >= 1 ? 6 : 1 + Math.floor(progress * 5);
  const left = Math.max(0, total - elapsed);
  return { stage, progress, left, total, ahead: Math.round((left / 60) * s.throughput * (s.shares[b.type] / 100)) };
}

/** When this pass should reach the reporting gate. */
export function reportTime(b: Booking) {
  const d = parseKey(b.date);
  d.setHours(b.hour, -30, 0, 0);
  return d;
}
export function slotTime(b: Booking) {
  const d = parseKey(b.date);
  d.setHours(b.hour, 0, 0, 0);
  return d;
}
