import React, { useState } from 'react';
import api from '../services/api';
import { useNavigate, useOutletContext, Link } from 'react-router-dom';
import { Calendar, Users, HelpCircle, ShieldAlert, Award, FileText, Check } from 'lucide-react';

export const CreateBooking: React.FC = () => {
  const navigate = useNavigate();
  const { largeButtons } = useOutletContext<{ largeButtons: boolean }>();

  const [darshanDate, setDarshanDate] = useState('');
  const [darshanType, setDarshanType] = useState('Special Entry Darshan');
  const [peopleCount, setPeopleCount] = useState(1);
  const [specialAssistance, setSpecialAssistance] = useState(false);
  const [assistanceDetails, setAssistanceDetails] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Minimum allowed date is today
  const todayStr = new Date().toISOString().split('T')[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (specialAssistance && !assistanceDetails.trim()) {
      setError("Please describe the special assistance requirements.");
      setLoading(false);
      return;
    }

    try {
      await api.post('/bookings', {
        darshan_date: darshanDate,
        darshan_type: darshanType,
        number_of_people: peopleCount,
        special_assistance_required: specialAssistance,
        assistance_details: specialAssistance ? assistanceDetails : null
      });
      
      // On success redirect to devotee dashboard / bookings list
      navigate('/devotee/bookings');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to submit booking request');
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/devotee" className="text-gray-500 hover:text-temple-saffron font-bold text-xs uppercase tracking-wider">
          ← Back to Dashboard
        </Link>
      </div>

      <div className="bg-white rounded-2xl shadow-xl overflow-hidden border border-orange-100">
        {/* Banner */}
        <div className="bg-[#111e38] text-white px-6 py-6 relative">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-temple-saffron to-yellow-400"></div>
          <h2 className="text-xl font-bold tracking-wide text-amber-400">Book Srivari Darshanam</h2>
          <p className="text-[10px] text-orange-200 mt-1 uppercase tracking-widest font-semibold">
            Tirumala Tirupati Devasthanams Live Queue System
          </p>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 flex items-start gap-2 bg-red-50 text-red-700 p-3.5 rounded-lg border border-red-200 text-xs">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* Date selection */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-2">
                  Darshan Date
                </label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-3.5 w-5 h-5 text-gray-400" />
                  <input
                    type="date"
                    min={todayStr}
                    value={darshanDate}
                    onChange={(e) => setDarshanDate(e.target.value)}
                    required
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl py-3 pl-10 pr-4 text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron transition-all"
                  />
                </div>
              </div>

              {/* Darshan Type selection */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-2">
                  Darshan Category
                </label>
                <select
                  value={darshanType}
                  onChange={(e) => setDarshanType(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl py-3 px-4 text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron cursor-pointer"
                >
                  <option value="Special Entry Darshan">Special Entry Darshan (₹300)</option>
                  <option value="General Darshan">General Darshan (Free)</option>
                  <option value="VIP Break Darshan">VIP Break Darshan</option>
                  <option value="VVIP Break Darshan">VVIP Break Darshan</option>
                </select>
              </div>
            </div>

            {/* People count */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-2">
                Number of Devotees (Maximum 10 per booking)
              </label>
              <div className="relative">
                <Users className="absolute left-3 top-3.5 w-5 h-5 text-gray-400" />
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={peopleCount}
                  onChange={(e) => setPeopleCount(parseInt(e.target.value) || 1)}
                  required
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl py-3 pl-10 pr-4 text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron"
                />
              </div>
              <span className="text-[10px] text-gray-400 mt-1 block">
                All devotees under this booking reference will remain grouped together in the same queue allocation.
              </span>
            </div>

            {/* Special assistance check */}
            <div className="bg-orange-50/50 p-4 rounded-xl border border-orange-100">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={specialAssistance}
                  onChange={(e) => setSpecialAssistance(e.target.checked)}
                  className="w-4 h-4 rounded text-temple-saffron focus:ring-temple-saffron cursor-pointer"
                />
                <span className="text-xs font-bold text-gray-800">
                  Requires Special Assistance (Senior Citizen, Medical, Infant)
                </span>
              </label>

              {specialAssistance && (
                <div className="mt-3">
                  <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-1">
                    Describe Assistance Details (e.g. Wheelchair support, Medical assistance)
                  </label>
                  <textarea
                    placeholder="Provide details..."
                    value={assistanceDetails}
                    onChange={(e) => setAssistanceDetails(e.target.value)}
                    rows={3}
                    className="w-full bg-white border border-gray-200 rounded-xl p-3 text-xs focus:outline-none focus:ring-2 focus:ring-temple-saffron"
                  ></textarea>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-4">
              <button
                type="submit"
                disabled={loading}
                className={`flex-1 bg-temple-saffron hover:bg-orange-700 text-white font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 ${
                  largeButtons ? 'py-4 text-base' : 'py-3 text-xs'
                }`}
              >
                {loading ? 'Booking Darshan...' : 'Confirm Darshan Booking'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default CreateBooking;
