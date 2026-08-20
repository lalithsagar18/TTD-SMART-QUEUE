import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/LanguageContext';
import { useNavigate, Link } from 'react-router-dom';
import { Languages, ShieldAlert, Phone, Mail, Lock } from 'lucide-react';

export const Login: React.FC = () => {
  const { loginMobile, loginEmail } = useAuth();
  const { t, language, setLanguage } = useTranslation();
  const navigate = useNavigate();

  const [loginMethod, setLoginMethod] = useState<'mobile' | 'email'>('mobile');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (loginMethod === 'mobile') {
        if (!mobile) throw new Error('Mobile number is required');
        await loginMobile(mobile, password);
      } else {
        if (!email) throw new Error('Email address is required');
        await loginEmail(email, password);
      }
      
      // On success, navigate depending on role
      // We read the localstorage or wait for state. Since we fetch profile during login, let's redirect based on role
      // Let's decode or read the profile after brief timeout to let state update
      setTimeout(() => {
        const token = localStorage.getItem('ttd_access_token');
        if (token) {
          // Parse JWT locally to get role for instant redirect
          try {
            const base64Url = token.split('.')[1];
            const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
            const jsonPayload = decodeURIComponent(window.atob(base64).split('').map(c => {
              return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
            }).join(''));
            const payload = JSON.parse(jsonPayload);
            
            if (payload.role === 'ADMIN') {
              navigate('/admin');
            } else if (payload.role === 'STAFF') {
              navigate('/staff');
            } else {
              navigate('/devotee');
            }
          } catch (jwtErr) {
            navigate('/devotee');
          }
        }
      }, 500);

    } catch (err: any) {
      setError(err.message || 'Authentication failed');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-tr from-[#faf6e8] via-white to-[#faf6e8] flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Sacred Ambient Background Blurs */}
      <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-orange-100/40 filter blur-[100px] pointer-events-none animate-pulse"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[60vw] h-[60vw] rounded-full bg-amber-100/30 filter blur-[120px] pointer-events-none animate-pulse" style={{ animationDuration: '6s' }}></div>

      {/* Language Switcher */}
      <div className="absolute top-4 right-4 flex items-center gap-2 bg-white/90 backdrop-blur px-4 py-2 rounded-full shadow-sm border border-orange-100/80 z-50 hover:shadow-md transition-all">
        <Languages className="w-4 h-4 text-temple-saffron animate-spin-slow" />
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value as 'en' | 'te')}
          className="bg-transparent text-xs font-semibold focus:outline-none cursor-pointer text-gray-700"
        >
          <option value="en">English (EN)</option>
          <option value="te">తెలుగు (TE)</option>
        </select>
      </div>

      <div className="w-full max-w-md bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl shadow-orange-950/5 border border-orange-100/60 overflow-hidden z-10 transition-all duration-300 hover:shadow-orange-900/10">
        {/* Sacred Header Banner with Gopuram Silhouette */}
        <div className="bg-[#111e38] text-white px-6 py-8 text-center relative overflow-hidden flex flex-col items-center">
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-temple-saffron via-yellow-400 to-temple-saffron"></div>
          
          {/* Temple Gopuram SVG Emblem */}
          <div className="w-16 h-16 mb-3 opacity-90 filter drop-shadow-[0_2px_8px_rgba(245,158,11,0.4)]">
            <svg viewBox="0 0 100 100" className="w-full h-full stroke-amber-400 fill-amber-400/10 stroke-[2]">
              <path d="M50 5 L75 40 L65 40 L65 75 L35 75 L35 40 L25 40 Z" />
              <rect x="42" y="55" width="16" height="20" rx="2" />
              <line x1="30" y1="50" x2="70" y2="50" />
              <line x1="32" y1="62" x2="68" y2="62" />
              <circle cx="50" cy="22" r="4" className="fill-amber-400 animate-pulse" />
            </svg>
          </div>

          <h2 className="text-xl sm:text-2xl font-black tracking-wide text-amber-400 uppercase font-serif">
            {t('app_title')}
          </h2>
          <p className="text-[10px] text-orange-200 mt-1 uppercase tracking-widest font-black">
            Tirumala Tirupati Devasthanams
          </p>
        </div>

        <div className="p-6 sm:p-8">
          {error && (
            <div className="mb-5 flex items-start gap-2 bg-red-50 text-red-800 p-4 rounded-2xl border border-red-200 text-xs shadow-sm">
              <ShieldAlert className="w-5 h-5 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Login Mode Toggle */}
          <div className="flex bg-gray-100/80 rounded-xl p-1.5 mb-6 border border-gray-200/50">
            <button
              type="button"
              onClick={() => { setLoginMethod('mobile'); setError(null); }}
              className={`flex-1 flex justify-center items-center gap-2 py-2.5 text-xs font-extrabold rounded-lg transition-all ${
                loginMethod === 'mobile' ? 'bg-white shadow-md text-temple-saffron' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Phone className="w-4 h-4" />
              Mobile Login
            </button>
            <button
              type="button"
              onClick={() => { setLoginMethod('email'); setError(null); }}
              className={`flex-1 flex justify-center items-center gap-2 py-2.5 text-xs font-extrabold rounded-lg transition-all ${
                loginMethod === 'email' ? 'bg-white shadow-md text-temple-saffron' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Mail className="w-4 h-4" />
              Email Login
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {loginMethod === 'mobile' ? (
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1.5">
                  Registered Mobile Number
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400" />
                  <input
                    type="tel"
                    placeholder="e.g. 9000000001"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    required
                    className="w-full bg-gray-50 border border-gray-200/80 rounded-xl py-3 pl-10 pr-4 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron/20 focus:border-temple-saffron focus:bg-white transition-all shadow-inner"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1.5">
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400" />
                  <input
                    type="email"
                    placeholder="e.g. devotee@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full bg-gray-50 border border-gray-200/80 rounded-xl py-3 pl-10 pr-4 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron/20 focus:border-temple-saffron focus:bg-white transition-all shadow-inner"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-gray-400" />
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full bg-gray-50 border border-gray-200/80 rounded-xl py-3 pl-10 pr-4 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron/20 focus:border-temple-saffron focus:bg-white transition-all shadow-inner"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-temple-saffron to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-extrabold py-3.5 rounded-xl shadow-lg shadow-orange-500/10 hover:shadow-orange-500/20 transition-all duration-200 transform active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-xs uppercase tracking-widest"
            >
              {loading ? 'Verifying Credentials...' : t('buttons.login')}
            </button>
          </form>

          <div className="mt-8 text-center text-xs text-gray-500 border-t border-gray-100 pt-6">
            Don't have a devotee profile?{' '}
            <Link to="/register" className="text-temple-saffron hover:text-orange-700 hover:underline font-extrabold">
              Register Here
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
export default Login;
