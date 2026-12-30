/** The bell: what the control room has said, when to set off, and whether the queue is busy. */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Megaphone, Ticket, Timer } from 'lucide-react';
import { nextBooking } from '../lib/assistant';
import { announcementText, useT } from '../lib/i18n';
import { crowdBand, dateKey, journey, reportTime, waitNow } from '../lib/sim';
import { useDB, useNow, useSession } from '../lib/store';

const SEEN = 'ttdsq.seen';
const read = () => Number(localStorage.getItem(SEEN) ?? 0);

export function Notifications() {
  const me = useSession();
  const { t, time, day, duration, lang } = useT();
  const announcements = useDB((d) => d.announcements);
  const settings = useDB((d) => d.settings);
  useDB((d) => d.bookings);
  const now = useNow(15_000);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(read);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  if (!me) return null;
  const booking = nextBooking(me.id);
  const wait = waitNow('ssd', now, settings);
  // the pass reminder, on the day or the day before
  const soon = booking && booking.status === 'booked' && booking.date <= dateKey(new Date(now + 86_400_000)) && journey(booking, now, settings).stage === 0;
  const busy = crowdBand(Math.min(1, wait / 260)) === 'busy';
  const fresh = announcements.filter((a) => a.createdAt > seen).length;

  const toggle = () => {
    if (!open) {
      localStorage.setItem(SEEN, String(Date.now()));
      window.setTimeout(() => setSeen(read()), 4000);
    }
    setOpen(!open);
  };

  return (
    <div ref={box} className="relative">
      <button ref={button} type="button" className="btn-quiet relative !min-h-[2.5rem] !px-2.5" onClick={toggle} aria-expanded={open} aria-label={fresh ? t('n_new', { n: fresh }) : t('n_title')} title={t('n_title')}>
        <Bell className="h-4 w-4" />
        {fresh > 0 && (
          <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-kumkumfill px-1 text-[0.7rem] font-bold text-white">
            {Math.min(9, fresh)}
          </span>
        )}
      </button>
      {open && (
        <section
          aria-label={t('n_title')}
          className="rise fixed inset-x-3 top-16 z-50 max-h-[70vh] overflow-y-auto rounded-2xl border border-line bg-surface p-3 text-left shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96"
        >
          <h2 className="px-1 font-display text-xl">{t('n_title')}</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {soon && (
              <li>
                <Link to="/pilgrim/passes" onClick={() => setOpen(false)} className="flex gap-3 rounded-xl border border-gold/60 bg-raised px-3 py-2.5">
                  <Ticket className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                  <span>
                    {t('n_report', { t: time(reportTime(booking)), type: t(booking.type) })}
                    {booking.date !== dateKey(new Date(now)) && <span className="block text-xs text-muted">{day(reportTime(booking))}</span>}
                  </span>
                </Link>
              </li>
            )}
            {busy && (
              <li>
                <Link to="/pilgrim/queue" onClick={() => setOpen(false)} className="flex gap-3 rounded-xl bg-raised px-3 py-2.5">
                  <Timer className="mt-0.5 h-4 w-4 shrink-0 text-kumkum" aria-hidden="true" />
                  <span>{t('n_busy', { t: duration(wait) })}</span>
                </Link>
              </li>
            )}
            {announcements.slice(0, 5).map((a) => (
              <li key={a.id} className="flex gap-3 rounded-xl bg-raised px-3 py-2.5">
                <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                <span>
                  {announcementText(lang, a)}
                  <span className="block text-xs text-muted">{time(a.createdAt)}</span>
                </span>
              </li>
            ))}
            {!soon && !busy && !announcements.length && <li className="px-1 text-muted">{t('n_none')}</li>}
          </ul>
        </section>
      )}
    </div>
  );
}
