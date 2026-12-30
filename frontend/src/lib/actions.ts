/**
 * Everything the screens can change. Each function is one call to the server,
 * which decides whether it is allowed; then the screens reload what they show.
 */
import { ApiError, api } from './api';
import { forgetPasses } from './offline';
import { deviceKey } from './device';
import { db, emptyDB, session } from './store';
import { applyState, endSession, fetchState, refresh } from './sync';
import type { Alert, Booking, DarshanType, Person, Role, Session, Settings, Tunable, ZoneId } from './types';

async function act<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const token = session.get()?.token;
  try {
    const result = await api<T>(method, path, body, token);
    await refresh();
    return result;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && token) await endSession(token);
    else void refresh(); // for example a slot that filled up: show how things stand now
    throw error;
  }
}

/* ---------- sign-in ---------- */

export interface Auth {
  token: string;
  user: Omit<Session, 'token'>;
}

export const requestOtp = (mobile: string) => api<{ sent: boolean; demoCode?: string }>('POST', '/auth/otp', { mobile });
export const verifyOtp = (mobile: string, code: string, name: string) =>
  api<Auth | { needsName: true }>('POST', '/auth/verify', { mobile, code, name, device: deviceKey() });
export const staffSignIn = (loginId: string, password: string) =>
  api<Auth>('POST', '/auth/staff', { loginId, password, device: deviceKey() });
export const googleSignIn = (credential: string) => api<Auth>('POST', '/auth/google', { credential, device: deviceKey() });
export const demoSignIn = (role: Role) => api<Auth>('POST', '/auth/demo', { role, device: deviceKey() });

/** Loads what this sign-in can see first, so its first screen is not empty. Call the result to step in. */
export async function prepare({ token, user }: Auth) {
  const state = await fetchState(token);
  return () => {
    applyState(state);
    session.set({ ...user, token });
    void refresh();
  };
}

export async function signOut() {
  const token = session.get()?.token;
  session.set(null);
  // nothing of this person's stays on screen or on the phone
  forgetPasses();
  db.set(({ settings, announcements }) => ({ ...emptyDB(), settings, announcements }));
  if (token) await api('POST', '/auth/signout', undefined, token).catch(() => {});
  await refresh();
}

/* ---------- pilgrim ---------- */

export async function createBooking(input: { type: DarshanType; date: string; hour: number; people: Person[] }) {
  return (await act<{ booking: Booking }>('POST', '/bookings', input)).booking;
}
export const cancelBooking = (id: string) => act('POST', `/bookings/${id}/cancel`);
/** The sped-up walk through the queue, available in demo mode only. */
export const demoJourney = (id: string, action: 'start' | 'reset' | 'complete') => act('POST', `/demo/bookings/${id}/journey`, { action });
export const raiseSOS = (kind: 'Medical' | 'Lost person' | 'Safety', zone: ZoneId) => act('POST', '/sos', { kind, zone });
export const addFeedback = (feedback: { rating: number; tags: string[]; comment: string }) => act('POST', '/feedback', feedback);
export const addMember = (member: { name: string; relation: string; zone: ZoneId }) => act('POST', '/family', member);
export const removeMember = (id: string) => act('DELETE', `/family/${id}`);
export const moveMember = (id: string, zone: ZoneId) => act('POST', `/family/${id}/zone`, { zone });
export const setMissing = (id: string, missing: boolean) => act('POST', `/family/${id}/missing`, { missing });

/* ---------- gate ---------- */

export interface GateReply {
  ok: boolean;
  reason: string;
  note: string;
  params: Record<string, string | number | boolean>;
  booking: Booking | null;
}

/** `confirmed` says the photo ID was checked, which a typed code needs. */
export const verifyPass = (code: string, gate: string, confirmed = false) =>
  act<GateReply>('POST', '/gate/verify', { code: code.slice(0, 200), gate, confirmed });

/* ---------- control room ---------- */

export const addAlert = (alert: Pick<Alert, 'level' | 'title' | 'zone'>) => act('POST', '/admin/alerts', alert);
export const setAlert = (id: string, patch: { status?: Alert['status']; assignee?: string | null }) => act('PATCH', `/admin/alerts/${id}`, patch);
export const broadcast = (message: { text: string } | { preset: string }) => act('POST', '/admin/announcements', message);
export const findBookings = (q: string, status: string, offset: number) =>
  api<{ total: number; bookings: Booking[] }>('GET', `/admin/bookings?${new URLSearchParams({ q, status, offset: String(offset) })}`, undefined, session.get()?.token);
export const updateSettings = (patch: Partial<Tunable & Pick<Settings, 'demoCrowd'>>) => act('PATCH', '/admin/settings', patch);
export const resetSettings = () => act('POST', '/admin/settings/reset');
export const patchStaff = (id: string, patch: { zone?: ZoneId; onDuty?: boolean }) => act('PATCH', `/admin/team/${id}`, patch);
export const resetDemo = () => act('POST', '/admin/reset');
