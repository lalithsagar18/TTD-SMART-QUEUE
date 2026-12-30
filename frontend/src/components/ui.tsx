import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { Moon, Sun, X } from 'lucide-react';
import { errorText, useT } from '../lib/i18n';
import { prefs, usePrefs } from '../lib/store';
import type { Lang } from '../lib/types';

/* ---------- tiny global UI state: toasts, the emergency dialog and the helper ---------- */
type Toast = { id: number; text: string; tone: 'ok' | 'bad' | 'info' };
export type Helper = 'none' | 'chat' | 'voice';
let ui: { toasts: Toast[]; sos: boolean; helper: Helper } = { toasts: [], sos: false, helper: 'none' };
const listeners = new Set<() => void>();
const update = (patch: Partial<typeof ui>) => {
  ui = { ...ui, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const useUI = () => useSyncExternalStore(subscribe, () => ui);
export const setSOS = (sos: boolean) => update({ sos });
export const setHelper = (helper: Helper) => update({ helper });
let toastId = 0;
export function toast(text: string, tone: Toast['tone'] = 'ok') {
  const id = ++toastId;
  update({ toasts: [...ui.toasts, { id, text, tone }] });
  window.setTimeout(() => update({ toasts: ui.toasts.filter((t) => t.id !== id) }), 4200);
}

/** Tell the person why something they did failed, in their language. */
export const report = (error: unknown) => toast(errorText(prefs.get().lang, error), 'bad');

export function Toasts() {
  const { toasts } = useUI();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[80] flex flex-col items-center gap-2 px-3" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`rise pointer-events-auto max-w-md rounded-xl border bg-raised px-4 py-3 text-sm font-medium shadow-2xl ${
            t.tone === 'ok' ? 'border-tulasi' : t.tone === 'bad' ? 'border-kumkum' : 'border-gold'
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(92vw,32rem)] rounded-3xl border border-line bg-surface p-0 text-ink backdrop:bg-black/70"
    >
      {open && (
        <div className="p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <h2 className="font-display text-2xl">{title}</h2>
            <button type="button" className="btn-quiet !min-h-0 !p-2" onClick={onClose} aria-label={t('close')}>
              <X className="h-5 w-5" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** Arrow keys move through a set of radio buttons and choose, as they do with the browser's own. */
export function radioKeys(e: KeyboardEvent<HTMLElement>) {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  if (!step) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')];
  const at = all.indexOf(document.activeElement as HTMLButtonElement);
  if (at < 0) return;
  e.preventDefault();
  const next = all[(at + step + all.length) % all.length];
  next.focus();
  next.click();
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className = '',
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={radioKeys} className={`flex gap-1 rounded-full border border-line bg-bg/50 p-1 ${className}`}>
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          // Tab stops at the chosen one, or at the first if none is; the arrow keys do the rest
          tabIndex={value === o.value || (i === 0 && !options.some((x) => x.value === value)) ? 0 : -1}
          onClick={() => onChange(o.value)}
          className={`min-h-[2.5rem] flex-1 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition ${
            value === o.value ? 'bg-goldfill text-ongold' : 'text-muted hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label, help }: { on: boolean; onChange: (v: boolean) => void; label: string; help?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between gap-4 py-3 text-left">
      <span>
        <span className="block font-semibold">{label}</span>
        {help && <span className="block text-sm text-muted">{help}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full border transition ${on ? 'border-transparent bg-goldfill' : 'border-line bg-bg'}`}>
        <span className={`absolute top-1 h-[1.1rem] w-[1.1rem] rounded-full transition-all ${on ? 'left-6 bg-ongold' : 'left-1 bg-muted'}`} />
      </span>
    </button>
  );
}

export const LANGS: { value: Lang; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'te', label: 'తెలుగు' },
  { value: 'hi', label: 'हिंदी' },
];

export function LangSelect({ className = '' }: { className?: string }) {
  const { lang } = usePrefs();
  const { t } = useT();
  return (
    <select
      aria-label={t('language')}
      value={lang}
      onChange={(e) => prefs.set((p) => ({ ...p, lang: e.target.value as Lang }))}
      className={`min-h-[2.5rem] rounded-full border border-line bg-surface px-3 text-sm font-semibold text-ink ${className}`}
    >
      {LANGS.map((l) => (
        <option key={l.value} value={l.value}>
          {l.label}
        </option>
      ))}
    </select>
  );
}

export function ThemeButton() {
  const { theme } = usePrefs();
  const { t } = useT();
  const other = t(theme === 'night' ? 'dawn' : 'night');
  return (
    <button
      type="button"
      className="btn-line !min-h-[2.5rem] !w-10 !px-0"
      onClick={() => prefs.set((p) => ({ ...p, theme: p.theme === 'night' ? 'day' : 'night' }))}
      aria-label={`${t('look')}: ${other}`}
      title={`${t('look')}: ${other}`}
    >
      {theme === 'night' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="title">{title}</h1>
        {sub && <p className="mt-2 text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export const BAND_STYLE = {
  calm: { dot: 'bg-tulasi', text: 'text-tulasi', ring: 'border-tulasi' },
  moderate: { dot: 'bg-goldfill', text: 'text-gold', ring: 'border-gold' },
  busy: { dot: 'bg-kumkum', text: 'text-kumkum', ring: 'border-kumkum' },
} as const;
