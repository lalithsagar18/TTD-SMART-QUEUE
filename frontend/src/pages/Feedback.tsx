import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { Star, ShieldAlert, CheckCircle, MessageSquare } from 'lucide-react';

interface CompletedToken {
  id: number;
  token_number: string;
  booking?: {
    darshan_date: string;
    darshan_type: string;
  };
}

export const Feedback: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tokenQueryParam = searchParams.get('token_id');

  const [completedTokens, setCompletedTokens] = useState<CompletedToken[]>([]);
  const [selectedTokenId, setSelectedTokenId] = useState<number | null>(null);
  
  const [overall, setOverall] = useState(5);
  const [waiting, setWaiting] = useState(5);
  const [staff, setStaff] = useState(5);
  const [cleanliness, setCleanliness] = useState(5);
  
  const [comments, setComments] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const fetchCompletedTokens = async () => {
      try {
        const res = await api.get('/tokens/history');
        // Filter out completed tokens
        const completed = res.data.filter((t: any) => t.token_status === 'COMPLETED');
        setCompletedTokens(completed);
        
        if (tokenQueryParam) {
          setSelectedTokenId(parseInt(tokenQueryParam));
        } else if (completed.length > 0) {
          setSelectedTokenId(completed[0].id);
        }
      } catch (err) {
        console.error("Error loading completed tokens:", err);
      }
    };
    fetchCompletedTokens();
  }, [tokenQueryParam]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTokenId) {
      setError("Please select a completed token.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await api.post('/feedback', {
        token_id: selectedTokenId,
        overall_rating: overall,
        waiting_time_rating: waiting,
        staff_support_rating: staff,
        cleanliness_rating: cleanliness,
        comments: comments || null
      });
      setSuccess(true);
    } catch (err: any) {
      setError(err.response?.data?.detail || "Feedback submission failed. You might have already submitted reviews for this token.");
    } finally {
      setLoading(false);
    }
  };

  const renderStarSelector = (value: number, setValue: (v: number) => void) => {
    return (
      <div className="flex gap-1.5 justify-center">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            type="button"
            key={star}
            onClick={() => setValue(star)}
            className="focus:outline-none transition-transform active:scale-95"
          >
            <Star 
              className={`w-8 h-8 ${
                star <= value ? 'text-amber-400 fill-amber-400' : 'text-gray-200'
              }`} 
            />
          </button>
        ))}
      </div>
    );
  };

  if (success) {
    return (
      <div className="max-w-md mx-auto py-12 text-center bg-white rounded-2xl shadow-xl border border-orange-100 p-8 flex flex-col items-center">
        <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 mb-4">
          <CheckCircle className="w-6 h-6" />
        </div>
        <h3 className="font-extrabold text-gray-900 text-lg">Thank You for Your Feedback!</h3>
        <p className="text-xs text-gray-500 mt-2 max-w-xs leading-relaxed">
          Your feedback helps Tirumala Tirupati Devasthanams improve the queue experience and ML prediction accuracies for other devotees.
        </p>
        <Link
          to="/devotee"
          className="w-full bg-temple-saffron hover:bg-orange-700 text-white font-bold py-3.5 rounded-xl mt-6 text-xs shadow-md transition-all"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/devotee" className="text-gray-500 hover:text-temple-saffron font-bold text-xs uppercase tracking-wider">
          ← Back to Dashboard
        </Link>
      </div>

      <div className="bg-white rounded-2xl shadow-xl overflow-hidden border border-orange-100">
        <div className="bg-[#111e38] text-white px-6 py-6 relative">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-temple-saffron to-yellow-400"></div>
          <h2 className="text-xl font-bold tracking-wide text-amber-400">Darshan Feedback Survey</h2>
          <p className="text-[10px] text-orange-200 mt-1 uppercase tracking-widest font-semibold">
            Share your experience to improve TTD smart queue parameters
          </p>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 flex items-start gap-2 bg-red-50 text-red-700 p-3.5 rounded-lg border border-red-200 text-xs">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {completedTokens.length === 0 ? (
            <div className="text-center py-10 flex flex-col items-center">
              <MessageSquare className="w-10 h-10 text-gray-300 mb-2" />
              <h4 className="font-bold text-gray-800 text-sm">No Completed Visits Found</h4>
              <p className="text-xs text-gray-500 max-w-xs mt-1">
                Feedback surveys can only be completed after your token status is marked as COMPLETED by gate staff.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Select completed token */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-2">
                  Select Completed Token Visit
                </label>
                <select
                  value={selectedTokenId || ''}
                  onChange={(e) => setSelectedTokenId(parseInt(e.target.value) || null)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl py-3 px-4 text-gray-900 focus:outline-none focus:ring-2 focus:ring-temple-saffron font-bold text-xs"
                >
                  {completedTokens.map(tok => (
                    <option key={tok.id} value={tok.id}>
                      {tok.token_number} - {tok.booking?.darshan_type} ({new Date(tok.booking?.darshan_date || '').toLocaleDateString()})
                    </option>
                  ))}
                </select>
              </div>

              {/* Ratings */}
              <div className="space-y-5 border-t border-gray-100 pt-5">
                <div className="text-center">
                  <span className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-2">Overall Experience</span>
                  {renderStarSelector(overall, setOverall)}
                </div>

                <div className="text-center border-t border-gray-50 pt-4">
                  <span className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-2">Waiting Time Accuracy</span>
                  {renderStarSelector(waiting, setWaiting)}
                </div>

                <div className="text-center border-t border-gray-50 pt-4">
                  <span className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-2">Staff & Support Friendly nature</span>
                  {renderStarSelector(staff, setStaff)}
                </div>

                <div className="text-center border-t border-gray-50 pt-4">
                  <span className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-2">Sanitation & Cleanliness</span>
                  {renderStarSelector(cleanliness, setCleanliness)}
                </div>
              </div>

              {/* Suggestions */}
              <div className="border-t border-gray-100 pt-5">
                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-2">
                  Additional Comments or Suggestions
                </label>
                <textarea
                  placeholder="Tell us what could be improved..."
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  rows={4}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs focus:outline-none focus:ring-2 focus:ring-temple-saffron"
                ></textarea>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-temple-saffron hover:bg-orange-700 text-white font-bold py-3.5 rounded-xl shadow-md transition-all text-xs"
              >
                {loading ? 'Submitting Review...' : 'Submit Feedback survey'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
export default Feedback;
