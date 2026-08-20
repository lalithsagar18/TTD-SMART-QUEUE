import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { NotificationProvider } from './context/NotificationContext';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { DevoteeLayout } from './layouts/DevoteeLayout';
import { DevoteeDashboard } from './pages/DevoteeDashboard';
import { CreateBooking } from './pages/CreateBooking';
import { MyBookings } from './pages/MyBookings';
import { GenerateToken } from './pages/GenerateToken';
import { Profile } from './pages/Profile';
import { Feedback } from './pages/Feedback';
import { AdminLayout } from './layouts/AdminLayout';

// Our new admin pages
import { Dashboard } from './pages/Dashboard';
import { Prediction } from './pages/Prediction';
import { DigitalTwin } from './pages/DigitalTwin';
import { QueueAllocation } from './pages/QueueAllocation';
import { Pilgrims } from './pages/Pilgrims';
import { Assistant } from './pages/Assistant';
import { Alerts } from './pages/Alerts';
import { Analytics } from './pages/Analytics';
import { Staff } from './pages/Staff';
import { SettingsPage } from './pages/Settings';

import { StaffLayout } from './layouts/StaffLayout';
import { StaffDashboard } from './pages/StaffDashboard';
import './index.css';

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <AuthProvider>
          <NotificationProvider>
            <BrowserRouter>
              <Routes>
                {/* Auth Routes */}
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />

                {/* Devotee Routes */}
                <Route path="/devotee" element={<DevoteeLayout />}>
                  <Route index element={<DevoteeDashboard />} />
                  <Route path="bookings" element={<MyBookings />} />
                  <Route path="bookings/create" element={<CreateBooking />} />
                  <Route path="token/generate/:bookingId" element={<GenerateToken />} />
                  <Route path="profile" element={<Profile />} />
                  <Route path="feedback" element={<Feedback />} />
                </Route>

                {/* Staff Routes */}
                <Route path="/staff" element={<StaffLayout />}>
                  <Route index element={<StaffDashboard />} />
                  <Route path="history" element={<StaffDashboard />} />
                </Route>

                {/* Admin Routes */}
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<Dashboard />} />
                  <Route path="prediction" element={<Prediction />} />
                  <Route path="digital-twin" element={<DigitalTwin />} />
                  <Route path="queue-allocation" element={<QueueAllocation />} />
                  <Route path="pilgrims" element={<Pilgrims />} />
                  <Route path="assistant" element={<Assistant />} />
                  <Route path="alerts" element={<Alerts />} />
                  <Route path="analytics" element={<Analytics />} />
                  <Route path="staff" element={<Staff />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>

                {/* Catch-all redirect */}
                <Route path="*" element={<Navigate to="/login" replace />} />
              </Routes>
            </BrowserRouter>
          </NotificationProvider>
        </AuthProvider>
      </LanguageProvider>
    </QueryClientProvider>
  </React.StrictMode>
);
