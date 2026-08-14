import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, 
  ResponsiveContainer, LineChart, Line, AreaChart, Area, Legend
} from 'recharts';
import { 
  ShieldAlert, Settings, RefreshCw, Volume2, UserCheck, 
  Activity, Users, Clock, AlertTriangle, FileSpreadsheet, Play, Power, FastForward
} from 'lucide-react';
import { Link } from 'react-router-dom';

interface QueueData {
  id: number;
  queue_name: string;
  gate_number: string;
  maximum_capacity: number;
  current_count: number;
  processing_rate_per_minute: number;
  status: 'OPEN' | 'BUSY' | 'PAUSED' | 'CLOSED' | 'EMERGENCY';
  crowd_level: string;
  average_waiting_time: number;
}

interface Summary {
  total_bookings_today: number;
  active_tokens: number;
  devotees_waiting: number;
  devotees_entered: number;
  completed_tokens: number;
  missed_tokens: number;
  avg_waiting_time_mins: number;
  critical_queues: number;
}

export const AdminDashboard: React.FC = () => {
  const [queues, setQueues] = useState<QueueData[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Announcement inputs
  const [showAnnModal, setShowAnnModal] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annSeverity, setAnnSeverity] = useState('INFO');
  const [selectedQueueForAnn, setSelectedQueueForAnn] = useState<number | 'all'>('all');

  // Queue edit inputs
  const [editingQueue, setEditingQueue] = useState<QueueData | null>(null);
  const [newCapacity, setNewCapacity] = useState<number>(0);
  const [newRate, setNewRate] = useState<number>(0);
  const [newGate, setNewGate] = useState<string>('');

  const loadData = async () => {
    try {
      const qRes = await api.get('/queues');
      setQueues(qRes.data);
      
      const sRes = await api.get('/reports/summary');
      setSummary(sRes.data);
    } catch (e) {
      console.error("Error loading admin dashboard datasets:", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();

    // Listen to real-time events via websocket notifications in layout
    const handleUpdate = () => {
      loadData();
    };

    window.addEventListener('ttd-queue-update', handleUpdate);
    return () => {
      window.removeEventListener('ttd-queue-update', handleUpdate);
    };
  }, []);

  const handleQueueStatusChange = async (queueId: number, status: string) => {
    try {
      await api.put(`/queues/${queueId}`, { status });
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.detail || "Failed to update queue status.");
    }
  };

  const handleQueueSettingsUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQueue) return;

    try {
      await api.put(`/queues/${editingQueue.id}`, {
        maximum_capacity: newCapacity,
        processing_rate_per_minute: newRate,
        gate_number: newGate
      });
      setEditingQueue(null);
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.detail || "Failed to update queue parameters.");
    }
  };

  const triggerEmergencyAll = async () => {
    if (!window.confirm("WARNING: Activate Emergency Hold across ALL queues? Devotees will receive push alerts immediately.")) return;
    try {
      await api.post('/demo/simulate', { action: 'EMERGENCY' });
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.detail || "Failed to trigger emergency mode.");
    }
  };

  const submitAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/announcements', {
        title: annTitle,
        message: annMessage,
        severity: annSeverity,
        target_queue_id: selectedQueueForAnn === 'all' ? null : selectedQueueForAnn
      });
      setShowAnnModal(false);
      setAnnTitle('');
      setAnnMessage('');
      alert("Announcement broadcasted successfully.");
    } catch (err: any) {
      alert(err.response?.data?.detail || "Failed to send announcement.");
    }
  };

  const triggerSimulationCmd = async (action: string, queueId?: number) => {
    setRefreshing(true);
    try {
      await api.post('/demo/simulate', { action, queue_id: queueId });
      loadData();
    } catch (err: any) {
      alert(err.response?.data?.detail || "Simulation control error.");
      setRefreshing(false);
    }
  };

  // Prepare chart datasets
  const queueChartData = queues.map(q => ({
    name: q.queue_name,
    Occupancy: q.current_count,
    Capacity: q.maximum_capacity,
    WaitTime: q.average_waiting_time
  }));

  // Mock hourly data for premium look
  const hourlyChartData = [
    { hour: '06:00', Tokens: 12, Entries: 8 },
    { hour: '08:00', Tokens: 34, Entries: 20 },
    { hour: '10:00', Tokens: 78, Entries: 45 },
    { hour: '12:00', Tokens: 56, Entries: 62 },
    { hour: '14:00', Tokens: 42, Entries: 38 },
    { hour: '16:00', Tokens: 68, Entries: 50 },
    { hour: '18:00', Tokens: 95, Entries: 72 },
    { hour: '20:00', Tokens: 30, Entries: 80 },
  ];

  if (loading || !summary) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-temple-saffron border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner & Control Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900 tracking-tight">Admin Live Operations Console</h2>
          <p className="text-xs text-gray-500 mt-1">Real-time smart queue telemetry and parameters control</p>
        </div>

        <div className="flex gap-2 flex-wrap">
          <button
            onClick={triggerEmergencyAll}
            className="bg-red-700 hover:bg-red-800 text-white font-bold py-2.5 px-4 rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all"
          >
            <ShieldAlert className="w-4 h-4" />
            Trigger Emergency Hold
          </button>
          
          <button
            onClick={() => setShowAnnModal(true)}
            className="bg-temple-saffron hover:bg-orange-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all"
          >
            <Volume2 className="w-4 h-4" />
            Broadcast Alert
          </button>
          
          <button
            onClick={() => { setRefreshing(true); loadData(); }}
            className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2.5 px-3 rounded-xl text-xs flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-orange-50 text-temple-saffron rounded-xl"><Users className="w-6 h-6" /></div>
          <div>
            <span className="text-[10px] text-gray-400 font-bold block uppercase">Bookings Today</span>
            <span className="font-extrabold text-xl text-gray-900">{summary.total_bookings_today}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-blue-50 text-blue-700 rounded-xl"><Activity className="w-6 h-6" /></div>
          <div>
            <span className="text-[10px] text-gray-400 font-bold block uppercase">Active Waiting</span>
            <span className="font-extrabold text-xl text-blue-700">{summary.devotees_waiting}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-green-50 text-green-700 rounded-xl"><UserCheck className="w-6 h-6" /></div>
          <div>
            <span className="text-[10px] text-gray-400 font-bold block uppercase">Devotees Entered</span>
            <span className="font-extrabold text-xl text-green-700">{summary.devotees_entered}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-purple-50 text-purple-700 rounded-xl"><Clock className="w-6 h-6" /></div>
          <div>
            <span className="text-[10px] text-gray-400 font-bold block uppercase">Avg Wait (Mins)</span>
            <span className="font-extrabold text-xl text-purple-700">{summary.avg_waiting_time_mins}</span>
          </div>
        </div>
      </div>

      {/* Simulator Shortcut Panel */}
      <div className="bg-gradient-to-r from-blue-900 to-indigo-950 text-white rounded-2xl p-6 shadow-md space-y-4">
        <div className="flex justify-between items-center border-b border-white/10 pb-3">
          <h3 className="font-bold text-sm tracking-wide text-amber-400 flex items-center gap-2">
            <Power className="w-4 h-4" />
            Dev Demo Simulator Quick Triggers
          </h3>
          <span className="text-[10px] bg-amber-400/20 text-amber-300 font-bold px-2 py-0.5 rounded border border-amber-400/30">
            HACKATHON MODE ACTIVE
          </span>
        </div>

        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => triggerSimulationCmd('START')}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-4 rounded-xl text-xs flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            Populate Devotees (Simulate 500 Devotees)
          </button>
          
          <button
            onClick={() => triggerSimulationCmd('CROWD_UP')}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-3 rounded-xl text-xs flex items-center gap-1"
          >
            Increase Crowd (+10 devotees)
          </button>

          <button
            onClick={() => triggerSimulationCmd('CROWD_DOWN')}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-3 rounded-xl text-xs flex items-center gap-1"
          >
            Reduce Crowd (Exit 5)
          </button>

          <button
            onClick={() => triggerSimulationCmd('RESET')}
            className="bg-white/10 hover:bg-white/20 text-white font-bold py-2 px-3 rounded-xl text-xs"
          >
            Reset Simulator
          </button>
        </div>
      </div>

      {/* Queues telemetrics table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-5 border-b border-gray-100 flex justify-between items-center">
          <h3 className="font-bold text-gray-900 text-sm">Active Queues Status</h3>
        </div>

        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100 text-gray-500 uppercase tracking-wider text-[10px] font-bold">
                <th className="p-4">Queue Name</th>
                <th className="p-4">Gate</th>
                <th className="p-4">Devotees / Max</th>
                <th className="p-4">Rate (tokens/min)</th>
                <th className="p-4">Avg Wait</th>
                <th className="p-4">Crowd Density</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700">
              {queues.map((q) => (
                <tr key={q.id} className="hover:bg-gray-50/50">
                  <td className="p-4 font-bold text-gray-900">{q.queue_name}</td>
                  <td className="p-4 font-semibold">{q.gate_number}</td>
                  <td className="p-4">
                    <strong>{q.current_count}</strong> / {q.maximum_capacity}
                    <div className="w-24 bg-gray-100 h-1.5 rounded-full mt-1 overflow-hidden">
                      <div 
                        className={`h-full rounded-full ${
                          q.crowd_level === 'LOW' ? 'bg-green-500' :
                          q.crowd_level === 'MEDIUM' ? 'bg-blue-500' :
                          q.crowd_level === 'HIGH' ? 'bg-orange-500' : 'bg-red-500'
                        }`}
                        style={{ width: `${Math.min(100, (q.current_count / q.maximum_capacity) * 100)}%` }}
                      ></div>
                    </div>
                  </td>
                  <td className="p-4 font-semibold">{q.processing_rate_per_minute}</td>
                  <td className="p-4 text-purple-700 font-extrabold">{q.average_waiting_time} mins</td>
                  <td className="p-4">
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                      q.crowd_level === 'LOW' ? 'bg-green-50 text-green-700 border-green-200' :
                      q.crowd_level === 'MEDIUM' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                      q.crowd_level === 'HIGH' ? 'bg-orange-50 text-orange-700 border-orange-200' : 'bg-red-50 text-red-700 border-red-200 font-extrabold animate-pulse'
                    }`}>
                      {q.crowd_level}
                    </span>
                  </td>
                  <td className="p-4">
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                      q.status === 'OPEN' ? 'bg-green-50 text-green-700 border-green-200' :
                      q.status === 'BUSY' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                      q.status === 'PAUSED' ? 'bg-orange-50 text-orange-700 border-orange-200' :
                      q.status === 'CLOSED' ? 'bg-gray-100 text-gray-600 border-gray-300' : 'bg-red-50 text-red-700 border-red-200'
                    }`}>
                      {q.status}
                    </span>
                  </td>
                  <td className="p-4 text-right flex justify-end gap-1.5 items-center">
                    {/* Simulator call triggers */}
                    <button
                      onClick={() => triggerSimulationCmd('NEXT_GROUP', q.id)}
                      className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-1 rounded text-[10px] font-bold flex items-center gap-0.5"
                      title="Simulate calling next group"
                    >
                      <FastForward className="w-3 h-3" />
                      Call Next
                    </button>

                    <button
                      onClick={() => {
                        setEditingQueue(q);
                        setNewCapacity(q.maximum_capacity);
                        setNewRate(q.processing_rate_per_minute);
                        setNewGate(q.gate_number);
                      }}
                      className="bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700 p-1.5 rounded"
                      title="Edit Settings"
                    >
                      <Settings className="w-3.5 h-3.5" />
                    </button>

                    <select
                      value={q.status}
                      onChange={(e) => handleQueueStatusChange(q.id, e.target.value)}
                      className="bg-transparent border border-gray-200 rounded px-1.5 py-1 text-[10px] focus:outline-none cursor-pointer"
                    >
                      <option value="OPEN">Open</option>
                      <option value="BUSY">Busy</option>
                      <option value="PAUSED">Pause</option>
                      <option value="CLOSED">Close</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Telemetry charts dashboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Queue occupancy comparison bar */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-4">
          <h3 className="font-bold text-gray-800 text-sm">Queue Occupancy (Active Devotees)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={queueChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" stroke="#6b7280" style={{ fontSize: 10 }} />
                <YAxis stroke="#6b7280" style={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="Occupancy" fill="#d95a00" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Capacity" fill="#e5e7eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Tokens and Entries line */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-4">
          <h3 className="font-bold text-gray-800 text-sm">Tokens Generated vs Completed today</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hourlyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="hour" stroke="#6b7280" style={{ fontSize: 10 }} />
                <YAxis stroke="#6b7280" style={{ fontSize: 10 }} />
                <Tooltip />
                <Legend style={{ fontSize: 10 }} />
                <Line type="monotone" dataKey="Tokens" stroke="#111e38" strokeWidth={2.5} activeDot={{ r: 8 }} />
                <Line type="monotone" dataKey="Entries" stroke="#10b981" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Editing Queue Modal */}
      {editingQueue && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl overflow-hidden max-w-sm w-full border border-orange-100">
            <div className="bg-[#111e38] text-white px-6 py-4 flex items-center justify-between">
              <h3 className="font-bold text-sm text-amber-400">Settings: {editingQueue.queue_name}</h3>
              <button onClick={() => setEditingQueue(null)} className="text-white hover:text-gray-200 font-bold">✕</button>
            </div>

            <form onSubmit={handleQueueSettingsUpdate} className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-1">Gate Number</label>
                <input
                  type="text"
                  value={newGate}
                  onChange={(e) => setNewGate(e.target.value)}
                  required
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl py-2 px-3 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-1">Max Capacity</label>
                <input
                  type="number"
                  value={newCapacity}
                  onChange={(e) => setNewCapacity(parseInt(e.target.value) || 0)}
                  required
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl py-2 px-3 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-1">Processing Rate (devotees/min)</label>
                <input
                  type="number"
                  step="0.1"
                  value={newRate}
                  onChange={(e) => setNewRate(parseFloat(e.target.value) || 0)}
                  required
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl py-2 px-3 text-xs"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  className="flex-1 bg-temple-saffron hover:bg-orange-700 text-white font-bold py-2.5 rounded-xl text-xs"
                >
                  Save Settings
                </button>
                <button
                  type="button"
                  onClick={() => setEditingQueue(null)}
                  className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2.5 rounded-xl text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Broadcast Alert Modal */}
      {showAnnModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl overflow-hidden max-w-md w-full border border-orange-100">
            <div className="bg-[#111e38] text-white px-6 py-4 flex items-center justify-between">
              <h3 className="font-bold text-sm text-amber-400">Broadcast Announcement</h3>
              <button onClick={() => setShowAnnModal(false)} className="text-white hover:text-gray-200 font-bold">✕</button>
            </div>

            <form onSubmit={submitAnnouncement} className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-1">Alert Title</label>
                <input
                  type="text"
                  placeholder="e.g. Compartment Delay / Gate Closure"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  required
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl py-2 px-3 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-1">Alert Severity</label>
                <select
                  value={annSeverity}
                  onChange={(e) => setAnnSeverity(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl py-2 px-3 text-xs cursor-pointer"
                >
                  <option value="INFO">General Info (INFO)</option>
                  <option value="WARNING">Warning (WARNING)</option>
                  <option value="CRITICAL">Critical Hold (CRITICAL)</option>
                  <option value="EMERGENCY">Emergency (EMERGENCY)</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-1">Target Queue</label>
                <select
                  value={selectedQueueForAnn}
                  onChange={(e) => setSelectedQueueForAnn(e.target.value === 'all' ? 'all' : parseInt(e.target.value))}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl py-2 px-3 text-xs cursor-pointer"
                >
                  <option value="all">All Queues (General)</option>
                  {queues.map(q => (
                    <option key={q.id} value={q.id}>{q.queue_name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-1">Message Text</label>
                <textarea
                  placeholder="Type broadcast message..."
                  value={annMessage}
                  onChange={(e) => setAnnMessage(e.target.value)}
                  required
                  rows={3}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs"
                ></textarea>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  className="flex-1 bg-temple-saffron hover:bg-orange-700 text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1"
                >
                  <Volume2 className="w-4 h-4" />
                  Broadcast
                </button>
                <button
                  type="button"
                  onClick={() => setShowAnnModal(false)}
                  className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold py-2.5 rounded-xl text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default AdminDashboard;
