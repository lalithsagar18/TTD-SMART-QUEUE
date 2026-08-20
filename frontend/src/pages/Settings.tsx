import React, { useState } from 'react';
import { 
  Settings, ShieldCheck, HelpCircle, Save, 
  Sliders, AlertTriangle, Play, RefreshCw 
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const [occupancyThreshold, setOccupancyThreshold] = useState<number>(80);
  const [waitMultiplier, setWaitMultiplier] = useState<number>(2.0);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveSuccess(true);
    setTimeout(() => {
      setSaveSuccess(false);
    }, 3000);
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex justify-between items-center bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-100 tracking-tight">System Settings</h2>
            <p className="text-xs text-slate-400 mt-1">Configure ML model thresholds and alert rules parameters</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Side: Parameters Form */}
        <div className="lg:col-span-2 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
          <div className="flex items-center gap-2 mb-6">
            <Sliders className="w-4 h-4 text-amber-500" />
            <h3 className="font-bold text-sm text-slate-200">Algorithmic Settings</h3>
          </div>

          <form onSubmit={handleSave} className="space-y-6">
            
            <div className="space-y-2">
              <label className="text-[10px] text-slate-450 font-bold uppercase tracking-wider block">Queue Overflow Threshold (%)</label>
              <p className="text-[10px] text-slate-500">Trigger automatic system alert warnings when queue capacity occupancy exceeds this limit.</p>
              <div className="flex items-center gap-3">
                <input 
                  type="range" 
                  min="50" 
                  max="95"
                  value={occupancyThreshold} 
                  onChange={(e) => setOccupancyThreshold(parseInt(e.target.value))}
                  className="flex-1 bg-slate-900 border border-slate-800 rounded-lg accent-amber-500"
                />
                <span className="text-sm font-extrabold text-amber-500 tracking-tight w-12 text-right">{occupancyThreshold}%</span>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-900 pt-6">
              <label className="text-[10px] text-slate-450 font-bold uppercase tracking-wider block">Estimated Wait Time Penalty Weight</label>
              <p className="text-[10px] text-slate-500">Penalty scaling factor applied recursively inside the smart allocation scorer when queue congestion overflows.</p>
              <input 
                type="number" 
                step="0.1"
                min="0.5"
                max="5.0"
                value={waitMultiplier} 
                onChange={(e) => setWaitMultiplier(parseFloat(e.target.value))}
                className="w-32 bg-slate-900 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-200"
              />
            </div>

            <div className="flex items-center gap-3 pt-6 border-t border-slate-900">
              <button 
                type="submit"
                className="py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold rounded-xl text-xs transition-all shadow-lg flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                Save System Parameters
              </button>
              
              {saveSuccess && (
                <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" />
                  Parameters saved successfully.
                </span>
              )}
            </div>

          </form>

        </div>

        {/* Right Side: Security Watermarks */}
        <div className="lg:col-span-1 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg flex flex-col justify-between">
          <div className="space-y-6">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <h3 className="font-bold text-sm text-slate-200">Alert Escalation Levels</h3>
            </div>

            <div className="space-y-3">
              <div className="p-3 bg-slate-900 border border-slate-850 rounded-xl flex items-center justify-between">
                <span className="text-[10px] text-slate-400 font-bold uppercase">LOW risk threshold</span>
                <span className="text-xs font-bold text-emerald-400">0 - 50%</span>
              </div>
              <div className="p-3 bg-slate-900 border border-slate-850 rounded-xl flex items-center justify-between">
                <span className="text-[10px] text-slate-400 font-bold uppercase">MEDIUM risk threshold</span>
                <span className="text-xs font-bold text-amber-500">50 - 70%</span>
              </div>
              <div className="p-3 bg-slate-900 border border-slate-850 rounded-xl flex items-center justify-between">
                <span className="text-[10px] text-slate-400 font-bold uppercase">HIGH risk threshold</span>
                <span className="text-xs font-bold text-orange-500">70 - 90%</span>
              </div>
              <div className="p-3 bg-slate-900 border border-slate-850 rounded-xl flex items-center justify-between">
                <span className="text-[10px] text-slate-400 font-bold uppercase">CRITICAL risk threshold</span>
                <span className="text-xs font-bold text-rose-500 animate-pulse">90% +</span>
              </div>
            </div>
          </div>

          <div className="text-[10px] text-slate-650 text-center border-t border-slate-900 pt-4">
            Security config changes are logged in the System Audit Trails.
          </div>

        </div>

      </div>

    </div>
  );
};
export default SettingsPage;
