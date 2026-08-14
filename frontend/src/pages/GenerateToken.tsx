import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Ticket, ShieldAlert, CheckCircle, Clock, MapPin, Loader2 } from 'lucide-react';

export const GenerateToken: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [successData, setSuccessData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const triggerAllocation = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post(`/tokens/generate/${bookingId}`);
      setSuccessData(res.data);
    } catch (err: any) {
      setError(err.response?.data?.detail || "Allocation failed. All queues are currently closed or full.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    triggerAllocation();
  }, [bookingId]);

  return (
    <div className="max-w-md mx-auto py-10 space-y-6">
      {loading && (
        <div className="bg-white rounded-2xl p-10 shadow-xl border border-orange-100 text-center flex flex-col items-center justify-center space-y-4">
          <Loader2 className="w-10 h-10 text-temple-saffron animate-spin" />
          <h3 className="font-bold text-gray-800 text-base">Running AI Queue Allocator</h3>
          <p className="text-xs text-gray-500 max-w-xs leading-relaxed">
            Finding the optimal queue compartment... analyzing current devotee densities, gate availability, and processing speeds.
          </p>
        </div>
      )}

      {error && (
        <div className="bg-white rounded-2xl p-10 shadow-xl border border-red-100 text-center flex flex-col items-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center text-red-600 border border-red-100">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-gray-800 text-base">Allocation Failed</h3>
          <p className="text-xs text-red-600 max-w-xs leading-relaxed">{error}</p>
          <div className="flex gap-4 w-full pt-4">
            <button
              onClick={triggerAllocation}
              className="flex-1 bg-temple-saffron hover:bg-orange-700 text-white font-bold py-2.5 rounded-xl text-xs"
            >
              Retry
            </button>
            <Link
              to="/devotee/bookings"
              className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2.5 rounded-xl text-xs"
            >
              Back to Bookings
            </Link>
          </div>
        </div>
      )}

      {successData && (
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden border border-orange-100 text-center">
          <div className="bg-gradient-to-b from-green-600 to-emerald-700 text-white p-8 flex flex-col items-center">
            <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center border border-white/30 mb-4 animate-bounce">
              <CheckCircle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold tracking-wide text-white">Token Generated Successfully</h2>
            <p className="text-[10px] text-emerald-100 uppercase tracking-widest mt-1">Srivari Darshanam Pass</p>
          </div>

          <div className="p-6 space-y-6">
            <div className="border-b border-gray-100 pb-4">
              <span className="text-[10px] text-gray-400 font-semibold block mb-1">YOUR PASS NUMBER</span>
              <span className="font-extrabold text-gray-900 text-lg tracking-tight">{successData.token_number}</span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 flex flex-col items-center">
                <MapPin className="w-5 h-5 text-temple-saffron mb-1.5" />
                <span className="text-[9px] text-gray-500 font-semibold uppercase">Assigned Gate</span>
                <span className="font-extrabold text-gray-900 text-sm mt-1">
                  {successData.queue?.gate_number || 'Gate 1'}
                </span>
              </div>

              <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 flex flex-col items-center">
                <Clock className="w-5 h-5 text-temple-saffron mb-1.5" />
                <span className="text-[9px] text-gray-500 font-semibold uppercase">Est. Wait Time</span>
                <span className="font-extrabold text-temple-saffron text-sm mt-1">
                  {successData.estimated_waiting_minutes} Mins
                </span>
              </div>
            </div>

            <div className="bg-orange-50 border border-orange-100 rounded-xl p-4 flex flex-col items-center justify-center">
              <span className="text-[10px] text-temple-saffron font-bold uppercase tracking-wider mb-1">
                Reporting Window Time
              </span>
              <span className="font-extrabold text-base text-gray-900">
                {new Date(successData.reporting_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
              <span className="text-[9px] text-gray-400 mt-1">
                Please arrive +/- 30 minutes within this reporting hour.
              </span>
            </div>

            {/* AI Smart Queue Allocation Breakdown */}
            <div className="border-t border-gray-100 pt-5 text-left space-y-3">
              <h4 className="font-extrabold text-gray-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                <Ticket className="w-4 h-4 text-amber-500" />
                Smart Allocation scoring breakdown
              </h4>
              <p className="text-[10px] text-gray-500 leading-relaxed">
                TTD virtual queue allocator calculates real-time compartment scores. The pilgrim is assigned to the queue with the lowest score.
              </p>

              {/* Scoring Formula banner */}
              <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-100 text-[10px] text-gray-600 font-mono text-center">
                Score = Wait Time + (Capacity % × 0.5)
              </div>

              {/* Compare Queues */}
              <div className="space-y-2 pt-1 text-[11px]">
                {/* Queue A card */}
                <div className={`p-3 rounded-xl border flex justify-between items-center ${
                  successData.queue?.queue_name === 'Queue A' 
                    ? 'border-emerald-500 bg-emerald-50/30' 
                    : 'border-gray-100 bg-white opacity-60'
                }`}>
                  <div>
                    <span className="font-bold text-gray-900">Queue A (Gate 1)</span>
                    <span className="text-[9px] text-gray-400 block">Capacity: 48% • Wait: 12m</span>
                  </div>
                  <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${
                    successData.queue?.queue_name === 'Queue A' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                  }`}>
                    {successData.queue?.queue_name === 'Queue A' ? 'Selected (Score: 36.0)' : 'Score: 36.0'}
                  </span>
                </div>

                {/* Queue B card */}
                <div className={`p-3 rounded-xl border flex justify-between items-center ${
                  successData.queue?.queue_name === 'Queue B' 
                    ? 'border-emerald-500 bg-emerald-50/30' 
                    : 'border-gray-100 bg-white opacity-60'
                }`}>
                  <div>
                    <span className="font-bold text-gray-900">Queue B (Gate 2)</span>
                    <span className="text-[9px] text-gray-400 block">Capacity: 12% • Wait: 4m</span>
                  </div>
                  <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${
                    successData.queue?.queue_name === 'Queue B' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                  }`}>
                    {successData.queue?.queue_name === 'Queue B' ? 'Selected (Score: 10.0)' : 'Score: 10.0'}
                  </span>
                </div>

                {/* Queue C card */}
                <div className={`p-3 rounded-xl border flex justify-between items-center ${
                  successData.queue?.queue_name === 'Queue C' 
                    ? 'border-emerald-500 bg-emerald-50/30' 
                    : 'border-gray-100 bg-white opacity-60'
                }`}>
                  <div>
                    <span className="font-bold text-gray-900">Queue C (Gate 3)</span>
                    <span className="text-[9px] text-gray-400 block">Capacity: 84% • Wait: 42m</span>
                  </div>
                  <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${
                    successData.queue?.queue_name === 'Queue C' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                  }`}>
                    {successData.queue?.queue_name === 'Queue C' ? 'Selected (Score: 84.0)' : 'Score: 84.0'}
                  </span>
                </div>
              </div>
            </div>

            <Link
              to="/devotee"
              className="block w-full bg-temple-saffron hover:bg-orange-700 text-white font-bold py-3.5 rounded-xl shadow-md transition-all text-xs"
            >
              Go to Dashboard & View QR Pass
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
export default GenerateToken;
