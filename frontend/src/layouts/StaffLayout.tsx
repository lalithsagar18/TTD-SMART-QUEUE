import React from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate, Outlet, useLocation } from 'react-router-dom';
import { Scan, History, LogOut, CheckCircle, Smartphone } from 'lucide-react';

export const StaffLayout: React.FC = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Enforce STAFF role guard
  React.useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
    } else if (user && user.role !== 'STAFF') {
      if (user.role === 'DEVOTEE') navigate('/devotee');
      if (user.role === 'ADMIN') navigate('/admin');
    }
  }, [user, isAuthenticated]);

  if (!user || user.role !== 'STAFF') return null;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Top Banner */}
      <div className="bg-emerald-800 text-white py-1 px-4 text-xs font-bold flex justify-between items-center shadow-inner">
        <span className="flex items-center gap-1">
          <Smartphone className="w-3.5 h-3.5" />
          MOBILE VERIFICATION TERMINAL
        </span>
        <div className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-green-400 inline-block animate-ping"></span>
          <span>ONLINE</span>
        </div>
      </div>

      <header className="bg-white border-b border-gray-100 shadow-sm sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-emerald-700 flex items-center justify-center text-white font-extrabold text-sm border-2 border-emerald-300">
              S
            </div>
            <div>
              <h1 className="font-extrabold text-gray-900 tracking-tight text-sm leading-none">
                Srivari Gate Verification
              </h1>
              <span className="text-[9px] text-gray-500 uppercase tracking-widest font-bold">
                Staff Desk
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <nav className="flex items-center gap-1">
              <Link
                to="/staff"
                className={`px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  location.pathname === '/staff' ? 'bg-emerald-50 text-emerald-800' : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                <Scan className="w-4 h-4" />
                Scan Panel
              </Link>
              <Link
                to="/staff/history"
                className={`px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  location.pathname === '/staff/history' ? 'bg-emerald-50 text-emerald-800' : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                <History className="w-4 h-4" />
                Scans History
              </Link>
            </nav>

            <button
              onClick={() => { logout(); navigate('/login'); }}
              className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              title="Log Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Outlet */}
      <main className="flex-grow max-w-4xl w-full mx-auto p-4 flex flex-col">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4 text-xs flex justify-between items-center text-gray-600">
          <span>Logged in: <strong className="text-gray-900">{user.full_name}</strong></span>
          <span className="bg-emerald-50 text-emerald-800 font-bold px-2 py-0.5 rounded-full border border-emerald-200">
            Assigned: Gate 1
          </span>
        </div>
        <Outlet />
      </main>
    </div>
  );
};
export default StaffLayout;
