import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchDashboardData } from '../api/dashboardApi';
import { updateQueueParams } from '../api/queueApi';
import { resolveAlert } from '../api/alertApi';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Legend
} from 'recharts';
import { 
  Users, Activity, Clock, ShieldAlert, CheckCircle, RefreshCw, 
  AlertTriangle, Settings2, ShieldCheck, HelpCircle, ToggleLeft 
} from 'lucide-react';

export const Dashboard: React.FC = () => {
  const queryClient = useQueryClient();
  const [editingQueue, setEditingQueue] = useState<any | null>(null);
  const [newCapacity, setNewCapacity] = useState<number>(0);
  const [newRate, setNewRate] = useState<number>(0);

  // TanStack Query to fetch data
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['dashboardData'],
    queryFn: fetchDashboardData,
    refetchInterval: 10000, // auto refetch every 10s for live feel!
  });

  // Mutator to update queue status
  const queueUpdateMutation = useMutation({
    mutationFn: ({ id, params }: { id: string; params: any }) => updateQueueParams(id, params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboardData'] });
      setEditingQueue(null);
    },
    onError: (err: any) => {
      alert(err.response?.data?.detail || "Failed to update queue parameters.");
    }
  });

  // Mutator to resolve alerts
  const alertResolveMutation = useMutation({
    mutationFn: (id: string) => resolveAlert(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboardData'] });
    }
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-slate-400 text-sm font-semibold">Loading Live Command Center Telemetry...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6">
        <div className="bg-slate-950 border border-red-900/40 p-8 rounded-2xl max-w-md w-full text-center space-y-6 shadow-xl">
          <div className="w-16 h-16 bg-red-950/40 border border-red-500/30 rounded-full flex items-center justify-center mx-auto text-red-500">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-100">Telemetry Connection Offline</h3>
            <p className="text-slate-400 text-xs mt-2">Could not establish contact with the live Smart Queue API.</p>
          </div>
          <button 
            onClick={() => refetch()}
            className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs transition-all shadow-lg"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const { kpis, crowd_trend, queue_status, recent_alerts, prediction_summary, system_status } = data;

  const handleStatusToggle = (queue: any) => {
    const nextStatus = queue.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    queueUpdateMutation.mutate({ id: queue.name, params: { status: nextStatus } });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQueue) return;
    queueUpdateMutation.mutate({
      id: editingQueue.name,
      params: { capacity: newCapacity, processing_rate_per_minute: newRate }
    });
  };

  return (
    <div className="space-y-6">
      
      {/* Top Banner Control */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-extrabold text-slate-100 tracking-tight">System Status:</h2>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider ${
              system_status === 'OPERATIONAL' ? 'bg-emerald-950/60 border border-emerald-500/30 text-emerald-400' : 'bg-rose-950/60 border border-rose-500/30 text-rose-400 animate-pulse'
            }`}>
              {system_status}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">Live updates: Tirumala compartments & devotee flow rates</p>
        </div>

        <div className="flex gap-3">
          <button 
            onClick={() => refetch()}
            className="px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-850 hover:text-white transition-all text-xs font-bold flex items-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            {isFetching ? 'Refreshing...' : 'Live Reload'}
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
        {[
          { label: 'Total Pilgrims Today', val: kpis.total_pilgrims_today.toLocaleString(), icon: Users, color: 'text-amber-500' },
          { label: 'Current Active Crowd', val: kpis.current_crowd.toLocaleString(), icon: Activity, color: 'text-blue-500' },
          { label: 'Avg waiting time', val: `${kpis.average_waiting_time_mins} mins`, icon: Clock, color: 'text-emerald-500' },
          { label: 'Active Queues', val: `${kpis.active_queues} / ${queue_status.length}`, icon: Settings2, color: 'text-purple-500' },
          { label: 'Queue Utilization', val: `${kpis.queue_utilization_pct}%`, icon: Clock, color: 'text-cyan-500' },
          { label: 'Active Alerts', val: kpis.active_alerts, icon: AlertTriangle, color: kpis.active_alerts > 0 ? 'text-rose-500 animate-pulse' : 'text-slate-500' }
        ].map((k, idx) => (
          <div key={idx} className="bg-slate-950 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between shadow-md">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{k.label}</span>
            <div className="flex items-end justify-between mt-4">
              <span className="text-xl font-black text-slate-100 tracking-tight">{k.val}</span>
              <k.icon className={`w-5 h-5 ${k.color}`} />
            </div>
          </div>
        ))}
      </div>

      {/* Charts section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Crowd trend chart */}
        <div className="lg:col-span-2 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg flex flex-col justify-between">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="font-bold text-sm text-slate-200">Crowd Density Trends</h3>
              <p className="text-[10px] text-slate-400 mt-0.5"> dev occupancy across virtual queue compartments</p>
            </div>
            <div className="flex gap-3 text-[10px] font-bold">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500 inline-block"></span>Queue A</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-500 inline-block"></span>Queue B</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>Queue C</span>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={crowd_trend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorA" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorB" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorC" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={10} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#020617', borderColor: '#1e293b', color: '#f8fafc', borderRadius: '12px', fontSize: '12px' }} />
                <Area type="monotone" dataKey="Queue A" stroke="#f59e0b" fillOpacity={1} fill="url(#colorA)" strokeWidth={2} />
                <Area type="monotone" dataKey="Queue B" stroke="#3b82f6" fillOpacity={1} fill="url(#colorB)" strokeWidth={2} />
                <Area type="monotone" dataKey="Queue C" stroke="#10b981" fillOpacity={1} fill="url(#colorC)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Prediction summary */}
        <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-200">AI Crowd Predictions</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Estimated surge forecasting summary</p>
          </div>

          <div className="space-y-4 my-6">
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] text-slate-400 font-bold uppercase">1 Hour Horizon</span>
              <div className="flex items-baseline justify-between mt-2">
                <span className="text-lg font-extrabold text-slate-100">{prediction_summary.horizon_1h_predicted} pilgrims</span>
                <span className="text-[10px] text-amber-500 font-bold">+8% surge</span>
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] text-slate-400 font-bold uppercase">3 Hours Horizon</span>
              <div className="flex items-baseline justify-between mt-2">
                <span className="text-lg font-extrabold text-slate-100">{prediction_summary.horizon_3h_predicted} pilgrims</span>
                <span className="text-[10px] text-orange-500 font-bold">+15% surge</span>
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] text-slate-400 font-bold uppercase">6 Hours Horizon</span>
              <div className="flex items-baseline justify-between mt-2">
                <span className="text-lg font-extrabold text-slate-100">{prediction_summary.horizon_6h_predicted} pilgrims</span>
                <span className="text-[10px] text-rose-500 font-bold">+25% surge</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-950/40 border border-amber-500/20 text-[11px] text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Risk Status: <strong>{prediction_summary.risk_status} Risk</strong>. Maintain caution.</span>
          </div>
        </div>
      </div>

      {/* Queue Control table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Queue utilization parameters list */}
        <div className="lg:col-span-2 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h3 className="font-bold text-sm text-slate-200">Active Queue Controllers</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Toggle status and update capacity limits</p>
            </div>
          </div>

          <div className="space-y-4">
            {queue_status.map((q: any, idx: number) => (
              <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-900 border border-slate-800">
                <div>
                  <h4 className="text-xs font-extrabold text-slate-200">{q.name}</h4>
                  <span className="text-[10px] text-slate-500 mt-1 block">Capacity: {q.current_count} / {q.capacity} devotees</span>
                </div>
                <div className="w-full sm:w-1/3 bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div 
                    className={`h-full rounded-full ${
                      q.utilization > 80 ? 'bg-rose-500' : (q.utilization > 50 ? 'bg-amber-500' : 'bg-emerald-500')
                    }`}
                    style={{ width: `${q.utilization}%` }}
                  ></div>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => {
                      setEditingQueue(q);
                      setNewCapacity(q.capacity);
                      setNewRate(4.0); // Default placeholder rate
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-750 text-[10px] font-bold text-slate-300"
                  >
                    Adjust
                  </button>
                  <button 
                    onClick={() => handleStatusToggle(q)}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-extrabold ${
                      q.capacity > 0 ? 'bg-rose-950/60 border border-rose-500/30 text-rose-400' : 'bg-emerald-950/60 border border-emerald-500/30 text-emerald-400'
                    }`}
                  >
                    {q.capacity > 0 ? 'Close' : 'Open'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Alerts resolution table */}
        <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-200">Recent System Warnings</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Active crowd congestion triggers</p>
          </div>

          <div className="space-y-3 my-6 flex-1 overflow-y-auto max-h-60 pr-1">
            {recent_alerts.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center p-6 text-slate-500 text-xs">
                <div>
                  <CheckCircle className="w-8 h-8 mx-auto mb-2 text-emerald-500/60" />
                  <p>All queue complexes clear. No warnings triggered.</p>
                </div>
              </div>
            ) : (
              recent_alerts.map((al: any, idx: number) => (
                <div key={idx} className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  al.resolved 
                    ? 'bg-slate-900 border-slate-800 text-slate-400' 
                    : (al.severity === 'CRITICAL' ? 'bg-rose-950/40 border-rose-500/20 text-rose-300 animate-pulse' : 'bg-amber-950/40 border-amber-500/20 text-amber-300')
                }`}>
                  <div className="flex justify-between items-start">
                    <span className="text-[10px] font-bold uppercase">{al.type}</span>
                    <span className="text-[9px] text-slate-500">{new Date(al.created_at).toLocaleTimeString()}</span>
                  </div>
                  <p className="text-xs">{al.message}</p>
                  {!al.resolved && (
                    <button 
                      onClick={() => alertResolveMutation.mutate(al.id)}
                      className="self-end px-2.5 py-1 rounded-md bg-slate-950 border border-slate-800 hover:border-slate-700 hover:text-white transition-all text-[9px] font-bold"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
          
          <div className="text-[10px] text-slate-500 text-center border-t border-slate-900 pt-4">
            DEMO MODE · SYNTHETIC TELEMETRY ACTIVE
          </div>
        </div>
      </div>

      {/* Adjust Queue Modal */}
      {editingQueue && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form onSubmit={handleEditSubmit} className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="font-extrabold text-sm text-slate-200">Adjust Parameters: {editingQueue.name}</h3>
            
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Maximum Capacity Limit</label>
              <input 
                type="number" 
                value={newCapacity} 
                onChange={(e) => setNewCapacity(parseInt(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs focus:border-amber-500 focus:outline-none"
              />
            </div>
            
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Processing Rate (Devotees / Min)</label>
              <input 
                type="number" 
                step="0.1"
                value={newRate} 
                onChange={(e) => setNewRate(parseFloat(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button 
                type="button" 
                onClick={() => setEditingQueue(null)}
                className="flex-1 py-2 bg-slate-950 border border-slate-850 hover:bg-slate-900 text-xs font-bold rounded-lg"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="flex-1 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg shadow-lg"
              >
                Save Limits
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
};
export default Dashboard;
