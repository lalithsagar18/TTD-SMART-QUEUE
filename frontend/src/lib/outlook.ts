/** What the control room could do, and what the demo model expects next. */
import type { Key } from './i18n';
import { COMPARTMENT_CAP, compartments, dateKey, liveStats, waitMinutes, waitNow } from './sim';
import type { Settings, Tunable } from './types';

export interface Suggestion {
  key: Key;
  vars?: Record<string, number>;
  patch: Partial<Tunable>;
  /** the slotted darshan wait before and after, in minutes */
  base: number;
  wait: number;
}

/** The one change that would shorten the wait the most at that moment, if any is worth it. */
export function suggestion(s: Settings, at: number): Suggestion | null {
  const base = waitNow('ssd', at, s);
  const options: Omit<Suggestion, 'base' | 'wait'>[] = [];
  if (s.gatesOpen < 6) options.push({ key: 'c_openGateN', vars: { n: s.gatesOpen + 1 }, patch: { gatesOpen: s.gatesOpen + 1 } });
  if (s.arrivals > s.throughput * 0.85) options.push({ key: 'c_slowTokens', patch: { arrivals: Math.round((s.arrivals * 0.88) / 100) * 100 } });
  const best = options.map((o) => ({ ...o, base, wait: waitNow('ssd', at, { ...s, ...o.patch }) })).sort((a, b) => a.wait - b.wait)[0];
  return best && base - best.wait >= 5 ? best : null;
}

/** The queue some hours ahead: the model's crowd with today's settings. */
export function ahead(now: number, hours: number, s: Settings) {
  const at = now + hours * 3_600_000;
  const model = { ...s, demoCrowd: true };
  const when = new Date(at);
  const filled = compartments(at, model).reduce((a, c) => a + c.count, 0) / (32 * COMPARTMENT_CAP);
  return { at, inQueue: liveStats(at, model).inQueue, filled, wait: waitMinutes('ssd', dateKey(when), when.getHours(), s) };
}

export const crowdLevel = (filled: number): 'calm' | 'moderate' | 'busy' => (filled > 0.85 ? 'busy' : filled > 0.6 ? 'moderate' : 'calm');
