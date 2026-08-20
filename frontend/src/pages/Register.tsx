import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/LanguageContext';
import { useNavigate, Link } from 'react-router-dom';
import { Languages, ShieldAlert, User, Phone, Mail, Lock } from 'lucide-react';

export const Register: React.FC = () => {
  const { register } = useAuth();
  const { t, language, setLanguage } = useTranslation();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [prefLang, setPrefLang] = useState<'en' | 'te'>('en');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      await register({
        full_name: fullName,
        mobile_number: mobile,
        email: email || undefined,
        password: password,
        confirm_password: confirmPassword,
        preferred_language: prefLang
      });
      // Redirect to login upon successful registration
      navigate('/login');
    } catch (err: any) {
      setError(err.message || 'Registration failed');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf6e8] flex flex-col items-center justify-center p-4">
      {/* Language Switcher */}
      <div className="absolute top-4 right-4 flex items-center gap-2 bg-white px-3 py-1.5 rounded-full shadow-sm border border-orange-100">
        <Languages className="w-4 h-4 text-temple-saffron" />
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value as 'en' | 'te')}
          className="bg-transparent text-sm font-medium focus:outline-none cursor-pointer"
        >
          <option value="en">English</option>
          <option value="te">తెలుగు</option>
        </select>
      </div>

      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl overflow-hidden border border-orange-100 my-8">
        {/* Sacred Header Banner */}
        <div className="bg-[#111e38] text-white px-6 py-6 text-center relative">
          <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-temple-saffron via-yellow-400 to-temple-saffron"></div>
          <h2 className="text-xl font-bold tracking-wide text-amber-400">
            Create Devotee Profile
          </h2>
          <p className="text-xs text-orange-200 mt-1 uppercase tracking-widest font-semibold">
            Tirumala Tirupati Devasthanams
          </p>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 flex items-start gap-2 bg-red-50 text-red-700 p-3 rounded-lg border border-red-200 text-sm">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Full Name (as in Govt ID Card)
              </label>
              <div className="relative">
                <User className="absolute left-3 top-3.5 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="e.g. Lalith Sagar"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl py-3 pl-10 pr-4 text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Mobile Number
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-3.5 w-5 h-5 text-gray-400" />
                <input
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  required
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl py-3 pl-10 pr-4 text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Email Address (Optional)
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-3.5 w-5 h-5 text-gray-400" />
                <input
                  type="email"
                  placeholder="e.g. devotee@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl py-3 pl-10 pr-4 text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron transition-all"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3.5 w-4 h-4 text-gray-400" />
                  <input
                    type="password"
                    placeholder="••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl py-3 pl-9 pr-3 text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron transition-all text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3.5 w-4 h-4 text-gray-400" />
                  <input
                    type="password"
                    placeholder="••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl py-3 pl-9 pr-3 text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron transition-all text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Preferred Language
              </label>
              <select
                value={prefLang}
                onChange={(e) => setPrefLang(e.target.value as 'en' | 'te')}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl py-3 px-4 text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron cursor-pointer"
              >
                <option value="en">English (English)</option>
                <option value="te">తెలుగు (Telugu)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-temple-saffron hover:bg-orange-700 text-white font-bold py-3.5 rounded-xl shadow-md transition-all duration-150 transform active:scale-95 disabled:opacity-50"
            >
              {loading ? 'Creating Account...' : t('navigation.register')}
            </button>
          </form>

          <div className="mt-6 text-center text-sm text-gray-500">
            Already have a devotee profile?{' '}
            <Link to="/login" className="text-temple-saffron hover:underline font-semibold">
              Login Here
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
export default Register;
