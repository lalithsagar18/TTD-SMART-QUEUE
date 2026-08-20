import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchAnalyticsData } from '../api/analyticsApi';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, 
  ResponsiveContainer, LineChart, Line, AreaChart, Area, Legend
} from 'recharts';
import { 
  BarChart3, Calendar, Users, Clock, Award, 
  Settings2, FileSpreadsheet, RefreshCw 
} from 'lucide-react';

export const Analytics: React.FC = () => {
  const [filterDays, setFilterDays] = useState<number>(7);

  // Fetch analytics data
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['analyticsData', filterDays],
    queryFn: () => fetchAnalyticsData(filterDays),
  });

  if (isLoading || !data) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-slate-400 text-sm font-semibold">Aggregating historical report data...</p>
        </div>
      </div>
    );
  }

  const { summary, daily_trends, hourly_forecast } = data;

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-100 tracking-tight">System Analytics</h2>
            <p className="text-xs text-slate-400 mt-1">Devotee flow telemetry logs and queue modeling performance</p>
          </div>
        </div>

        {/* Period Filter */}
        <div className="flex gap-1.5 bg-slate-900 border border-slate-800 p-1.5 rounded-xl text-[10px] font-bold text-slate-455 w-full sm:w-auto">
          {[
            { label: 'Today', val: 1 },
            { label: '7 Days', val: 7 },
            { label: '30 Days', val: 30 }
          ].map(p => (
            <button
              key={p.val}
              onClick={() => setFilterDays(p.val)}
              className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg transition-all ${
                filterDays === p.val 
                  ? 'bg-amber-500 text-slate-950 shadow-md font-bold' 
                  : 'hover:text-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Devotees Count', val: summary.total_pilgrims_period.toLocaleString(), desc: `Total in past ${filterDays} days`, icon: Users, color: 'text-amber-500' },
          { label: 'Average Waiting Time', val: `${summary.avg_waiting_time_period} mins`, desc: 'Average queue wait duration', icon: Clock, color: 'text-blue-500' },
          { label: 'Channel Utilization', val: `${summary.average_queue_utilization}%`, desc: 'Average compartment capacity load', icon: Settings2, color: 'text-emerald-500' },
          { label: 'Prediction Accuracy', val: `${summary.prediction_accuracy}%`, desc: 'HistGradientBoosting accuracy rate', icon: Award, color: 'text-purple-500' }
        ].map((k, idx) => (
          <div key={idx} className="bg-slate-950 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between shadow-md">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{k.label}</span>
            <div className="mt-4">
              <span className="text-xl font-black text-slate-100 tracking-tight block">{k.val}</span>
              <span className="text-[10px] text-slate-500 mt-1 block">{k.desc}</span>
            </div>
            <div className="mt-4 border-t border-slate-900 pt-3 flex justify-end">
              <k.icon className={`w-4 h-4 ${k.color}`} />
            </div>
          </div>
        ))}
      </div>

      {/* Recharts Displays */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Daily flow chart */}
        <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
          <div>
            <h3 className="font-bold text-sm text-slate-200">Pilgrim Admissions Flow</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Daily volume of pilgrims admitted</p>
          </div>
          <div className="h-64 w-full mt-6">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={daily_trends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={9} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={9} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#020617', borderColor: '#1e293b', color: '#f8fafc', borderRadius: '12px', fontSize: '11px' }} />
                <Bar dataKey="pilgrims" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Avg waiting time chart */}
        <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
          <div>
            <h3 className="font-bold text-sm text-slate-200">Compartment Waiting Times</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Average delay minutes trend</p>
          </div>
          <div className="h-64 w-full mt-6">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={daily_trends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={9} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={9} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#020617', borderColor: '#1e293b', color: '#f8fafc', borderRadius: '12px', fontSize: '11px' }} />
                <Line type="monotone" dataKey="avg_wait_minutes" stroke="#3b82f6" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

    </div>
  );
};
export default Analytics;
