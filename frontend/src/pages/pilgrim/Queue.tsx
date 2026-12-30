import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing } from 'lucide-react';
import { Diya } from '../../components/Art';
import { CalendarButton } from '../../components/CalendarButton';
import { BAND_STYLE, PageHead, toast } from '../../components/ui';
import { nextBooking } from '../../lib/assistant';
import { formatNumber, useT } from '../../lib/i18n';
import { leaveTime } from '../../lib/reminders';
import { COMPARTMENT_CAP, TYPES, compartments, journey, liveStats, waitNow } from '../../lib/sim';
import { useDB, useNow, useSession } from '../../lib/store';

export function Queue() {
  const me = useSession()!;
  const { t, duration, time } = useT();
  const settings = useDB((d) => d.settings);
  useDB((d) => d.bookings);
  const now = useNow(2000);
  const booking = nextBooking(me.id);
  const stats = liveStats(now, settings);
  const list = compartments(now, settings);
  const mine = booking?.compartment;
  const j = booking ? journey(booking, now, settings) : null;

  const [reminding, setReminding] = useState(false);

  // the app reminds by itself while open; this asks to do so as a phone notification too
  const remind = async () => {
    if (!booking) return;
    if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission().catch(() => {});
    setReminding(true);
    toast(t('reminderOn', { t: time(leaveTime(booking)) }));
  };

  return (
    <div>
      <PageHead title={t('complexTitle')} sub={t('complexSub')} />

      <dl className="mb-6 grid grid-cols-2 gap-x-6 gap-y-3 border-y border-line py-4 sm:grid-cols-3">
        <div>
          <dt className="text-sm text-muted">{t('inQueueNow')}</dt>
          <dd className="font-display text-3xl tabular-nums">{formatNumber(stats.inQueue)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{t('ssd')}</dt>
          <dd className="font-display text-3xl">{duration(stats.avgWait)}</dd>
        </div>
        {booking && j && (
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-sm text-muted">
              {t(booking.status === 'checkedIn' ? 'yourWait' : 'gateToDarshan')} ({t('compartment', { n: booking.compartment })})
            </dt>
            <dd className="font-display text-3xl">{duration(j.left)}</dd>
          </div>
        )}
      </dl>
      {settings.demoCrowd && <p className="-mt-4 mb-5 text-sm text-muted">{t('crowdNote')}</p>}

      {/* what joining each queue now would mean */}
      <ul className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TYPES.map((type) => {
          const wait = waitNow(type, now, settings);
          const share = (stats.inQueue * settings.shares[type]) / 100;
          return (
            <li key={type}>
              <Link to={`/pilgrim/book?type=${type}`} className="panel flex h-full flex-col p-3 hover:border-gold">
                <span className="text-sm font-semibold">{t(type)}</span>
                <span className="mt-1 font-display text-2xl">{duration(wait)}</span>
                <span className="text-sm text-muted">{t('q_join', { t: time(now + wait * 60_000) })}</span>
                {settings.demoCrowd && <span className="mt-auto pt-2 text-xs text-muted">{t('q_waiting', { n: formatNumber(share) })}</span>}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="mb-3 flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs font-semibold text-muted">
        {(['calm', 'moderate', 'busy'] as const).map((b) => (
          <span key={b} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${BAND_STYLE[b].dot}`} />
            {t(b)}
          </span>
        ))}
      </div>

      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {list.map((c) => {
          const yours = c.id === mine;
          return (
            <li
              key={c.id}
              aria-label={`${t('compartment', { n: c.id })}: ${Math.round(c.fill * 100)}%`}
              title={`${c.count} / ${COMPARTMENT_CAP}`}
              className={`relative flex aspect-[3/4] flex-col items-center justify-end overflow-hidden rounded-t-full border-2 bg-surface ${yours ? 'border-gold ring-4 ring-goldfill/50' : 'border-line'}`}
            >
              <span
                className={`absolute inset-x-0 bottom-0 transition-all duration-[1800ms] ${c.fill > 0.85 ? 'bg-kumkum/60' : c.fill > 0.6 ? 'bg-goldfill/45' : 'bg-tulasi/45'}`}
                style={{ height: `${c.fill * 100}%` }}
              />
              {yours && <Diya className="relative h-5 w-7" />}
              <span className="relative pb-1.5 text-sm font-bold">{c.id}</span>
            </li>
          );
        })}
      </ul>

      <section className="arch mx-auto mt-8 max-w-xl border border-gold/50 bg-surface px-6 pb-7 pt-12 text-center">
        <BellRing className="mx-auto h-9 w-9 text-gold" />
        <h2 className="mt-3 font-display text-2xl">{t('virtualTitle')}</h2>
        <p className="mx-auto mt-2 max-w-sm text-muted">{t('virtualBody')}</p>
        {booking && reminding ? (
          <p className="mx-auto mt-4 max-w-sm font-semibold" role="status">
            {t('reminderOn', { t: time(leaveTime(booking)) })}
          </p>
        ) : (
          <button type="button" className="btn-gold mt-5" disabled={!booking} onClick={remind}>
            {t('remindMe')}
          </button>
        )}
        {booking ? (
          <div className="mt-3">
            <CalendarButton booking={booking} />
            <p className="mt-2 text-sm text-muted">{t('calendarHint')}</p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">{t('noPass')}</p>
        )}
      </section>
    </div>
  );
}
