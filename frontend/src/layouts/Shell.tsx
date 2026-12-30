import { useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  AlarmClock,
  Boxes,
  CalendarPlus,
  BarChart3,
  History,
  Home,
  LogOut,
  Map as MapIcon,
  Menu,
  QrCode,
  Route,
  ScanLine,
  Settings,
  Siren,
  Ticket,
  Timer,
  TrendingUp,
  Users,
  UsersRound,
} from 'lucide-react';
import { Namam } from '../components/Art';
import { Companion, HelperButtons, SosDialog } from '../components/Companion';
import { Notifications } from '../components/Notifications';
import { LangSelect, ThemeButton, setSOS } from '../components/ui';
import { signOut } from '../lib/actions';
import { useT, type Key } from '../lib/i18n';
import { useLeaveReminder } from '../lib/reminders';
import { useDB, useMeta, useSession } from '../lib/store';
import type { Role } from '../lib/types';

function useGuard(role: Role) {
  const session = useSession();
  return session?.role === role ? session : null;
}

/** The first thing a keyboard reaches: past the menus, straight to the page. */
function SkipLink() {
  const { t } = useT();
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-full focus:bg-goldfill focus:px-4 focus:py-2 focus:font-semibold focus:text-ongold"
    >
      {t('skip')}
    </a>
  );
}

function SignOut({ label }: { label: string }) {
  return (
    <button type="button" className="btn-quiet !min-h-[2.5rem] !px-3" onClick={() => void signOut()} title={label} aria-label={label}>
      <LogOut className="h-4 w-4" />
    </button>
  );
}

const PILGRIM_NAV: { to: string; key: Key; Icon: typeof Home }[] = [
  { to: '/pilgrim', key: 'home', Icon: Home },
  { to: '/pilgrim/book', key: 'book', Icon: CalendarPlus },
  { to: '/pilgrim/queue', key: 'queue', Icon: Timer },
  { to: '/pilgrim/map', key: 'map', Icon: MapIcon },
  { to: '/pilgrim/passes', key: 'passes', Icon: Ticket },
  { to: '/pilgrim/family', key: 'family', Icon: UsersRound },
  { to: '/pilgrim/plan', key: 'plan', Icon: Route },
  { to: '/pilgrim/settings', key: 'settings', Icon: Settings },
];

export function PilgrimShell() {
  const session = useGuard('pilgrim');
  const { t } = useT();
  const [more, setMore] = useState(false);
  const { pathname } = useLocation();
  useLeaveReminder();
  if (!session) return <Navigate to="/login" replace />;

  return (
    <div className="min-h-screen pb-24 lg:pb-8">
      <SkipLink />
      <header className="sticky top-0 z-30 border-b border-line/60 bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 min-[360px]:px-4">
          <Link to="/pilgrim" className="flex items-center gap-2.5" aria-label={t('appName')}>
            <Namam />
            <span className="hidden font-display text-lg sm:inline">{t('appName')}</span>
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button type="button" className="btn !min-h-[2.5rem] bg-kumkumfill !px-2.5 text-white hover:brightness-110 min-[360px]:!px-3.5" onClick={() => setSOS(true)}>
              <Siren className="h-4 w-4" />
              <span className="hidden md:inline">{t('sos')}</span>
              <span className="md:hidden">SOS</span>
            </button>
            {/* on phones the voice button lives inside the helper */}
            <HelperButtons voiceClass="!hidden sm:!inline-flex" />
            <Notifications />
            <LangSelect className="!px-2" />
            {/* the narrowest phones have no room; the look is also in Settings */}
            <span className="hidden min-[420px]:inline-flex">
              <ThemeButton />
            </span>
            <span className="hidden sm:inline-flex">
              <SignOut label={t('signOut')} />
            </span>
          </div>
        </div>
        <nav className="mx-auto hidden max-w-6xl gap-1 overflow-x-auto px-3 pb-2 lg:flex" aria-label={t('mainMenu')}>
          {PILGRIM_NAV.map(({ to, key, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/pilgrim'}
              className={({ isActive }) =>
                `flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition ${isActive ? 'bg-raised text-gold' : 'text-muted hover:text-ink'}`
              }
            >
              <Icon className="h-4 w-4" />
              {t(key)}
            </NavLink>
          ))}
        </nav>
      </header>

      <main key={pathname} id="main" tabIndex={-1} className="rise mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
      <footer className="mx-auto max-w-6xl px-4 pb-6 text-sm text-muted">{t('notOfficial')}</footer>

      {more && (
        <div className="fixed inset-x-3 bottom-[4.75rem] z-40 grid grid-cols-2 gap-2 rounded-2xl border border-line bg-surface p-3 shadow-2xl lg:hidden">
          {PILGRIM_NAV.slice(4).map(({ to, key, Icon }) => (
            <NavLink key={to} to={to} onClick={() => setMore(false)} className="flex items-center gap-2 rounded-xl bg-raised px-3 py-3 text-sm font-semibold">
              <Icon className="h-4 w-4 text-gold" />
              {t(key)}
            </NavLink>
          ))}
          <button type="button" onClick={() => void signOut()} className="col-span-2 flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold text-muted sm:hidden">
            <LogOut className="h-4 w-4" />
            {t('signOut')}
          </button>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface lg:hidden" aria-label={t('mainMenu')}>
        {PILGRIM_NAV.slice(0, 4).map(({ to, key, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/pilgrim'}
            onClick={() => setMore(false)}
            className={({ isActive }) => `flex min-h-[4.25rem] flex-col items-center justify-center gap-1 px-1 text-center text-[0.7rem] font-semibold leading-tight ${isActive ? 'text-gold' : 'text-muted'}`}
          >
            <Icon className="h-5 w-5" />
            {t(key)}
          </NavLink>
        ))}
        <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="flex min-h-[4.25rem] flex-col items-center justify-center gap-1 text-[0.7rem] font-semibold text-muted">
          <Menu className="h-5 w-5" />
          {t('more')}
        </button>
      </nav>

      <Companion />
      <SosDialog />
    </div>
  );
}

const STAFF_NAV: { to: string; key: Key; Icon: typeof Home }[] = [
  { to: '/staff', key: 's_gate', Icon: ScanLine },
  { to: '/staff/history', key: 'gate_history', Icon: History },
];

export function StaffShell() {
  const session = useGuard('staff');
  const { t } = useT();
  if (!session) return <Navigate to="/login" replace />;
  return (
    <div className="min-h-screen">
      <SkipLink />
      <header className="border-b border-line/60">
        {/* on a phone the two screens get a row of their own, under the name and the buttons */}
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-2 gap-y-3 px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none sm:gap-3">
            <Namam />
            <div className="min-w-0">
              <p className="truncate font-display text-lg leading-tight">{t('s_gateSeva')}</p>
              <p className="truncate text-xs text-muted">
                {session.name}, {session.id}
              </p>
            </div>
          </div>
          <nav className="order-last flex w-full gap-1 sm:order-none sm:w-auto">
            {STAFF_NAV.map(({ to, key, Icon }) => (
              <NavLink key={to} to={to} end className={({ isActive }) => `flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold sm:flex-none ${isActive ? 'bg-raised text-gold' : 'text-muted'}`}>
                <Icon className="h-4 w-4" />
                {t(key)}
              </NavLink>
            ))}
          </nav>
          <div className="flex gap-1 sm:gap-2">
            <LangSelect className="!px-2" />
            <ThemeButton />
            <SignOut label={t('signOut')} />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-4xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}

const ADMIN_NAV: { to: string; key: Key; Icon: typeof Home }[] = [
  { to: '/admin', key: 'c_command', Icon: Activity },
  { to: '/admin/forecast', key: 'c_forecast', Icon: TrendingUp },
  { to: '/admin/twin', key: 'c_twin', Icon: Boxes },
  { to: '/admin/alerts', key: 'c_alerts', Icon: AlarmClock },
  { to: '/admin/pilgrims', key: 'c_pilgrims', Icon: QrCode },
  { to: '/admin/team', key: 'c_team', Icon: Users },
  { to: '/admin/reports', key: 'c_reports', Icon: BarChart3 },
  { to: '/admin/settings', key: 'settings', Icon: Settings },
];

export function AdminShell() {
  const session = useGuard('admin');
  const open = useDB((d) => d.alerts).filter((a) => a.status === 'open').length;
  const { demoMode } = useMeta();
  const { pathname } = useLocation();
  const { t } = useT();
  if (!session) return <Navigate to="/login" replace />;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
      <SkipLink />
      <aside className="border-b border-line/60 bg-surface/60 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <Namam />
            <div>
              <p className="font-display leading-tight">{t('control')}</p>
              <p className="text-xs text-muted">{session.id}</p>
            </div>
          </div>
          <div className="flex gap-1 lg:hidden">
            <HelperButtons labelClass="hidden" />
            <LangSelect className="!px-2" />
            <ThemeButton />
            <SignOut label={t('signOut')} />
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 lg:flex-col lg:overflow-visible" aria-label={t('control')}>
          {ADMIN_NAV.map(({ to, key, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/admin'}
              className={({ isActive }) =>
                `flex items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-semibold transition ${isActive ? 'bg-goldfill text-ongold' : 'text-muted hover:bg-raised hover:text-ink'}`
              }
            >
              <Icon className="h-4 w-4" />
              {t(key)}
              {to === '/admin/alerts' && open > 0 && <span className="ml-auto rounded-full bg-kumkumfill px-2 text-xs font-bold text-white">{open}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden flex-wrap items-center justify-between gap-2 p-3 lg:flex">
          <HelperButtons labelClass="hidden" />
          <div className="flex gap-1">
            <LangSelect className="!px-2" />
            <ThemeButton />
            <SignOut label={t('signOut')} />
          </div>
        </div>
      </aside>
      <main key={pathname} id="main" tabIndex={-1} className="rise min-w-0 px-4 py-6 lg:px-8">
        <Outlet />
        <p className="mt-10 text-sm text-muted">{t(demoMode ? 'c_footDemo' : 'c_footLive')}</p>
      </main>
      <Companion />
    </div>
  );
}
