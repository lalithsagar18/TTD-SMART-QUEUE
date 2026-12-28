/**
 * Everything the screens can change. This is the contract for the backend phase:
 * each function here becomes an API call. Sign-in is a demo and checks no real
 * credentials.
 */
import { db, session } from './store';
import { DARSHAN, dateKey, parseKey, DEFAULT_SETTINGS } from './sim';
import { formatDay } from './i18n';
import { DEMO_PILGRIM, seed } from './seed';
import type { Alert, Booking, DarshanType, Feedback, Member, Person, Role, Settings, StaffMember, ZoneId } from './types';

export const DEMO_OTP = '108108';
export const DEMO_STAFF = { id: 'SEVA-104', name: 'Ravi' };
export const DEMO_ADMIN = { id: 'CTRL-001', name: 'Control room' };

const uid = () => Math.random().toString(36).slice(2, 10);

export function findUser(mobile: string) {
  return db.get().users.find((u) => u.id === mobile);
}

export function signInPilgrim(mobile: string, name?: string) {
  let user = findUser(mobile);
  if (!user) {
    user = { id: mobile, name: (name ?? '').trim() || 'Devotee' };
    db.set((d) => ({ ...d, users: [...d.users, user!] }));
  }
  session.set({ role: 'pilgrim', id: user.id, name: user.name });
}

export function signInDemo(role: Role) {
  if (role === 'pilgrim') signInPilgrim(DEMO_PILGRIM.id, DEMO_PILGRIM.name);
  else {
    const who = role === 'staff' ? DEMO_STAFF : DEMO_ADMIN;
    session.set({ role, id: who.id, name: who.name });
  }
}

export function signOut() {
  session.set(null);
}

export function createBooking(input: { owner: string; type: DarshanType; date: string; hour: number; people: Person[] }): Booking {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = 'TTD-' + Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
  const booking: Booking = {
    ...input,
    id: uid(),
    code,
    amount: DARSHAN[input.type].price * input.people.length,
    status: 'booked',
    createdAt: Date.now(),
    compartment: 1 + Math.floor(Math.random() * 32),
  };
  db.set((d) => ({ ...d, bookings: [booking, ...d.bookings] }));
  return booking;
}

const patchBooking = (id: string, patch: Partial<Booking>) =>
  db.set((d) => ({ ...d, bookings: d.bookings.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));

export const cancelBooking = (id: string) => patchBooking(id, { status: 'cancelled', journeyStart: undefined });
export const startJourney = (id: string, speed: number) =>
  patchBooking(id, { status: 'checkedIn', journeyStart: Date.now(), journeySpeed: speed });
export const resetJourney = (id: string) => patchBooking(id, { status: 'booked', journeyStart: undefined });
export const completeBooking = (id: string) => patchBooking(id, { status: 'completed' });

export function verifyPass(raw: string, gate: string): { ok: boolean; note: string; booking?: Booking } {
  const code = raw.trim().toUpperCase();
  const booking = db.get().bookings.find((b) => b.code === code);
  let ok = false;
  let note: string;
  if (!booking) note = 'No pass has this code. Check the letters and try again.';
  else if (booking.status === 'cancelled') note = 'This pass was cancelled.';
  else if (booking.status === 'completed') note = 'Darshan is already completed on this pass.';
  else if (booking.status === 'checkedIn') note = 'This pass has already been checked in.';
  else if (booking.date !== dateKey(new Date())) note = `This pass is for ${formatDay('en', parseKey(booking.date))}, not today.`;
  else {
    ok = true;
    note = `Admit ${booking.people.length}. Send to compartment ${booking.compartment}.`;
    startJourney(booking.id, 1);
  }
  db.set((d) => ({ ...d, scans: [{ id: uid(), code, at: Date.now(), ok, note, gate }, ...d.scans].slice(0, 60) }));
  return { ok, note, booking: db.get().bookings.find((b) => b.code === code) };
}

export function addAlert(a: Pick<Alert, 'level' | 'title' | 'zone' | 'source'>) {
  db.set((d) => ({ ...d, alerts: [{ ...a, id: uid(), createdAt: Date.now(), status: 'open' as const }, ...d.alerts].slice(0, 60) }));
}
export function setAlert(id: string, patch: Partial<Alert>) {
  db.set((d) => ({ ...d, alerts: d.alerts.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
}
export function raiseSOS(who: string, zone: ZoneId, kind: string) {
  addAlert({ level: 'critical', title: `${kind}: help requested by ${who}`, zone, source: 'pilgrim' });
}

export function broadcast(text: string) {
  const clean = text.trim();
  if (!clean) return;
  db.set((d) => ({ ...d, announcements: [{ id: uid(), text: clean, createdAt: Date.now() }, ...d.announcements].slice(0, 30) }));
}

export function updateSettings(patch: Partial<Settings>) {
  db.set((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
}
export const resetSettings = () => updateSettings(DEFAULT_SETTINGS);

export function addFeedback(f: Omit<Feedback, 'id' | 'createdAt'>) {
  db.set((d) => ({ ...d, feedback: [{ ...f, id: uid(), createdAt: Date.now() }, ...d.feedback] }));
}

export function addMember(m: Omit<Member, 'id' | 'missing'>) {
  db.set((d) => ({ ...d, family: [...d.family, { ...m, id: uid(), missing: false }] }));
}
export function removeMember(id: string) {
  db.set((d) => ({ ...d, family: d.family.filter((m) => m.id !== id) }));
}
export function setMissing(id: string, missing: boolean) {
  const m = db.get().family.find((x) => x.id === id);
  if (!m) return;
  db.set((d) => ({ ...d, family: d.family.map((x) => (x.id === id ? { ...x, missing } : x)) }));
  if (missing) addAlert({ level: 'critical', title: `Missing family member: ${m.name} (${m.relation})`, zone: m.zone, source: 'pilgrim' });
}

export function patchStaff(id: string, patch: Partial<StaffMember>) {
  db.set((d) => ({ ...d, staff: d.staff.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
}

export function resetDemo() {
  db.set(seed());
}
