import { useT } from '../lib/i18n';
import { SLOT_HOURS, crowd, crowdBand, dateKey, waitMinutes } from '../lib/sim';
import { useDB } from '../lib/store';
import type { DarshanType } from '../lib/types';
import { BAND_STYLE } from './ui';

/** Time slots laid out along the sun's path, from before dawn to night. */
export function SunArc({ date, type, value, onChange }: { date: string; type: DarshanType; value: number | null; onChange: (h: number) => void }) {
  const { t, hour, duration } = useT();
  const settings = useDB((d) => d.settings);
  const now = new Date();
  const passed = (h: number) => date === dateKey(now) && h <= now.getHours();

  const point = (i: number) => {
    const angle = Math.PI - (i / (SLOT_HOURS.length - 1)) * Math.PI;
    return { x: 50 + 43 * Math.cos(angle), y: 86 - 74 * Math.sin(angle) };
  };
  const chosen = value === null ? -1 : SLOT_HOURS.indexOf(value);
  const sun = chosen >= 0 ? point(chosen) : null;

  return (
    <div>
      <div className="relative mx-auto aspect-[2/1.15] w-full max-w-2xl" role="radiogroup" aria-label={t('stepTime')}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M7 86 C7 45 26 12 50 12 C74 12 93 45 93 86" fill="none" stroke="rgb(var(--line))" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeDasharray="5 7" />
          <path d="M0 92 H100" stroke="rgb(var(--line))" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>

        {sun && (
          <span
            aria-hidden="true"
            className="absolute h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-700 sm:h-24 sm:w-24"
            style={{ left: `${sun.x}%`, top: `${sun.y}%`, background: 'radial-gradient(circle, rgb(255 214 110 / 0.85) 0%, rgb(255 170 40 / 0.35) 45%, transparent 70%)' }}
          />
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-[12%] text-center">
          {value === null ? (
            <p className="text-muted">{t('stepTime')}</p>
          ) : (
            <>
              <p className="font-display text-4xl sm:text-6xl">{hour(value)}</p>
              <p className="text-sm text-muted">
                {t('expectedWait')}: <strong className="text-ink">{duration(waitMinutes(type, date, value, settings))}</strong>
              </p>
              <p className={`text-sm font-bold ${BAND_STYLE[crowdBand(crowd(date, value))].text}`}>{t(crowdBand(crowd(date, value)))}</p>
            </>
          )}
        </div>

        {SLOT_HOURS.map((h, i) => {
          const p = point(i);
          const band = crowdBand(crowd(date, h));
          const selected = value === h;
          return (
            <button
              key={h}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${hour(h)}, ${t(band)}`}
              disabled={passed(h)}
              onClick={() => onChange(h)}
              className={`absolute flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-[3px] text-[0.65rem] font-bold leading-none transition disabled:opacity-30 sm:h-14 sm:w-14 sm:text-xs ${
                selected ? 'scale-110 border-gold bg-goldfill text-ongold' : `${BAND_STYLE[band].ring} bg-surface hover:scale-110`
              }`}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            >
              {hour(h)}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex justify-center gap-4 text-sm text-muted">
        {(['calm', 'moderate', 'busy'] as const).map((b) => (
          <span key={b} className="inline-flex items-center gap-1.5">
            <span className={`h-3 w-3 rounded-full ${BAND_STYLE[b].dot}`} />
            {t(b)}
          </span>
        ))}
      </div>
    </div>
  );
}
