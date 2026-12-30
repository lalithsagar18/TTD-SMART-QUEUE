import { useEffect, useState, useSyncExternalStore } from 'react';
import type { DB, Prefs, Session } from './types';
import { DEFAULT_SETTINGS } from './sim';

/**
 * What the screens read. `db` is a copy of what the server lets this sign-in see,
 * held in memory only. The sign-in lives in sessionStorage so each tab can be a
 * different person, with a spare copy so a phone's app can be closed and reopened;
 * choices such as language are remembered on the device.
 */
function createStore<T>(initial: () => T, saved?: { key: string; storage: () => Storage }) {
  const read = (): T => {
    try {
      const raw = saved?.storage().getItem(saved.key);
      if (raw) return JSON.parse(raw) as T;
    } catch {
      /* corrupted or blocked storage: start fresh */
    }
    return initial();
  };
  let state = read();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  window.addEventListener('storage', (e) => {
    if (saved && e.key === saved.key) {
      state = read();
      emit();
    }
  });

  return {
    get: () => state,
    set(next: T | ((prev: T) => T)) {
      state = typeof next === 'function' ? (next as (p: T) => T)(state) : next;
      try {
        saved?.storage().setItem(saved.key, JSON.stringify(state));
      } catch {
        /* private mode: keep working in memory */
      }
      emit();
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
  };
}

export const emptyDB = (): DB => ({
  bookings: [],
  alerts: [],
  announcements: [],
  scans: [],
  family: [],
  staff: [],
  feedback: [],
  audit: [],
  settings: {
    ...DEFAULT_SETTINGS,
    demoCrowd: false,
    real: { compartments: Array<number>(32).fill(0), admittedToday: 0, completedToday: 0, admittedLastHour: 0 },
  },
});

export const db = createStore<DB>(emptyDB);

export interface Meta {
  ready: boolean;
  offline: boolean;
  demoMode: boolean;
  demoStaff?: { id: string; name: string };
  demoAdmin?: { id: string; name: string };
}
export const meta = createStore<Meta>(() => ({ ready: false, offline: false, demoMode: false }));

const SIGN_IN = 'ttdsq.session.v2';
/** The sign-in kept for when the app is closed: a pilgrim's or a gate phone's, never the control room's. */
const KEPT = 'ttdsq.session.kept';
const readKept = (): Session | null => {
  try {
    return JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Session | null;
  } catch {
    return null;
  }
};
// in a browser each tab is its own person; the installed app, or a phone with no network, opens where it left off
const reopens = () =>
  !navigator.onLine || window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

const tab = createStore<Session | null>(
  () => {
    const kept = reopens() ? readKept() : null;
    try {
      if (kept) sessionStorage.setItem(SIGN_IN, JSON.stringify(kept));
    } catch {
      /* private mode: keep working in memory */
    }
    return kept;
  },
  { key: SIGN_IN, storage: () => sessionStorage },
);

export const session = {
  get: tab.get,
  subscribe: tab.subscribe,
  set(next: Session | null) {
    const before = tab.get();
    tab.set(next);
    try {
      if (next && next.role !== 'admin') localStorage.setItem(KEPT, JSON.stringify(next));
      // signing out forgets this sign-in only, not one made since in another tab
      else if (before && readKept()?.token === before.token) localStorage.removeItem(KEPT);
    } catch {
      /* private mode: the sign-in then lasts as long as the tab */
    }
  },
};

export const prefs = createStore<Prefs>(() => ({ lang: 'en', theme: 'night', elder: false, sound: true, speak: false }), {
  key: 'ttdsq.prefs',
  storage: () => localStorage,
});

/** Select a slice of the store. Selectors must return existing references, not new objects. */
export function useDB<T>(select: (d: DB) => T): T {
  return useSyncExternalStore(db.subscribe, () => select(db.get()));
}
export function useMeta() {
  return useSyncExternalStore(meta.subscribe, meta.get);
}
export function useSession() {
  return useSyncExternalStore(session.subscribe, session.get);
}
export function usePrefs() {
  return useSyncExternalStore(prefs.subscribe, prefs.get);
}

/** Current time that re-renders every `ms`. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}
