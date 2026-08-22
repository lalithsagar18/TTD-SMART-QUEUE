import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { 
  FileSpreadsheet, ShieldAlert, Cpu, BarChart3, 
  HelpCircle, RefreshCw, ChevronLeft, ChevronRight, Search 
} from 'lucide-react';

interface AuditLog {
  id: number;
  user_id: number;
  action: string;
  entity_type: string;
  entity_id?: number;
  previous_value?: string;
  new_value?: string;
  created_at: string;
}

interface MLMetrics {
  best_model_name?: string;
  metrics?: Record<string, { MAE: number, RMSE: number, R2: number }>;
}

export const Reports: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [mlData, setMlData] = useState<MLMetrics | null>(null);
  
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [loadingMl, setLoadingMl] = useState(true);
  
  const [actionSearch, setActionSearch] = useState('');
  const [limit, setLimit] = useState(25);
  const [offset, setOffset] = useState(0);

  const fetchLogs = async () => {
    setLoadingLogs(true);
    try {
      const res = await api.get(`/reports/audit-logs?limit=${limit}&offset=${offset}&action=${actionSearch}`);
      setLogs(res.data);
    } catch (e) {
      console.error("Error loading audit logs:", e);
    } finally {
      setLoadingLogs(false);
    }
  };

  const fetchMLMetrics = async () => {
    setLoadingMl(true);
    try {
      const res = await api.get('/reports/prediction-accuracy');
      setMlData(res.data);
    } catch (e) {
      console.error("Error loading prediction accuracy logs:", e);
    } finally {
      setLoadingMl(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [offset, limit]);

  useEffect(() => {
    fetchMLMetrics();
  }, []);

  const handleExport = (endpoint: string) => {
    // Direct link to download API
    const apiBaseUrl = (import.meta as any).env.VITE_API_URL || 'http://localhost:8000';
    window.open(`${apiBaseUrl}/reports/export/${endpoint}`, '_blank');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900 tracking-tight">Reports & ML Analytics</h2>
          <p className="text-xs text-gray-500 mt-1">Download CSV records and analyze AI machine learning model performance</p>
        </div>

        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => handleExport('bookings')}
            className="bg-temple-saffron hover:bg-orange-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Bookings CSV
          </button>
          
          <button
            onClick={() => handleExport('scans')}
            className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-2.5 px-4 rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export QR Entry Logs
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Side: ML Models Accuracy analysis */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-6">
          <h3 className="font-bold text-gray-900 text-sm flex items-center gap-2 border-b border-gray-100 pb-3">
            <Cpu className="w-5 h-5 text-temple-saffron" />
            AI Waiting-Time Estimator Performance
          </h3>

          {loadingMl ? (
            <div className="flex justify-center py-10">
              <div className="w-6 h-6 border-2 border-temple-saffron border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : mlData && mlData.metrics ? (
            <div className="space-y-6">
              <div className="bg-orange-50 border border-orange-100 rounded-xl p-4 text-xs">
                <span className="text-[10px] text-temple-saffron font-bold block uppercase mb-0.5">Active Prediction Model</span>
                <span className="font-extrabold text-gray-800">{mlData.best_model_name}</span>
                <span className="text-[9px] text-gray-400 block mt-1">Automatically selected based on lowest MAE validation score.</span>
              </div>

              {/* Table of tested models */}
              <div className="space-y-4">
                <span className="text-[10px] text-gray-400 font-bold block uppercase">Validation Scores comparison</span>
                <div className="space-y-3">
                  {Object.entries(mlData.metrics).map(([name, scores]) => {
                    const isBest = name === mlData.best_model_name;
                    return (
                      <div key={name} className={`p-3 rounded-xl border transition-all ${
                        isBest ? 'bg-amber-50/50 border-amber-200' : 'bg-gray-50/50 border-gray-100'
                      }`}>
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-bold text-gray-800">{name}</span>
                          {isBest && <span className="bg-amber-400 text-blue-950 font-bold text-[8px] px-1.5 py-0.5 rounded uppercase">Best</span>}
                        </div>
                        <div className="grid grid-cols-3 gap-2 mt-2 text-[9px] font-semibold text-gray-500">
                          <div>MAE: <strong className="text-gray-800">{scores.MAE}</strong></div>
                          <div>RMSE: <strong className="text-gray-800">{scores.RMSE}</strong></div>
                          <div>R²: <strong className="text-gray-800">{scores.R2}</strong></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-gray-50 p-4 rounded-xl text-center text-xs text-gray-400">
              ML Model not yet trained. Run simulation above to compile synthetic devotee wait matrices.
            </div>
          )}
        </div>

        {/* Right Side: Paginated Audit logs table */}
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col h-[550px]">
          <h3 className="font-bold text-gray-900 text-sm flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
            <span className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-800" />
              Security System Audit Trail
            </span>
            <button 
              onClick={fetchLogs}
              className="text-[10px] text-gray-500 font-bold flex items-center gap-1 hover:underline"
            >
              <RefreshCw className="w-3 h-3" />
              Refresh Logs
            </button>
          </h3>

          {/* Filter controls */}
          <div className="flex gap-2 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search action logs..."
                value={actionSearch}
                onChange={(e) => setActionSearch(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl py-2 pl-9 pr-4 text-xs focus:outline-none focus:ring-2 focus:ring-temple-saffron"
              />
            </div>
            <button
              onClick={() => { setOffset(0); fetchLogs(); }}
              className="bg-[#111e38] text-white font-bold py-2 px-4 rounded-xl text-xs"
            >
              Search
            </button>
          </div>

          {/* Logs List */}
          <div className="flex-grow overflow-y-auto divide-y divide-gray-50 pr-2">
            {loadingLogs ? (
              <div className="h-full flex items-center justify-center">
                <div className="w-6 h-6 border-2 border-temple-saffron border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : logs.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-gray-400">
                No matching logs recorded.
              </div>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="py-2.5 text-[11px] leading-relaxed">
                  <div className="flex justify-between items-start gap-4">
                    <span className="font-bold text-gray-800 uppercase tracking-wide bg-gray-100 border border-gray-200 px-2 py-0.5 rounded text-[9px]">
                      {log.action}
                    </span>
                    <span className="text-[9px] text-gray-400 font-semibold">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-1 text-gray-600 font-semibold">
                    Target Table: {log.entity_type} (ID: {log.entity_id || 'N/A'})
                  </div>
                  {log.previous_value && (
                    <div className="text-[10px] text-red-600 bg-red-50/50 p-1.5 rounded mt-1 overflow-x-auto">
                      Prev: {log.previous_value}
                    </div>
                  )}
                  {log.new_value && (
                    <div className="text-[10px] text-green-700 bg-green-50/40 p-1.5 rounded mt-1 overflow-x-auto">
                      New: {log.new_value}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Pagination */}
          <div className="border-t border-gray-100 pt-3 mt-4 flex items-center justify-between text-xs text-gray-500 font-semibold">
            <span>Showing last {logs.length} events</span>
            <div className="flex gap-2">
              <button
                onClick={() => setOffset(prev => Math.max(0, prev - limit))}
                disabled={offset === 0}
                className="p-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setOffset(prev => prev + limit)}
                disabled={logs.length < limit}
                className="p-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
export default Reports;
