/**
 * Keeps the screens in step with the server: loads what this sign-in may see,
 * and loads it again when the server says something changed.
 */
import { toast } from '../components/ui';
import { ApiError, api, apiIfChanged } from './api';
import { translate } from './i18n';
import { keepPasses } from './offline';
import { db, meta, prefs, session, type Meta } from './store';
import type { DB, Session } from './types';

export interface ServerState extends DB {
  serverTime: number;
  config: Pick<Meta, 'demoMode' | 'demoStaff' | 'demoAdmin' | 'googleClientId' | 'sms'>;
  me: Omit<Session, 'token'> | null;
}

export const fetchState = (token?: string) => api<ServerState>('GET', '/state', undefined, token);

export function applyState({ serverTime, config, me, bookings, ...rest }: ServerState) {
  // journeys are timed on the server's clock; move them onto this device's clock
  const drift = Date.now() - serverTime;
  const mine = bookings.map((b) => (b.journeyStart ? { ...b, journeyStart: b.journeyStart + drift } : b));
  db.set({ ...rest, bookings: mine });
  // only for the person signed in now, so a late answer cannot bring back passes after signing out
  if (me?.role === 'pilgrim' && session.get()?.id === me.id) keepPasses(me.id, mine);
  meta.set({ ready: true, offline: false, ...config });
}

let newest = 0;
/** What is on screen now: whose it is, and the server's tag for it. */
let shown = { token: undefined as string | undefined, etag: '' };

export async function refresh(): Promise<void> {
  const ticket = ++newest;
  const token = session.get()?.token;
  try {
    const reply = await apiIfChanged<ServerState>('/state', shown.token === token ? shown.etag : '', token);
    if (ticket !== newest) return;
    if (reply) {
      shown = { token, etag: reply.etag };
      applyState(reply.data);
    } else if (meta.get().offline) {
      meta.set((m) => ({ ...m, offline: false }));
    }
  } catch (error) {
    if (ticket !== newest) return;
    if (error instanceof ApiError && error.status === 401 && token) return endSession(token);
    meta.set((m) => ({ ...m, offline: true }));
  }
}

/** The server no longer accepts this sign-in. */
export async function endSession(token: string) {
  if (session.get()?.token !== token) return;
  session.set(null);
  toast(translate(prefs.get().lang, 'err_signed_out'), 'info');
  await refresh();
}

let socket: WebSocket | null = null;
let retryIn = 1000;
let retry: number | undefined;
let due: number | undefined;

function soon() {
  window.clearTimeout(due);
  due = window.setTimeout(refresh, 150); // several messages at once mean one reload
}

function connect() {
  window.clearTimeout(retry);
  const previous = socket;
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live`);
  socket = ws;
  previous?.close();
  ws.onopen = () => ws.send(JSON.stringify({ token: session.get()?.token ?? null }));
  ws.onmessage = () => {
    retryIn = 1000;
    soon();
  };
  ws.onclose = () => {
    if (socket !== ws) return;
    retry = window.setTimeout(connect, retryIn);
    retryIn = Math.min(30_000, retryIn * 2);
  };
}

/** Called once, when the app opens. */
export function startSync() {
  void refresh();
  connect();
  let token = session.get()?.token;
  session.subscribe(() => {
    if (session.get()?.token === token) return;
    token = session.get()?.token;
    connect(); // the socket belongs to whoever is signed in
  });
  // the socket cannot always tell us: it may be blocked, or the change may have been made on another
  // copy of the server. The screens still catch up.
  const look = () => document.visibilityState === 'visible' && void refresh();
  window.setInterval(look, 10_000);
  document.addEventListener('visibilitychange', look);
}
