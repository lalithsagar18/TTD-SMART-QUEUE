/**
 * Working without a network, and living on the home screen. A service worker (written at build
 * time from service-worker.js) keeps the app itself, and a pilgrim's unused passes are kept here.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { dateKey } from './sim';
import type { Booking } from './types';

const KEY = 'ttdsq.passes';

/** Keep this pilgrim's unused passes on the phone. Signing out removes them. */
export function keepPasses(owner: string, bookings: Booking[]) {
  const mine = bookings.filter((b) => b.owner === owner && (b.status === 'booked' || b.status === 'checkedIn') && b.qr);
  try {
    if (mine.length) localStorage.setItem(KEY, JSON.stringify(mine));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode or full storage: passes then need the network */
  }
}

/** The kept passes that can still be used, soonest first. */
export function keptPasses(): Booking[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Booking[];
    const today = dateKey(new Date());
    return saved.filter((b) => b.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour);
  } catch {
    return [];
  }
}

export function forgetPasses() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing was kept */
  }
}

export function registerShell() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const register = () => void navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

/** True once the app itself is stored on this phone. */
export function useShellReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void navigator.serviceWorker?.ready.then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

type InstallEvent = Event & { prompt: () => Promise<unknown> };
let offer: InstallEvent | null = null;
const watchers = new Set<() => void>();
const offered = (next: InstallEvent | null) => {
  offer = next;
  watchers.forEach((watch) => watch());
};
// the browser makes this offer early, before any screen is ready to show a button
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offered(e as InstallEvent);
});
window.addEventListener('appinstalled', () => offered(null));

/** A function that asks to install the app, or null where the browser does not offer it. */
export function useInstall() {
  const event = useSyncExternalStore(
    (watch) => {
      watchers.add(watch);
      return () => {
        watchers.delete(watch);
      };
    },
    () => offer,
  );
  if (!event) return null;
  return () => {
    offered(null);
    void event.prompt();
  };
}
