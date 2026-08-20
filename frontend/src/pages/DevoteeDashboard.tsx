import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/LanguageContext';
import api from '../services/api';
import { Link, useOutletContext } from 'react-router-dom';
import { 
  QrCode, Clock, Users, ShieldAlert, CheckCircle, 
  MapPin, HelpCircle, AlertTriangle, PlayCircle, Star
} from 'lucide-react';

interface ActiveToken {
  id: number;
  token_number: string;
  qr_code_value: string;
  reporting_time: string;
  estimated_waiting_minutes: number;
  people_ahead: number;
  token_status: string;
  queue?: {
    queue_name: string;
    gate_number: string;
    status: string;
    crowd_level: string;
  };
  booking?: {
    darshan_type: string;
    number_of_people: number;
  };
}

interface Announcement {
  id: number;
  title: string;
  message: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL' | 'EMERGENCY';
  starts_at: string;
}

export const DevoteeDashboard: React.FC = () => {
  const { user } = useAuth();
  const { t, language } = useTranslation();
  const { largeButtons } = useOutletContext<{ largeButtons: boolean }>();

  const [activeToken, setActiveToken] = useState<ActiveToken | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [countdownMinutes, setCountdownMinutes] = useState<number | null>(null);

  const fetchDashboardData = async () => {
    try {
      const tokenRes = await api.get('/tokens/active');
      setActiveToken(tokenRes.data);
      
      const annRes = await api.get('/announcements');
      setAnnouncements(annRes.data.slice(0, 3)); // show top 3 announcements
    } catch (e) {
      console.error("Error loading devotee dashboard data:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();

    // Listen to real-time events from WebSocket via our document custom event
    const handleQueueUpdate = () => {
      fetchDashboardData();
    };

    window.addEventListener('ttd-queue-update', handleQueueUpdate);
    return () => {
      window.removeEventListener('ttd-queue-update', handleQueueUpdate);
    };
  }, []);

  // Update Countdown Timer dynamically
  useEffect(() => {
    if (!activeToken || !activeToken.reporting_time) return;

    const interval = setInterval(() => {
      const diffMs = new Date(activeToken.reporting_time).getTime() - new Date().getTime();
      const diffMins = Math.max(0, Math.floor(diffMs / (1000 * 60)));
      setCountdownMinutes(diffMins);
    }, 10000);

    // Run instantly on mount
    const diffMs = new Date(activeToken.reporting_time).getTime() - new Date().getTime();
    setCountdownMinutes(Math.max(0, Math.floor(diffMs / (1000 * 60))));

    return () => clearInterval(interval);
  }, [activeToken]);

  const getMovementLabel = (queueStatus: string | undefined) => {
    switch (queueStatus) {
      case 'OPEN': return { text: 'Moving Fast', color: 'text-green-600 bg-green-50 border-green-200' };
      case 'BUSY': return { text: 'Moving Normally', color: 'text-amber-600 bg-amber-50 border-amber-200' };
      case 'PAUSED': return { text: 'Temporarily Paused', color: 'text-orange-600 bg-orange-50 border-orange-200' };
      case 'EMERGENCY': return { text: 'Emergency Hold', color: 'text-red-600 bg-red-50 border-red-200 font-bold animate-pulse' };
      default: return { text: 'Moving Normally', color: 'text-gray-600 bg-gray-50 border-gray-200' };
    }
  };

  const getSeverityStyle = (severity: string) => {
    switch (severity) {
      case 'EMERGENCY': return 'bg-red-900/10 text-red-700 border-red-200';
      case 'CRITICAL': return 'bg-red-50 text-red-700 border-red-200';
      case 'WARNING': return 'bg-orange-50 text-orange-700 border-orange-200';
      default: return 'bg-blue-50 text-blue-700 border-blue-200';
    }
  };

  const timelineSteps = ['GENERATED', 'WAITING', 'CALLED', 'ENTERED', 'COMPLETED'];
  const currentStepIndex = activeToken ? timelineSteps.indexOf(activeToken.token_status) : -1;

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center py-20">
        <div className="w-12 h-12 border-4 border-temple-saffron border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Devotional Greeting Header */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Subtle Background Mandala Mock */}
        <div className="absolute right-0 bottom-0 opacity-5 w-40 h-40 pointer-events-none select-none">
          <svg viewBox="0 0 100 100" className="w-full h-full fill-temple-saffron">
            <circle cx="50" cy="50" r="40" />
            <circle cx="50" cy="50" r="30" />
            <circle cx="50" cy="50" r="20" />
          </svg>
        </div>

        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900">
            {t('dashboard.welcome')}, {user?.full_name}
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Today is {new Date().toLocaleDateString(language === 'te' ? 'te-IN' : 'en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>

        {/* Quick buttons */}
        <div className="flex gap-3">
          <Link
            to="/devotee/bookings/create"
            className={`bg-temple-saffron hover:bg-orange-700 text-white font-bold rounded-xl shadow-md transition-all flex items-center gap-1.5 ${
              largeButtons ? 'px-6 py-3.5 text-base' : 'px-4 py-2.5 text-xs'
            }`}
          >
            <PlayCircle className="w-4 h-4" />
            {t('navigation.create_booking')}
          </Link>
          <Link
            to="/devotee/bookings"
            className={`bg-white hover:bg-gray-50 text-gray-700 font-bold border border-gray-200 rounded-xl shadow-sm transition-all flex items-center gap-1.5 ${
              largeButtons ? 'px-6 py-3.5 text-base' : 'px-4 py-2.5 text-xs'
            }`}
          >
            {t('navigation.bookings')}
          </Link>
        </div>
      </div>

      {/* Critical Announcements Alert banner */}
      {announcements.filter(a => a.severity === 'EMERGENCY' || a.severity === 'CRITICAL').map((ann) => (
        <div key={ann.id} className="bg-red-50 border-2 border-red-200 text-red-800 p-4 rounded-2xl flex items-start gap-3 shadow-sm animate-pulse">
          <AlertTriangle className="w-6 h-6 shrink-0 text-red-600" />
          <div>
            <h4 className="font-extrabold text-sm sm:text-base">CRITICAL ALERT: {ann.title}</h4>
            <p className="text-xs sm:text-sm mt-1">{ann.message}</p>
          </div>
        </div>
      ))}

      {/* Active Token Card */}
      {activeToken ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Main Token Details Card */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="bg-[#111e38] text-white px-6 py-4 flex items-center justify-between border-b border-orange-500/20">
                <div>
                  <span className="text-[10px] text-orange-300 font-bold uppercase tracking-wider">Assigned Virtual Queue</span>
                  <h3 className="font-extrabold text-lg text-amber-400">{activeToken.queue?.queue_name || 'Allocation Pending'}</h3>
                </div>
                <div className="bg-orange-500/20 border border-orange-500/30 px-3 py-1 rounded-full text-xs font-bold text-orange-300">
                  {activeToken.booking?.darshan_type}
                </div>
              </div>

              <div className="p-6 space-y-6">
                {/* Timeline Progress */}
                <div>
                  <h4 className="text-xs font-semibold text-gray-500 uppercase mb-3">Queue Progress</h4>
                  <div className="flex items-center justify-between relative mt-4">
                    {/* Background line */}
                    <div className="absolute left-0 right-0 h-1 bg-gray-100 top-3 z-0"></div>
                    {/* Active progress line */}
                    <div 
                      className="absolute left-0 h-1 bg-temple-saffron top-3 z-0 transition-all duration-500"
                      style={{ width: `${(currentStepIndex / (timelineSteps.length - 1)) * 100}%` }}
                    ></div>

                    {timelineSteps.map((step, idx) => {
                      const isActive = idx <= currentStepIndex;
                      const isCurrent = idx === currentStepIndex;
                      return (
                        <div key={step} className="flex flex-col items-center z-10 relative">
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center border-2 transition-all ${
                            isCurrent ? 'bg-white border-temple-saffron text-temple-saffron scale-110 shadow-md' :
                            isActive ? 'bg-temple-saffron border-temple-saffron text-white' : 'bg-white border-gray-200 text-gray-400'
                          }`}>
                            {isActive && !isCurrent ? (
                              <CheckCircle className="w-4 h-4" />
                            ) : (
                              <span className="text-xs font-extrabold">{idx + 1}</span>
                            )}
                          </div>
                          <span className={`text-[9px] mt-1.5 font-bold tracking-tight text-center max-w-[65px] ${
                            isCurrent ? 'text-temple-saffron font-extrabold' : 'text-gray-500'
                          }`}>
                            {t(`token_status.${step}`)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Key Metrics grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100">
                  <div className="text-center">
                    <span className="text-[10px] text-gray-500 font-semibold block mb-1">Assigned Gate</span>
                    <span className="font-extrabold text-gray-900 text-base sm:text-lg flex items-center justify-center gap-1">
                      <MapPin className="w-4 h-4 text-temple-saffron" />
                      {activeToken.queue?.gate_number || 'TBD'}
                    </span>
                  </div>

                  <div className="text-center border-l border-gray-200">
                    <span className="text-[10px] text-gray-500 font-semibold block mb-1">Wait Time</span>
                    <span className="font-extrabold text-temple-saffron text-base sm:text-lg flex items-center justify-center gap-1">
                      <Clock className="w-4 h-4 text-temple-saffron" />
                      {activeToken.estimated_waiting_minutes} mins
                    </span>
                  </div>

                  <div className="text-center border-l border-gray-200">
                    <span className="text-[10px] text-gray-500 font-semibold block mb-1">Devotees Ahead</span>
                    <span className="font-extrabold text-gray-900 text-base sm:text-lg flex items-center justify-center gap-1">
                      <Users className="w-4 h-4 text-temple-saffron" />
                      {activeToken.people_ahead}
                    </span>
                  </div>

                  <div className="text-center border-l border-gray-200">
                    <span className="text-[10px] text-gray-500 font-semibold block mb-1">Reporting Time</span>
                    <span className="font-extrabold text-gray-900 text-sm sm:text-base block">
                      {new Date(activeToken.reporting_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>

                {/* Dynamic warning if queue is PAUSED or EMERGENCY */}
                {activeToken.queue?.status === 'PAUSED' && (
                  <div className="bg-orange-50 border border-orange-200 text-orange-800 p-3.5 rounded-xl flex items-center gap-2 text-xs">
                    <AlertTriangle className="w-5 h-5 shrink-0 text-orange-600" />
                    <span>This queue is temporarily PAUSED. Estimated wait values are preserved but movement is halted.</span>
                  </div>
                )}
                
                {activeToken.queue?.status === 'EMERGENCY' && (
                  <div className="bg-red-50 border border-red-200 text-red-800 p-3.5 rounded-xl flex items-center gap-2 text-xs font-semibold animate-pulse">
                    <ShieldAlert className="w-5 h-5 shrink-0 text-red-600" />
                    <span>EMERGENCY HOLD ACTIVE: Security teams have halted movement. Please wait in compartment.</span>
                  </div>
                )}
              </div>
            </div>

            {/* Instruction Panel */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
              <h3 className="font-bold text-gray-900 text-base">{t('dashboard.instructions')}</h3>
              <ul className="text-xs text-gray-600 space-y-2.5 list-disc pl-4">
                <li>Please report to Gate {activeToken.queue?.gate_number} within your assigned reporting window.</li>
                <li>{t('dashboard.doc_required')}</li>
                <li>Devotees with special assistance requirements should access the assistance desk near gate entry.</li>
                <li>Do not carry camera, cell phones, or electronic items inside the compartment.</li>
              </ul>
            </div>
          </div>

          {/* Right Side: QR Code Card & Live Countdown */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 text-center flex flex-col items-center">
              <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block mb-2">Gate Entry Pass</span>
              <h4 className="font-extrabold text-gray-800 text-sm mb-4">{activeToken.token_number}</h4>

              {/* Secure QR Code Representation using clean SVGs */}
              <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 flex items-center justify-center relative mb-4">
                <svg className="w-40 h-40" viewBox="0 0 100 100">
                  {/* Outer border */}
                  <rect x="2" y="2" width="96" height="96" fill="none" stroke="#d95a00" strokeWidth="2" rx="4" />
                  
                  {/* Fake QR square designs */}
                  {/* Top-left marker */}
                  <rect x="8" y="8" width="24" height="24" fill="#111e38" />
                  <rect x="12" y="12" width="16" height="16" fill="#fff" />
                  <rect x="15" y="15" width="10" height="10" fill="#111e38" />

                  {/* Top-right marker */}
                  <rect x="68" y="8" width="24" height="24" fill="#111e38" />
                  <rect x="72" y="12" width="16" height="16" fill="#fff" />
                  <rect x="75" y="15" width="10" height="10" fill="#111e38" />

                  {/* Bottom-left marker */}
                  <rect x="8" y="68" width="24" height="24" fill="#111e38" />
                  <rect x="12" y="72" width="16" height="16" fill="#fff" />
                  <rect x="15" y="75" width="10" height="10" fill="#111e38" />

                  {/* Random pixels representations */}
                  <rect x="38" y="8" width="6" height="6" fill="#111e38" />
                  <rect x="50" y="14" width="12" height="6" fill="#d95a00" />
                  <rect x="44" y="26" width="18" height="6" fill="#111e38" />
                  <rect x="8" y="38" width="12" height="6" fill="#d95a00" />
                  <rect x="26" y="44" width="6" height="12" fill="#111e38" />
                  
                  <rect x="38" y="38" width="24" height="24" fill="#111e38" />
                  <rect x="42" y="42" width="16" height="16" fill="#fff" />
                  {/* TTD sacred dot in center of QR */}
                  <circle cx="50" cy="50" r="4" fill="#d95a00" />

                  <rect x="68" y="44" width="12" height="6" fill="#111e38" />
                  <rect x="80" y="56" width="12" height="12" fill="#d95a00" />
                  <rect x="44" y="68" width="6" height="24" fill="#111e38" />
                  <rect x="56" y="80" width="24" height="6" fill="#111e38" />
                </svg>
              </div>

              <p className="text-[10px] text-gray-500 italic mb-6">
                Present this QR code to the supervisor at Gate {activeToken.queue?.gate_number} for verification.
              </p>

              {/* Countdown Card */}
              <div className="w-full bg-orange-50 border border-orange-100 rounded-xl p-4 flex flex-col items-center">
                <span className="text-[10px] text-temple-saffron font-bold uppercase tracking-wider mb-1">
                  Time Until Reporting
                </span>
                <span className="font-extrabold text-2xl text-gray-900 tracking-tight">
                  {countdownMinutes !== null ? (
                    countdownMinutes > 0 ? (
                      `${countdownMinutes} min`
                    ) : (
                      <span className="text-green-600 animate-pulse">Gate reporting active</span>
                    )
                  ) : (
                    '--'
                  )}
                </span>
              </div>
            </div>

            {/* Queue Movement Indicator Card */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
              <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block mb-2">
                Live Queue status
              </span>
              {activeToken.queue && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-600">Crowd Level:</span>
                    <span className={`font-bold px-2 py-0.5 rounded-full ${
                      activeToken.queue.crowd_level === 'LOW' ? 'bg-green-50 text-green-700' :
                      activeToken.queue.crowd_level === 'MEDIUM' ? 'bg-blue-50 text-blue-700' :
                      activeToken.queue.crowd_level === 'HIGH' ? 'bg-orange-50 text-orange-700' : 'bg-red-50 text-red-700 font-extrabold'
                    }`}>
                      {activeToken.queue.crowd_level}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs">
                    <span className="text-gray-600">Movement Rate:</span>
                    <span className={`border px-2 py-0.5 rounded-full font-semibold ${
                      getMovementLabel(activeToken.queue.status).color
                    }`}>
                      {getMovementLabel(activeToken.queue.status).text}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Empty Dashboard state */
        <div className="bg-white rounded-2xl p-10 shadow-sm border border-gray-100 text-center flex flex-col items-center">
          <div className="w-16 h-16 rounded-full bg-orange-50 flex items-center justify-center text-temple-saffron mb-4 border border-orange-100">
            <Clock className="w-8 h-8" />
          </div>
          <h3 className="font-extrabold text-gray-900 text-lg">No Active Queue Token</h3>
          <p className="text-xs text-gray-500 mt-2 max-w-sm mx-auto leading-relaxed">
            {t('dashboard.no_active_token')}
          </p>
          <Link
            to="/devotee/bookings/create"
            className="bg-temple-saffron hover:bg-orange-700 text-white font-bold px-6 py-3.5 rounded-xl shadow-md transition-all mt-6 text-sm flex items-center gap-2"
          >
            Book Darshan Now
          </Link>
        </div>
      )}

      {/* Announcements Panel */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
        <h3 className="font-bold text-gray-900 text-base">{t('navigation.announcements')}</h3>
        <div className="divide-y divide-gray-100">
          {announcements.length === 0 ? (
            <p className="text-xs text-gray-400 py-4">No recent TTD announcements or advisories.</p>
          ) : (
            announcements.map((ann) => (
              <div key={ann.id} className="py-3 flex items-start justify-between gap-4 first:pt-0 last:pb-0">
                <div>
                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border mr-2 uppercase ${getSeverityStyle(ann.severity)}`}>
                    {ann.severity}
                  </span>
                  <h4 className="font-bold text-xs text-gray-800 inline-block">{ann.title}</h4>
                  <p className="text-xs text-gray-600 mt-1 pl-0 sm:pl-2">{ann.message}</p>
                </div>
                <span className="text-[10px] text-gray-400 font-semibold shrink-0">
                  {new Date(ann.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
export default DevoteeDashboard;
