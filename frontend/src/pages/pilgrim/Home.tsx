import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Map as MapIcon, Megaphone, Play, RotateCcw, Route, Ticket, Timer, UsersRound, Volume2 } from 'lucide-react';
import { Diya } from '../../components/Art';
import { Journey } from '../../components/Journey';
import { report, toast } from '../../components/ui';
import { WeatherLine } from '../../components/Weather';
import { demoJourney } from '../../lib/actions';
import { nextBooking } from '../../lib/assistant';
import { chime, ringBell, speak } from '../../lib/audio';
import { announcementText, formatNumber, useT, type Key } from '../../lib/i18n';
import { TYPES, journey, parseKey, reportTime, waitNow } from '../../lib/sim';
import { useDB, useMeta, useNow, useSession } from '../../lib/store';

const QUICK = [
  { to: '/pilgrim/queue', key: 'queue', Icon: Timer },
  { to: '/pilgrim/map', key: 'map', Icon: MapIcon },
  { to: '/pilgrim/family', key: 'family', Icon: UsersRound },
  { to: '/pilgrim/plan', key: 'plan', Icon: Route },
] as const;
const scriptOf = (text: string) => (/[\u0C00-\u0C7F]/.test(text) ? 'te' : /[\u0900-\u097F]/.test(text) ? 'hi' : 'en');

export function Home() {
  const me = useSession()!;
  const { t, duration, time, day, hour, lang } = useT();
  const settings = useDB((d) => d.settings);
  const { demoMode } = useMeta();
  const announcements = useDB((d) => d.announcements);
  useDB((d) => d.bookings);
  const now = useNow(1000);
  const booking = nextBooking(me.id);
  const j = booking ? journey(booking, now, settings) : null;

  // tell the pilgrim each time they reach a new stage
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!j || !booking?.journeyStart) {
      last.current = j?.stage ?? null;
      return;
    }
    if (last.current !== null && j.stage > last.current) {
      toast(`${t(`st${j.stage}` as Key)}. ${t(`g${j.stage}` as Key)}`, 'info');
      if (j.stage === 6) ringBell();
      else chime(true);
    }
    last.current = j.stage;
    if (demoMode && j.stage === 6 && booking.journeySpeed && booking.journeySpeed > 1) {
      const id = window.setTimeout(() => demoJourney(booking.id, 'complete').catch(() => {}), 8000);
      return () => window.clearTimeout(id);
    }
  }, [j?.stage]); // eslint-disable-line react-hooks/exhaustive-deps

  const moving = booking?.status === 'checkedIn' && j;

  return (
    <div className="space-y-8">
      <section>
        <p className="text-lg text-muted">{t('greeting', { name: me.name })}</p>
        <h1 className="title mt-1">{t('journeyTitle')}</h1>
        <WeatherLine className="mt-2" />

        {booking && j ? (
          <div className="mt-5 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
            <div className="panel flex min-w-0 flex-col p-4 sm:p-6">
              <Journey stage={j.stage} progress={j.progress} />
              <div className="mt-auto grid grid-cols-2 gap-2 pt-6 sm:grid-cols-4">
                {QUICK.map(({ to, key, Icon }) => (
                  <Link key={to} to={to} className="flex flex-col items-center gap-2 rounded-2xl bg-raised px-2 py-4 text-center text-sm font-semibold transition hover:text-gold">
                    <Icon className="h-6 w-6 text-gold" />
                    {t(key)}
                  </Link>
                ))}
              </div>
            </div>

            <div className="arch order-first flex min-w-0 flex-col items-center border border-gold/50 bg-surface px-6 pb-6 pt-10 text-center lg:order-none">
              <Diya className="h-9 w-12" />
              <p className="mt-3 text-balance font-display text-2xl leading-snug sm:text-3xl">
                {j.stage === 6 ? t('st6') : moving ? t('darshanIn', { t: duration(j.left) }) : t('yourSlot', { when: `${day(parseKey(booking.date))}, ${hour(booking.hour)}` })}
              </p>
              <p className="mt-3 text-muted">{t(!moving && j.stage === 0 && now >= reportTime(booking).getTime() ? 'goNow' : (`g${j.stage}` as Key))}</p>
              <div className="mt-4 w-full space-y-1.5 border-t border-line pt-4 text-sm">
                <p className="flex justify-between gap-3">
                  <span className="text-muted">{t(booking.type)}</span>
                  <span className="font-bold">{booking.code}</span>
                </p>
                {/* a count of people ahead only exists in the demo's made-up crowd */}
                {(!moving || settings.demoCrowd) && (
                  <p className="text-left font-semibold">{moving ? t('peopleAhead', { n: formatNumber(j.ahead) }) : t('reportBy', { t: time(reportTime(booking)) })}</p>
                )}
                <p className="text-left font-semibold">{t('compartment', { n: booking.compartment })}</p>
                {!moving && <p className="text-left text-muted">{t('waitAbout', { t: duration(j.total) })}</p>}
              </div>

              <Link to="/pilgrim/passes" className="btn-gold mt-5 w-full">
                <Ticket className="h-4 w-4" />
                {t('showPass')}
              </Link>
              {demoMode && booking.status === 'booked' && (
                <>
                  <button type="button" className="btn-line mt-2 w-full" onClick={() => demoJourney(booking.id, 'start').catch(report)}>
                    <Play className="h-4 w-4" />
                    {t('runDemo')}
                  </button>
                  <p className="mt-2 text-xs text-muted">{t('runDemoHint')}</p>
                </>
              )}
              {demoMode && (booking.journeySpeed ?? 1) > 1 && booking.status === 'checkedIn' && (
                <button type="button" className="btn-quiet mt-2 w-full" onClick={() => demoJourney(booking.id, 'reset').catch(report)}>
                  <RotateCcw className="h-4 w-4" />
                  {t('stopDemo')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="arch mx-auto mt-6 max-w-lg border border-gold/50 bg-surface px-6 pb-8 pt-14 text-center">
            <Diya className="mx-auto h-12 w-16" lit={false} />
            <h2 className="mt-4 font-display text-2xl">{t('noPass')}</h2>
            <p className="mt-2 text-muted">{t('noPassSub')}</p>
            <Link to="/pilgrim/book" className="btn-gold mt-5">
              {t('book')}
            </Link>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-display text-2xl">{t('waitTimes')}</h2>
        <ul className="divide-y divide-line border-y border-line">
          {TYPES.map((type) => {
            const wait = waitNow(type, now, settings);
            return (
              <li key={type}>
                <Link to={`/pilgrim/book?type=${type}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3.5 hover:text-gold sm:grid-cols-[14rem_1fr_7rem]">
                  <span className="font-semibold">{t(type)}</span>
                  <span className="order-3 col-span-2 h-2.5 overflow-hidden rounded-full bg-raised sm:order-none sm:col-span-1">
                    <span className="block h-full rounded-full bg-goldfill transition-all duration-700" style={{ width: `${Math.min(100, (wait / 360) * 100)}%` }} />
                  </span>
                  <span className="text-right font-display text-xl">{duration(wait)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 font-display text-2xl">
          <Megaphone className="h-5 w-5 text-gold" />
          {t('announcements')}
        </h2>
        <ul className="space-y-2">
          {announcements.slice(0, 4).map((a) => {
            const text = announcementText(lang, a);
            return (
              <li key={a.id} className="flex items-start gap-3 rounded-xl bg-surface px-4 py-3">
                <span className="min-w-0 flex-1">
                  {text}
                  <span className="block text-xs text-muted">{time(a.createdAt)}</span>
                </span>
                <button type="button" className="btn-quiet !min-h-0 !p-2" onClick={() => speak(text, scriptOf(text))} aria-label={t('listen')} title={t('listen')}>
                  <Volume2 className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
