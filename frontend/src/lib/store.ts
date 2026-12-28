import { useEffect, useState, useSyncExternalStore } from 'react';
import type { DB, Prefs, Session } from './types';
import { seed } from './seed';

/**
 * Demo data layer. World data lives in localStorage (shared between tabs, so an
 * admin tab can broadcast to a pilgrim tab). The sign-in lives in sessionStorage
 * so each tab can be a different person. The backend phase replaces this file
 * and actions.ts; screens only talk to those two.
 */
function createStore<T>(key: string, initial: () => T, storage: () => Storage) {
  const read = (): T => {
    try {
      const raw = storage().getItem(key);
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
    if (e.key === key) {
      state = read();
      emit();
    }
  });

  return {
    get: () => state,
    set(next: T | ((prev: T) => T)) {
      state = typeof next === 'function' ? (next as (p: T) => T)(state) : next;
      try {
        storage().setItem(key, JSON.stringify(state));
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

export const db = createStore<DB>('ttdsq.db.v1', seed, () => localStorage);

export const session = createStore<Session | null>('ttdsq.session', () => null, () => sessionStorage);

export const prefs = createStore<Prefs>(
  'ttdsq.prefs',
  () => ({ lang: 'en', theme: 'night', elder: false, sound: true, speak: false }),
  () => localStorage,
);

/** Select a slice of the store. Selectors must return existing references, not new objects. */
export function useDB<T>(select: (d: DB) => T): T {
  return useSyncExternalStore(db.subscribe, () => select(db.get()));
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
