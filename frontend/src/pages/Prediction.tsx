import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchLocations } from '../api/locationApi';
import { getPrediction, fetchPredictionHistory } from '../api/predictionApi';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer 
} from 'recharts';
import { 
  BrainCircuit, TrendingUp, AlertCircle, RefreshCw, Clock, 
  Activity, Users, ShieldAlert, Sparkles 
} from 'lucide-react';

export const Prediction: React.FC = () => {
  const [selectedLoc, setSelectedLoc] = useState<string>('');
  const [selectedHorizon, setSelectedHorizon] = useState<string>('3h');

  // 1. Fetch locations
  const { data: locations, isLoading: locLoading } = useQuery<any>({
    queryKey: ['locationsList'],
    queryFn: fetchLocations,
  });

  // Automatically select first location when loaded
  React.useEffect(() => {
    if (locations && (locations as any).length > 0 && !selectedLoc) {
      setSelectedLoc((locations as any)[0].id);
    }
  }, [locations]);

  // 2. Fetch live ML prediction
  const { 
    data: prediction, 
    isLoading: predLoading, 
    error: predError, 
    refetch: refetchPrediction 
  } = useQuery<any>({
    queryKey: ['prediction', selectedLoc, selectedHorizon],
    queryFn: () => getPrediction(selectedLoc, selectedHorizon),
    enabled: !!selectedLoc,
  });

  // 3. Fetch historical trend for prediction chart
  const { data: historyData, isLoading: historyLoading } = useQuery<any>({
    queryKey: ['history', selectedLoc],
    queryFn: () => fetchPredictionHistory(selectedLoc),
    enabled: !!selectedLoc,
  });

  // Prepare chart dataset combining history and future predictions
  const getChartData = () => {
    if (!historyData) return [];
    
    // Last 12 records
    const histSlice = (historyData as any).slice(-12).map((h: any, idx: number) => ({
      time: new Date(h.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      Crowd: h.current_crowd || h.crowd_count,
      type: 'Actual'
    }));

    if (prediction && histSlice.length > 0) {
      histSlice.push({
        time: `+${selectedHorizon} (Pred)`,
        Crowd: (prediction as any).predicted_count,
        type: 'Predicted'
      });
    }

    return histSlice;
  };

  const currentLocObj = (locations as any)?.find((l: any) => l.id === selectedLoc);

  return (
    <div className="space-y-6">
      
      {/* Header Panel */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
            <BrainCircuit className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-100 tracking-tight">AI Crowd Forecasting</h2>
            <p className="text-xs text-slate-400 mt-1">Machine Learning congestion modeling for pilgrim compartments</p>
          </div>
        </div>

        {/* Location selector */}
        <div className="w-full md:w-64">
          <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">Select Complex Sector</label>
          <select 
            value={selectedLoc} 
            onChange={(e) => setSelectedLoc(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 text-slate-300 rounded-xl p-2.5 text-xs focus:border-amber-500 focus:outline-none"
            disabled={locLoading}
          >
            {locLoading ? (
              <option>Loading locations...</option>
            ) : (
              (locations as any)?.map((l: any) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* Main Prediction Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* ML Forecast Outputs */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Horizon Tabs selector */}
          <div className="bg-slate-950 border border-slate-800 p-2 rounded-xl flex gap-1">
            {['1h', '3h', '6h', '12h'].map((h) => (
              <button
                key={h}
                onClick={() => setSelectedHorizon(h)}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                  selectedHorizon === h 
                    ? 'bg-amber-500 text-slate-950 shadow-md' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {h === '1h' ? '1 Hour' : `${h.replace('h', '')} Hours`} Forecast
              </button>
            ))}
          </div>

          {/* Forecast details or Loading skeleton */}
          {predLoading ? (
            <div className="bg-slate-950 border border-slate-800 p-8 rounded-2xl space-y-6 animate-pulse">
              <div className="h-6 bg-slate-900 rounded-lg w-1/3"></div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map(i => (
                  <div key={i} className="h-20 bg-slate-900 rounded-xl"></div>
                ))}
              </div>
              <div className="h-28 bg-slate-900 rounded-xl"></div>
            </div>
          ) : predError ? (
            <div className="bg-slate-950 border border-red-900/30 p-8 rounded-2xl text-center space-y-4">
              <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
              <h3 className="font-bold text-slate-200">Prediction Engine Timeout</h3>
              <p className="text-xs text-slate-400">Failed to run regression inference models for this sector.</p>
              <button 
                onClick={() => refetchPrediction()}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-xs font-bold flex items-center gap-2 mx-auto"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Inference
              </button>
            </div>
          ) : (
            <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg space-y-6">
              <div className="flex justify-between items-center border-b border-slate-900 pb-4">
                <div>
                  <h3 className="font-bold text-slate-200">ML Forecast Outcome ({selectedHorizon})</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Model: HistGradientBoostingRegressor v1.0</p>
                </div>
                <div className={`px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 ${
                  prediction.risk_level === 'CRITICAL' ? 'bg-rose-950/40 border border-rose-500/30 text-rose-400' :
                  prediction.risk_level === 'HIGH' ? 'bg-orange-950/40 border border-orange-500/30 text-orange-400' :
                  prediction.risk_level === 'MEDIUM' ? 'bg-amber-950/40 border border-amber-500/30 text-amber-400' :
                  'bg-emerald-950/40 border border-emerald-500/30 text-emerald-400'
                }`}>
                  <Activity className="w-3.5 h-3.5" />
                  <span>{prediction.risk_level} RISK</span>
                </div>
              </div>

              {/* Grid values */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Current Crowd</span>
                  <span className="text-lg font-black text-slate-100 block mt-1">{currentLocObj ? Math.round(currentLocObj.capacity * 0.45) : 850}</span>
                </div>
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Predicted Crowd</span>
                  <span className="text-lg font-black text-amber-500 block mt-1">{prediction.predicted_count}</span>
                </div>
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Occupancy Rate</span>
                  <span className="text-lg font-black text-slate-100 block mt-1">{prediction.occupancy_percent}%</span>
                </div>
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Model Confidence</span>
                  <span className="text-lg font-black text-slate-100 block mt-1">{Math.round(prediction.confidence * 100)}%</span>
                </div>
              </div>

              {/* Actions & Alerts */}
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-200">Command Center Recommendation</h4>
                  <p className="text-xs text-slate-400 mt-1">{prediction.recommended_action}</p>
                </div>
              </div>

            </div>
          )}

          {/* Forecasting Curve Visual */}
          <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
            <div>
              <h3 className="font-bold text-sm text-slate-200">Historical vs. Forecast Trend</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Past 12 hours telemetry with AI projection</p>
            </div>
            <div className="h-60 w-full mt-6">
              {historyLoading ? (
                <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                  Loading trend curves...
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={getChartData()} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="predictionColor" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.2}/>
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="time" stroke="#64748b" fontSize={10} tickLine={false} />
                    <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#020617', borderColor: '#1e293b', color: '#f8fafc', borderRadius: '12px', fontSize: '12px' }} />
                    <Area type="monotone" dataKey="Crowd" stroke="#f59e0b" fillOpacity={1} fill="url(#predictionColor)" strokeWidth={2.5} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

        </div>

        {/* Forecast Timeline Cards */}
        <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg space-y-6 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-200">Temporal Window Forecast</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Surge predictions based on calendar spikes</p>
          </div>

          {prediction && (
            <div className="space-y-4 flex-1 my-6">
              
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-850 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Clock className="w-5 h-5 text-amber-500" />
                  <div>
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Estimated Wait Time</span>
                    <span className="text-sm font-extrabold text-slate-200 mt-0.5 block">{prediction.estimated_wait_minutes} mins</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-900 border border-slate-850 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <TrendingUp className="w-5 h-5 text-blue-500" />
                  <div>
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Peak Surge Hour</span>
                    <span className="text-sm font-extrabold text-slate-200 mt-0.5 block">{prediction.peak_time}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-900 border border-slate-850 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Clock className="w-5 h-5 text-purple-500" />
                  <div>
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Critical Peak Window</span>
                    <span className="text-sm font-extrabold text-slate-200 mt-0.5 block">{prediction.peak_window}</span>
                  </div>
                </div>
              </div>

            </div>
          )}

          <div className="text-[10px] text-slate-500 text-center border-t border-slate-900 pt-4">
            DEMO MODE · SYNTHETIC TELEMETRY ACTIVE
          </div>

        </div>

      </div>

    </div>
  );
};
export default Prediction;
