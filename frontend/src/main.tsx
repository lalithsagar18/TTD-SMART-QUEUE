import React, { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AdminShell, PilgrimShell, StaffShell } from './layouts/Shell';
import { Toasts } from './components/ui';
import { Recover } from './components/Recover';
import { Diya } from './components/Art';
import { GoldPass } from './components/GoldPass';
import { useT } from './lib/i18n';
import { keptPasses, registerShell } from './lib/offline';
import { useMeta, usePrefs, useSession } from './lib/store';
import { refresh, startSync } from './lib/sync';
import { Landing } from './pages/Landing';
import { Login } from './pages/Login';
import { Privacy } from './pages/Privacy';
import { CheckIn } from './pages/CheckIn';
import { Home } from './pages/pilgrim/Home';
import { Book } from './pages/pilgrim/Book';
import { Passes } from './pages/pilgrim/Passes';
import { Queue } from './pages/pilgrim/Queue';
import { TempleMap } from './pages/pilgrim/TempleMap';
import { Family } from './pages/pilgrim/Family';
import { Planner } from './pages/pilgrim/Planner';
import { Settings } from './pages/pilgrim/Settings';
import { Gate, ScanHistory } from './pages/staff/Gate';

// The control room carries the charting library, so pilgrims never download it.
const load = <K extends string>(file: () => Promise<Record<K, ComponentType>>, name: K) => lazy(() => file().then((m) => ({ default: m[name] })));
const Command = load(() => import('./pages/admin/Command'), 'Command');
const Forecast = load(() => import('./pages/admin/Forecast'), 'Forecast');
const Twin = load(() => import('./pages/admin/Twin'), 'Twin');
const Alerts = load(() => import('./pages/admin/Ops'), 'Alerts');
const Team = load(() => import('./pages/admin/Ops'), 'Team');
const AdminSettings = load(() => import('./pages/admin/Ops'), 'AdminSettings');
const Pilgrims = load(() => import('./pages/admin/Records'), 'Pilgrims');
const Reports = load(() => import('./pages/admin/Records'), 'Reports');
import './index.css';

/** A new screen starts at its top, names itself in the tab and takes the keyboard and screen reader with it. */
function ScreenChange() {
  const { pathname } = useLocation();
  const first = useRef(true);
  useLayoutEffect(() => {
    // braces matter: newer browsers return a promise here, which React would treat as a cleanup
    window.scrollTo(0, 0);
    if (!first.current) document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true });
    first.current = false;
  }, [pathname]);
  useEffect(() => {
    // the tab is named after the screen's heading, whatever language it is in
    const name = () => {
      const heading = document.querySelector('main h1')?.textContent?.trim();
      const title = heading ? `${heading} | TTD Smart Queue` : 'TTD Smart Queue';
      if (document.title !== title) document.title = title;
    };
    name();
    const watch = new MutationObserver(name);
    watch.observe(document.getElementById('root')!, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, []);
  return null;
}

function Opening() {
  const { t } = useT();
  return <p className="p-8 text-muted">{t('opening')}</p>;
}

/** Shown until the server has answered once. With no network, a pass kept on this phone still opens. */
function Waiting({ offline }: { offline: boolean }) {
  const { t } = useT();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 4000);
    return () => window.clearTimeout(timer);
  }, []);
  const passes = offline || slow ? keptPasses() : [];
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 py-8 text-center">
      <Diya className="h-16 w-20" />
      {offline ? (
        <>
          <p className="text-lg font-semibold">{t('err_offline')}</p>
          <button type="button" className="btn-gold" onClick={() => void refresh()}>
            {t('tryAgain')}
          </button>
        </>
      ) : (
        <p className="text-muted">{t(passes.length ? 'slowNet' : 'opening')}</p>
      )}
      {passes.length > 0 && (
        <section className="mt-6 w-full max-w-sm space-y-4">
          <h1 className="font-display text-3xl">{t('savedTitle')}</h1>
          <p className="text-muted">{t('savedHelp')}</p>
          {passes.map((booking) => (
            <GoldPass key={booking.id} booking={booking} />
          ))}
        </section>
      )}
    </main>
  );
}

function App() {
  const { lang, theme, elder } = usePrefs();
  const { ready, offline } = useMeta();
  const { t } = useT();
  // a gate phone must open with no network too: it checks passes with what it has kept
  const role = useSession()?.role;
  const gatePhone = offline && role === 'staff';
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dataset.theme = theme;
    root.dataset.elder = String(elder);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'night' ? '#120F36' : '#ECEEFB');
  }, [lang, theme, elder]);

  // the front page and sign-in draw at once; anyone signed in, or holding a kept pass, waits for the server.
  // The privacy page is only words, so it never does.
  const plain = window.location.pathname === '/privacy';
  if (!plain && !ready && !gatePhone && (offline || role || keptPasses().length)) return <Waiting offline={offline} />;

  return (
    <BrowserRouter>
      <ScreenChange />
      <Recover>
      <Suspense fallback={<Opening />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/f/:key" element={<CheckIn />} />

        <Route path="/pilgrim" element={<PilgrimShell />}>
          <Route index element={<Home />} />
          <Route path="book" element={<Book />} />
          <Route path="passes" element={<Passes />} />
          <Route path="queue" element={<Queue />} />
          <Route path="map" element={<TempleMap />} />
          <Route path="family" element={<Family />} />
          <Route path="plan" element={<Planner />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        <Route path="/staff" element={<StaffShell />}>
          <Route index element={<Gate />} />
          <Route path="history" element={<ScanHistory />} />
        </Route>

        <Route path="/admin" element={<AdminShell />}>
          <Route index element={<Command />} />
          <Route path="forecast" element={<Forecast />} />
          <Route path="twin" element={<Twin />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="pilgrims" element={<Pilgrims />} />
          <Route path="team" element={<Team />} />
          <Route path="reports" element={<Reports />} />
          <Route path="settings" element={<AdminSettings />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      </Recover>
      <Toasts />
      {offline && (
        <p role="status" className="fixed inset-x-0 bottom-0 z-[90] bg-kumkumfill px-4 py-2 text-center text-sm font-semibold text-white">
          {t('offlineNote')}
        </p>
      )}
    </BrowserRouter>
  );
}

startSync();
registerShell();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
