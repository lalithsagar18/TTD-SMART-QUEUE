import React, { Suspense, lazy, useEffect, type ComponentType } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminShell, PilgrimShell, StaffShell } from './layouts/Shell';
import { Toasts } from './components/ui';
import { Recover } from './components/Recover';
import { usePrefs } from './lib/store';
import { Login } from './pages/Login';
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

function App() {
  const { lang, theme, elder } = usePrefs();
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dataset.theme = theme;
    root.dataset.elder = String(elder);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'night' ? '#120F36' : '#ECEEFB');
  }, [lang, theme, elder]);

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Recover>
      <Suspense fallback={<p className="p-8 text-muted">Opening the control room</p>}>
      <Routes>
        <Route path="/login" element={<Login />} />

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

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
      </Suspense>
      </Recover>
      <Toasts />
    </BrowserRouter>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
