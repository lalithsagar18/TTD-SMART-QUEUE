import { useT } from '../lib/i18n';
import { BOOKING_DAYS, SLOT_HOURS, addDays, crowd, crowdBand, dateKey, isHoliday } from '../lib/sim';
import { BAND_STYLE } from './ui';

/** Average expected crowd across the day's slots. */
export const dayCrowd = (key: string) => SLOT_HOURS.reduce((a, h) => a + crowd(key, h), 0) / SLOT_HOURS.length;

export function CrowdCalendar({ value, onChange, days = BOOKING_DAYS }: { value: string; onChange: (key: string) => void; days?: number }) {
  const { t, lang } = useT();
  const today = new Date();
  const lead = today.getDay(); // empty cells before today in the first week
  const dates = Array.from({ length: days }, (_, i) => addDays(today, i));
  const week = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(lang === 'en' ? 'en-IN' : `${lang}-IN`, { weekday: 'short' }).format(new Date(2023, 0, 1 + i)),
  );

  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {week.map((w) => (
          <span key={w} className="pb-1 text-center text-xs font-semibold text-muted">
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={i} />
        ))}
        {dates.map((d) => {
          const key = dateKey(d);
          const load = dayCrowd(key);
          const band = crowdBand(load);
          const selected = key === value;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onChange(key)}
              aria-pressed={selected}
              className={`relative flex min-h-[3.25rem] flex-col items-center justify-center overflow-hidden rounded-xl border transition ${
                selected ? 'border-gold bg-goldfill text-ongold' : 'border-line hover:border-gold'
              }`}
            >
              <span className="text-base font-bold leading-none">{d.getDate()}</span>
              <span className="text-[0.65rem] leading-tight opacity-80">
                {new Intl.DateTimeFormat(lang === 'en' ? 'en-IN' : `${lang}-IN`, { month: 'short' }).format(d)}
              </span>
              <span className={`absolute inset-x-0 bottom-0 ${BAND_STYLE[band].dot}`} style={{ height: `${3 + load * 6}px` }} />
              {isHoliday(key) && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-kumkum" />}
              {/* said after the date, so what is heard starts with what is seen */}
              <span className="sr-only">
                , {t(band)}
                {isHoliday(key) ? `, ${t('holiday')}` : ''}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-sm text-muted">
        {(['calm', 'moderate', 'busy'] as const).map((b) => (
          <span key={b} className="inline-flex items-center gap-1.5">
            <span className={`h-1.5 w-5 rounded ${BAND_STYLE[b].dot}`} />
            {t(b)}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-kumkum" />
          {t('holiday')}
        </span>
      </div>
    </div>
  );
}
