/**
 * The front door, before signing in: what the hill looks like right now, how the pass works, and who it is for.
 * It draws at once, without waiting for the server; live figures appear when the server answers.
 */
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowDown, Download } from 'lucide-react';
import { Diya, Hills, Namam } from '../components/Art';
import { Twin3D } from '../components/Twin3D';
import { BAND_STYLE, LangSelect, ThemeButton } from '../components/ui';
import { WeatherLine } from '../components/Weather';
import { formatNumber, useT, type Key } from '../lib/i18n';
import { useInstall } from '../lib/offline';
import { TYPES, crowdBand, liveStats, stations, waitNow } from '../lib/sim';
import { useDB, useMeta, useNow, useSession } from '../lib/store';
import type { Role, ZoneId } from '../lib/types';

const HOME: Record<Role, string> = { pilgrim: '/pilgrim', staff: '/staff', admin: '/admin' };

const STEPS: [Key, Key][] = [
  ['l_step1', 'l_step1b'],
  ['l_step2', 'l_step2b'],
  ['l_step3', 'l_step3b'],
];
const ROLES: [Key, Key[]][] = [
  ['l_pilgrims', ['l_p1', 'l_p2', 'l_p3', 'l_p4']],
  ['l_gate', ['l_g1', 'l_g2', 'l_g3']],
  ['l_control', ['l_c1', 'l_c2', 'l_c3']],
];

export function Landing() {
  const { t, duration } = useT();
  const session = useSession();
  const { ready } = useMeta();
  const settings = useDB((d) => d.settings);
  const now = useNow(4000);
  const install = useInstall();
  const [zone, setZone] = useState<ZoneId>('complex');

  if (session) return <Navigate to={HOME[session.role]} replace />;

  const stats = liveStats(now, settings);
  const busiest = stations(now, settings).reduce((a, b) => (b.stress > a.stress ? b : a));
  const show = () => document.getElementById('hill')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <main className="min-h-screen">
      <div className="relative overflow-hidden">
        <Hills />
        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-8">
          <header className="flex items-center justify-between gap-2 py-3 sm:py-4">
            <span className="flex min-w-0 items-center gap-2 sm:gap-3">
              <Namam />
              <span className="min-w-0 font-display text-base leading-tight sm:text-xl">{t('appName')}</span>
            </span>
            <div className="flex shrink-0 gap-1.5 sm:gap-2">
              {install && (
                <button type="button" className="btn-quiet !hidden !min-h-[2.5rem] !px-3 sm:!inline-flex" onClick={install} title={t('install')} aria-label={t('install')}>
                  <Download className="h-4 w-4" />
                </button>
              )}
              <LangSelect className="!px-2" />
              <span className="hidden min-[400px]:inline-flex">
                <ThemeButton />
              </span>
              <Link to="/login" className="btn-gold !min-h-[2.5rem] !px-4">
                {t('signIn')}
              </Link>
            </div>
          </header>

          <section className="grid items-center gap-6 pb-10 pt-4 lg:grid-cols-[1fr_1.15fr] lg:gap-10 lg:pb-16 lg:pt-8">
            <div className="text-center lg:text-left">
              <h1 className="font-display text-[clamp(2.4rem,5.2vw,4rem)] leading-[1.06] drop-shadow-[0_4px_18px_rgb(0_0_0/0.35)]">{t('tagline')}</h1>
              <p className="mx-auto mt-4 max-w-md text-lg [text-shadow:0_1px_10px_rgb(var(--bg))] lg:mx-0">{t('l_sub')}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3 lg:justify-start">
                <Link to="/login" className="btn-gold !min-h-[3.25rem] !px-7 text-base">
                  {t('l_start')}
                </Link>
                <button type="button" className="btn-line !min-h-[3.25rem] bg-bg/60 backdrop-blur" onClick={show}>
                  <ArrowDown className="h-4 w-4" />
                  {t('l_watch')}
                </button>
              </div>
              <WeatherLine className="mt-6 justify-center rounded-2xl bg-bg/60 px-4 py-2.5 backdrop-blur lg:inline-flex lg:justify-start" />
            </div>

            <div className="arch border border-gold/50 bg-surface/85 px-3 pb-3 pt-8 shadow-2xl backdrop-blur sm:px-5 sm:pt-10">
              <Twin3D preview settings={ready ? settings : undefined} selected={zone} onPick={setZone} />
              <dl className="mt-2 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
                <div>
                  <dt className="text-xs text-muted">{t('inQueueNow')}</dt>
                  <dd className="font-display text-2xl tabular-nums">{ready ? formatNumber(stats.inQueue) : '…'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{t('l_busiest')}</dt>
                  <dd className="font-display text-lg leading-tight sm:text-xl">{ready ? t(`z_${busiest.zone}` as Key) : '…'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{t('ssd')}</dt>
                  <dd className="font-display text-2xl">{ready ? duration(stats.avgWait) : '…'}</dd>
                </div>
              </dl>
              {ready && settings.demoCrowd && <p className="mt-2 text-center text-xs text-muted">{t('crowdNote')}</p>}
            </div>
          </section>
        </div>
      </div>

      <section id="hill" className="mx-auto max-w-6xl scroll-mt-4 px-4 py-10 sm:px-8">
        <h2 className="font-display text-3xl sm:text-4xl">{t('waitTimes')}</h2>
        <ul className="mt-5 grid gap-x-8 gap-y-1 sm:grid-cols-2">
          {TYPES.map((type) => {
            const wait = waitNow(type, now, settings);
            const band = crowdBand(Math.min(1, wait / 260));
            return (
              <li key={type} className="flex items-baseline gap-3 border-b border-line py-3">
                <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 self-center rounded-full ${BAND_STYLE[band].dot}`} />
                <span className="min-w-0 flex-1 font-semibold">{t(type)}</span>
                <span className="font-display text-2xl tabular-nums">{ready ? duration(wait) : '…'}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
        <h2 className="text-center font-display text-3xl sm:text-4xl">{t('l_steps')}</h2>
        {/* a lamp for each step, along the climb */}
        <ol className="relative mt-10 grid gap-10 md:grid-cols-3 md:gap-6">
          <span aria-hidden="true" className="absolute left-[16%] right-[16%] top-6 hidden border-t-[3px] border-dotted border-goldfill/70 md:block" />
          {STEPS.map(([title, body], i) => (
            <li key={title} className="relative flex flex-col items-center px-2 text-center">
              <span className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full border-2 border-gold bg-bg">
                <Diya className="h-8 w-10" />
              </span>
              <h3 className="mt-4 font-display text-2xl">
                {i + 1}. {t(title)}
              </h3>
              <p className="mt-2 max-w-xs text-muted">{t(body)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
        <h2 className="text-center font-display text-3xl sm:text-4xl">{t('l_for')}</h2>
        <div className="mt-8 grid items-end gap-5 md:grid-cols-3">
          {ROLES.map(([title, points], i) => (
            <div key={title} className={`arch border bg-surface px-6 pb-7 pt-12 text-center ${i === 0 ? 'border-gold md:pt-16' : 'border-line'}`}>
              <h3 className="font-display text-2xl">{t(title)}</h3>
              <ul className="mt-4 space-y-2 text-muted">
                {points.map((point) => (
                  <li key={point} className="border-t border-line/60 pt-2 first:border-t-0">
                    {t(point)}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-2xl px-4 py-14 text-center">
        <Diya className="mx-auto h-12 w-16" />
        <h2 className="mt-3 font-display text-3xl sm:text-4xl">{t('loginTitle')}</h2>
        <Link to="/login" className="btn-gold mt-6 !min-h-[3.25rem] !px-8 text-base">
          {t('l_start')}
        </Link>
      </section>

      <footer className="border-t border-line/60 px-4 py-6 text-center text-sm text-muted">
        <p>{t('notOfficial')}</p>
        <Link to="/privacy" className="mt-1 inline-block min-h-[2rem] py-1 underline underline-offset-4">
          {t('privacy')}
        </Link>
      </footer>
    </main>
  );
}
