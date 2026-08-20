import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { Calendar, Users, CheckCircle, Clock, Ban, AlertTriangle, ShieldCheck, Ticket } from 'lucide-react';
import { useTranslation } from '../context/LanguageContext';

interface Booking {
  id: number;
  booking_reference: string;
  darshan_date: string;
  darshan_type: string;
  number_of_people: number;
  special_assistance_required: boolean;
  assistance_details?: string;
  booking_status: 'PENDING' | 'VERIFIED' | 'TOKEN_GENERATED' | 'COMPLETED' | 'CANCELLED';
  created_at: string;
}

export const MyBookings: React.FC = () => {
  const navigate = useNavigate();
  const { largeButtons } = useOutletContext<{ largeButtons: boolean }>();
  const { t } = useTranslation();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBookings = async () => {
    try {
      const res = await api.get('/bookings');
      setBookings(res.data);
    } catch (e) {
      console.error("Error fetching bookings:", e);
      setError("Failed to load booking history.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  const handleCancelBooking = async (id: number) => {
    if (!window.confirm("Are you sure you want to cancel this darshan booking? All queue positions will be lost.")) return;
    try {
      await api.post(`/bookings/${id}/cancel`);
      fetchBookings();
    } catch (err: any) {
      alert(err.response?.data?.detail || "Failed to cancel booking.");
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING': return 'bg-gray-100 text-gray-700 border-gray-200';
      case 'VERIFIED': return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'TOKEN_GENERATED': return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'COMPLETED': return 'bg-green-50 text-green-700 border-green-200';
      case 'CANCELLED': return 'bg-red-50 text-red-700 border-red-200';
      default: return 'bg-gray-50 text-gray-500 border-gray-100';
    }
  };

  if (loading) {
    return (
      <div className="flex-grow flex items-center justify-center py-20">
        <div className="w-12 h-12 border-4 border-temple-saffron border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900">Your Darshan Bookings</h2>
          <p className="text-xs text-gray-500 mt-1">Track and manage your scheduled darshanam visits</p>
        </div>
        <Link
          to="/devotee/bookings/create"
          className={`bg-temple-saffron hover:bg-orange-700 text-white font-bold rounded-xl shadow-md transition-all flex items-center gap-1.5 ${
            largeButtons ? 'px-6 py-3 text-base' : 'px-4 py-2.5 text-xs'
          }`}
        >
          Book New Darshan
        </Link>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-xs flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {bookings.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-gray-100 max-w-lg mx-auto flex flex-col items-center">
          <div className="w-12 h-12 rounded-full bg-orange-50 flex items-center justify-center text-temple-saffron mb-4">
            <Calendar className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-gray-800 text-base">No Bookings Found</h3>
          <p className="text-xs text-gray-500 mt-2">You haven't scheduled any darshan yet. Click the button above to book.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => (
            <div key={booking.id} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col md:flex-row justify-between md:items-center gap-6 hover:shadow-md transition-all duration-150">
              <div className="space-y-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-extrabold text-sm sm:text-base text-gray-900">{booking.booking_reference}</span>
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${getStatusBadge(booking.booking_status)}`}>
                    {booking.booking_status}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-gray-600">
                  <span className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-gray-400" />
                    Darshan Date: <strong>{new Date(booking.darshan_date).toLocaleDateString()}</strong>
                  </span>
                  <span className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-gray-400" />
                    Pilgrims: <strong>{booking.number_of_people} Devotees</strong>
                  </span>
                  <span className="flex items-center gap-2 sm:col-span-2">
                    <Clock className="w-4 h-4 text-gray-400" />
                    Category: <strong>{booking.darshan_type}</strong>
                  </span>
                  {booking.special_assistance_required && (
                    <span className="flex items-center gap-2 text-orange-600 sm:col-span-2 font-semibold">
                      <ShieldCheck className="w-4 h-4 text-orange-500" />
                      Special Assistance: {booking.assistance_details}
                    </span>
                  )}
                </div>
              </div>

              {/* Action columns */}
              <div className="flex items-center gap-3 self-end md:self-center">
                {/* Devotees can generate token for PENDING / VERIFIED. (Normally only VERIFIED but for ease of demo we allow pending too) */}
                {(booking.booking_status === 'PENDING' || booking.booking_status === 'VERIFIED') && (
                  <>
                    <button
                      onClick={() => navigate(`/devotee/token/generate/${booking.id}`)}
                      className="bg-temple-saffron hover:bg-orange-700 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all"
                    >
                      <Ticket className="w-4 h-4" />
                      {t('buttons.generate_token')}
                    </button>
                    <button
                      onClick={() => handleCancelBooking(booking.id)}
                      className="bg-white hover:bg-red-50 text-red-600 border border-red-200 hover:border-red-300 font-semibold px-3 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all"
                    >
                      <Ban className="w-4 h-4" />
                      Cancel
                    </button>
                  </>
                )}

                {booking.booking_status === 'TOKEN_GENERATED' && (
                  <Link
                    to="/devotee"
                    className="bg-white hover:bg-orange-50 text-temple-saffron border border-orange-200 hover:border-orange-300 font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-sm"
                  >
                    View Active Pass
                  </Link>
                )}
                
                {booking.booking_status === 'COMPLETED' && (
                  <Link
                    to={`/devotee/feedback?token_id=${booking.id}`} // we will map feedback correctly
                    className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all"
                  >
                    Submit Feedback
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
export default MyBookings;
