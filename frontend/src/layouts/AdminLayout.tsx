import React from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate, Outlet, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  BrainCircuit, 
  Map, 
  ListOrdered, 
  Users, 
  Bot, 
  AlertTriangle, 
  BarChart3, 
  Users2, 
  Settings, 
  LogOut, 
  Bell 
} from 'lucide-react';

export const AdminLayout: React.FC = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Enforce ADMIN role guard
  React.useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
    } else if (user && user.role !== 'ADMIN') {
      if (user.role === 'DEVOTEE') navigate('/devotee');
      if (user.role === 'STAFF') navigate('/staff');
    }
  }, [user, isAuthenticated]);

  if (!user || user.role !== 'ADMIN') return null;

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans">
      {/* Top Banner */}
      <header className="bg-slate-950 border-b border-slate-800 py-3 px-6 flex justify-between items-center shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-600 flex items-center justify-center text-slate-950 font-black text-lg shadow-lg">
            T
          </div>
          <div>
            <h1 className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-amber-400 to-orange-500 bg-clip-text text-transparent">
              TTD LIVE SMART QUEUE
            </h1>
            <p className="text-[10px] text-slate-400 tracking-wider font-semibold uppercase">Command Center Portal</p>
          </div>
        </div>
        
        <div className="flex items-center gap-6">
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-xs text-slate-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Live System Telemetry Active</span>
          </div>
          
          <div className="relative cursor-pointer text-slate-400 hover:text-white transition-colors">
            <Bell className="w-5 h-5" />
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-orange-600 text-[10px] font-bold text-white rounded-full flex items-center justify-center">
              1
            </span>
          </div>
          
          <div className="flex items-center gap-3 border-l border-slate-800 pl-6">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-semibold text-slate-200">{user.full_name}</p>
              <span className="text-[10px] text-amber-500 font-bold uppercase tracking-wider">{user.role}</span>
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-amber-400">
              {user.full_name.charAt(0)}
            </div>
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col md:flex-row">
        {/* Sidebar */}
        <aside className="w-full md:w-64 bg-slate-950 border-r border-slate-800 flex flex-col shrink-0">
          <div className="flex-1 p-4 overflow-y-auto space-y-6">
            
            {/* OPERATIONS Section */}
            <div>
              <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase px-3 mb-2">Operations</p>
              <div className="space-y-1">
                <Link
                  to="/admin"
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    location.pathname === '/admin' 
                      ? 'bg-amber-500 text-slate-950 shadow-lg' 
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Dashboard
                </Link>
                <Link
                  to="/admin/prediction"
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    location.pathname === '/admin/prediction' 
                      ? 'bg-amber-500 text-slate-950 shadow-lg' 
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <BrainCircuit className="w-4 h-4" />
                  AI Crowd Prediction
                </Link>
                <Link
                  to="/admin/digital-twin"
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    location.pathname === '/admin/digital-twin' 
                      ? 'bg-amber-500 text-slate-950 shadow-lg' 
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <Map className="w-4 h-4" />
                  Digital Twin
                </Link>
                <Link
                  to="/admin/queue-allocation"
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    location.pathname === '/admin/queue-allocation' 
                      ? 'bg-amber-500 text-slate-950 shadow-lg' 
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <ListOrdered className="w-4 h-4" />
                  Smart Queue Allocation
                </Link>
              </div>
            </div>

            {/* PILGRIM & RESPONSE Section */}
            <div>
              <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase px-3 mb-2">Pilgrim & Response</p>
              <div className="space-y-1">
                <Link
                  to="/admin/pilgrims"
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    location.pathname === '/admin/pilgrims' 
                      ? 'bg-amber-500 text-slate-950 shadow-lg' 
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  Pilgrim Management
                </Link>
                <Link
                  to="/admin/assistant"
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    location.pathname === '/admin/assistant' 
                      ? 'bg-amber-500 text-slate-950 shadow-lg' 
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <Bot className="w-4 h-4" />
                  AI Assistant
                </Link>
                <Link
                  to="/admin/alerts"
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    location.pathname === '/admin/alerts' 
                      ? 'bg-amber-500 text-slate-950 shadow-lg' 
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                  Alerts
                </Link>
              </div>
            </div>

            {/* INSIGHT & ADMIN Section */}
            <div>
              <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase px-3 mb-2">Insight & Admin</p>
              <div className="space-y-1">
                <Link
                  to="/admin/analytics"
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    location.pathname === '/admin/analytics' 
                      ? 'bg-amber-500 text-slate-950 shadow-lg' 
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  Analytics
                </Link>
                <Link
                  to="/admin/staff"
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    location.pathname === '/admin/staff' 
                      ? 'bg-amber-500 text-slate-950 shadow-lg' 
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <Users2 className="w-4 h-4" />
                  Staff Management
                </Link>
                <Link
                  to="/admin/settings"
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-bold transition-all ${
                    location.pathname === '/admin/settings' 
                      ? 'bg-amber-500 text-slate-950 shadow-lg' 
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <Settings className="w-4 h-4" />
                  Settings
                </Link>
              </div>
            </div>

          </div>

          {/* Footer controls */}
          <div className="p-4 border-t border-slate-800 bg-slate-950 flex flex-col gap-2">
            <button
              onClick={() => { logout(); navigate('/login'); }}
              className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-lg text-xs text-rose-500 hover:bg-rose-950/40 hover:text-rose-400 border border-rose-900/30 transition-all font-bold"
            >
              <LogOut className="w-4 h-4" />
              Log Out
            </button>
          </div>
        </aside>

        {/* Content Area */}
        <main className="flex-1 p-6 overflow-y-auto bg-slate-900">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
export default AdminLayout;
