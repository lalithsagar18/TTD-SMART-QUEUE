/**
 * Checking passes with no network. A gate phone keeps the server's public key and the codes already
 * used or cancelled (no names or numbers). It can tell a real pass from a made-up one by the signature
 * in the QR, apply the same time window as the server, and report what it let in once it is back online.
 */
import { ApiError, api } from './api';
import { session } from './store';

const KEY = 'ttdsq.gate';
const EARLY = 60 * 60_000; // the same window as the server's rules
const LATE = 30 * 60_000;
const SLOT = 2 * 3_600_000;

export interface Queued {
  raw: string;
  code: string;
  gate: string;
  offlineAt: number;
}

interface Kept {
  publicKey: string;
  used: string[];
  cancelled: string[];
  syncedAt: number;
  /** server clock minus this phone's clock */
  offset: number;
  queue: Queued[];
  /** codes this phone let in while offline */
  admitted: string[];
}

export interface Checked {
  ok: boolean;
  reason: string;
  params: Record<string, string | number | boolean>;
  code: string;
}

const empty = (): Kept => ({ publicKey: '', used: [], cancelled: [], syncedAt: 0, offset: 0, queue: [], admitted: [] });

export function kept(): Kept {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...empty(), ...(JSON.parse(raw) as Partial<Kept>) };
  } catch {
    /* blocked or damaged storage: start again */
  }
  return empty();
}

function save(next: Kept) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode: offline checking is simply not available */
  }
}

/** A pass the server has just dealt with is refused here too, if the network drops before the next update. */
export function rememberUsed(code: string) {
  const now = kept();
  if (!now.used.includes(code)) save({ ...now, used: [...now.used, code] });
}

/** Fetches the key and the used and cancelled codes, so this phone is ready if the network drops. */
export async function prepareOffline(): Promise<boolean> {
  const token = session.get()?.token;
  if (!token) return false;
  const data = await api<{ publicKey: string; serverTime: number; used: string[]; cancelled: string[] }>('GET', '/gate/key', undefined, token);
  const now = kept();
  save({ ...now, publicKey: data.publicKey, used: data.used, cancelled: data.cancelled, syncedAt: Date.now(), offset: data.serverTime - Date.now() });
  return true;
}

const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

function fromBase32(text: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const c of text) {
    const value = alphabet.indexOf(c);
    if (value < 0) throw new Error('not base32');
    buffer = ((buffer << 5) | value) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

async function genuine(publicKey: string, body: string, signature: string) {
  const bytes = fromBase32(signature);
  if (bytes.length !== 64 || !publicKey) return false;
  const key = await crypto.subtle.importKey('spki', fromBase64(publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes, new TextEncoder().encode(body));
}

/** Decide about a scanned QR using only what this phone holds. An admission is queued to report later. */
export async function checkOffline(raw: string, gate: string): Promise<Checked> {
  const state = kept();
  const text = raw.trim().toUpperCase();
  const no = (reason: string, code = '', params: Checked['params'] = {}): Checked => ({ ok: false, reason, params, code });
  if (!text.startsWith('TTDSQ')) return no('offline_typed', text.slice(0, 40)); // a typed code cannot be proved
  const parts = text.split(':');
  if (parts[0] !== 'TTDSQ2') return no('old_code');
  if (parts.length !== 7) return no('unreadable');
  const [, code, day, hourText, people, compartment, signature] = parts;
  if (!(await genuine(state.publicKey, parts.slice(0, 6).join(':'), signature).catch(() => false))) return no('forged', code);

  const at = Date.now() + state.offset;
  const hour = Number(hourText);
  const date = `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}`;
  const start = Date.parse(`${date}T${String(hour).padStart(2, '0')}:00:00+05:30`);
  const window = { date, hour, opens: start - EARLY, closes: start + SLOT + LATE };
  if (state.cancelled.includes(code)) return no('cancelled', code);
  if (state.used.includes(code) || state.admitted.includes(code)) return no('used', code);
  if (at < window.opens) return no('early', code, window);
  if (at > window.closes) return no('late', code, window);

  save({ ...state, admitted: [...state.admitted, code].slice(-2000), queue: [...state.queue, { raw: text, code, gate, offlineAt: Math.round(at) }] });
  return { ok: true, reason: 'admit', params: { count: Number(people), compartment: Number(compartment), offline: true }, code };
}

/** Report what was let in while offline. Returns how many the server says should not have been. */
export async function reportOffline(): Promise<{ sent: number; conflicts: number }> {
  const token = session.get()?.token;
  let sent = 0;
  let conflicts = 0;
  if (!token) return { sent, conflicts };
  for (const item of kept().queue) {
    try {
      const reply = await api<{ ok: boolean }>('POST', '/gate/verify', { code: item.raw, gate: item.gate, offlineAt: item.offlineAt }, token);
      if (!reply.ok) conflicts++;
    } catch (error) {
      // the server refused the report itself (too old): drop it. Anything else: keep it for later
      if (!(error instanceof ApiError) || error.status !== 400) break;
      conflicts++;
    }
    sent++;
    const now = kept();
    save({ ...now, queue: now.queue.filter((q) => q.offlineAt !== item.offlineAt || q.code !== item.code) });
  }
  return { sent, conflicts };
}
