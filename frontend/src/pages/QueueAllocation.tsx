import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchQueues, allocateSmartQueue } from '../api/queueApi';
import { fetchPilgrims } from '../api/pilgrimApi';
import { 
  ListOrdered, Award, Clock, ArrowRight, UserCheck, ShieldAlert, 
  HelpCircle, RefreshCw, BarChart2 
} from 'lucide-react';

export const QueueAllocation: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedPilgrim, setSelectedPilgrim] = useState<string>('');
  const [selectedPriority, setSelectedPriority] = useState<string>('normal');
  const [allocationResult, setAllocationResult] = useState<any | null>(null);

  // 1. Fetch live queues status
  const { data: queues, isLoading: queuesLoading, refetch: refetchQueues } = useQuery({
    queryKey: ['allocationQueues'],
    queryFn: fetchQueues,
  });

  // 2. Fetch pilgrims list
  const { data: pilgrims, isLoading: pilgrimsLoading } = useQuery({
    queryKey: ['allocationPilgrims'],
    queryFn: fetchPilgrims,
  });

  // 3. Mutation for running queue allocation
  const allocateMutation = useMutation({
    mutationFn: () => allocateSmartQueue(selectedPilgrim, selectedPriority),
    onSuccess: (data) => {
      setAllocationResult(data);
      queryClient.invalidateQueries({ queryKey: ['allocationQueues'] });
      queryClient.invalidateQueries({ queryKey: ['allocationPilgrims'] });
    },
    onError: (err: any) => {
      alert(err.response?.data?.detail || "Allocation failed. Please make sure the pilgrim exists.");
    }
  });

  const handleAllocationRun = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPilgrim) return;
    allocateMutation.mutate();
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex justify-between items-center bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
            <ListOrdered className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-100 tracking-tight">Smart Queue Allocation</h2>
            <p className="text-xs text-slate-400 mt-1">Multi-criteria allocation scoring engine for Vaikuntam complexes</p>
          </div>
        </div>

        <button 
          onClick={() => refetchQueues()}
          className="px-4 py-2 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-850 hover:text-white transition-all text-xs font-bold flex items-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Status
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Side: Form Runner */}
        <div className="lg:col-span-1 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg space-y-6">
          <div>
            <h3 className="font-bold text-sm text-slate-200">Run Allocation Scorer</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Assign a pilgrim to the optimal queue path</p>
          </div>

          <form onSubmit={handleAllocationRun} className="space-y-4">
            
            <div className="space-y-1">
              <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Select Pilgrim</label>
              <select 
                value={selectedPilgrim} 
                onChange={(e) => setSelectedPilgrim(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 text-slate-300 rounded-xl p-3 text-xs focus:border-amber-500 focus:outline-none"
                disabled={pilgrimsLoading}
              >
                <option value="">-- Choose Pilgrim --</option>
                {pilgrims?.map((p: any) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.token_number})</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Access Priority</label>
              <div className="flex gap-2">
                {[
                  { label: 'Normal pilgrim', val: 'normal' },
                  { label: 'High Priority (VIP)', val: 'high' }
                ].map(p => (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => setSelectedPriority(p.val)}
                    className={`flex-1 py-2.5 text-xs font-bold rounded-xl border transition-all ${
                      selectedPriority === p.val 
                        ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-md' 
                        : 'border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <button 
              type="submit"
              disabled={!selectedPilgrim || allocateMutation.isPending}
              className="w-full py-3 bg-amber-500 hover:bg-amber-600 disabled:bg-slate-800 disabled:text-slate-600 text-slate-950 font-extrabold rounded-xl text-xs transition-all shadow-lg flex items-center justify-center gap-2"
            >
              {allocateMutation.isPending ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Running Scoring Algorithms...
                </>
              ) : (
                <>
                  <Award className="w-4 h-4" />
                  Evaluate Best Queue
                </>
              )}
            </button>

          </form>

          {/* Allocation Outcome Display */}
          {allocationResult && (
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-850 space-y-4">
              <span className="text-[10px] text-amber-500 font-bold uppercase tracking-widest block">Allocation Result</span>
              
              <div className="flex items-center justify-between border-b border-slate-850 pb-3">
                <span className="text-xs text-slate-400">Assigned Queue:</span>
                <span className="text-sm font-extrabold text-amber-400">{allocationResult.queue_name}</span>
              </div>
              
              <div className="flex items-center justify-between border-b border-slate-850 pb-3">
                <span className="text-xs text-slate-400">Est. Wait Time:</span>
                <span className="text-xs font-bold text-slate-100 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-emerald-500" />
                  {allocationResult.estimated_wait_time} minutes
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-slate-850 pb-3">
                <span className="text-xs text-slate-400">Optimal Match Score:</span>
                <span className="text-xs font-extrabold text-slate-100">{allocationResult.allocation_score * 100}%</span>
              </div>

              <div className="text-[11px] text-slate-400 italic bg-slate-950 p-2.5 rounded-lg border border-slate-850">
                Reason: {allocationResult.reason}
              </div>
            </div>
          )}

        </div>

        {/* Right Side: Active queues status */}
        <div className="lg:col-span-2 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg space-y-6">
          <div>
            <h3 className="font-bold text-sm text-slate-200">Active Pilgrim Channels</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Real-time parameters affecting the allocation logic</p>
          </div>

          {queuesLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-20 bg-slate-900 rounded-xl animate-pulse"></div>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {queues?.map((q: any) => {
                const occupancyRatio = q.capacity > 0 ? (q.current_count / q.capacity) * 100 : 0;
                return (
                  <div key={q.id} className="p-5 rounded-2xl bg-slate-900 border border-slate-850 flex flex-col sm:flex-row justify-between gap-4">
                    <div className="space-y-1">
                      <h4 className="font-extrabold text-sm text-slate-200">{q.name}</h4>
                      <div className="flex items-center gap-4 text-[10px] text-slate-400">
                        <span>Status: <strong className={q.status === 'OPEN' ? 'text-emerald-400' : 'text-rose-400'}>{q.status}</strong></span>
                        <span>Capacity: {q.current_count} / {q.capacity}</span>
                      </div>
                    </div>

                    {/* Progress details */}
                    <div className="flex-1 max-w-xs self-center">
                      <div className="flex justify-between text-[9px] text-slate-400 mb-1 font-bold">
                        <span>Occupancy</span>
                        <span>{Math.round(occupancyRatio)}%</span>
                      </div>
                      <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div 
                          className={`h-full rounded-full ${
                            occupancyRatio > 80 ? 'bg-rose-500' : (occupancyRatio > 50 ? 'bg-amber-500' : 'bg-emerald-500')
                          }`}
                          style={{ width: `${occupancyRatio}%` }}
                        ></div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end justify-center">
                      <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Est. Wait</span>
                      <span className="text-sm font-black text-slate-100 flex items-center gap-1 mt-1">
                        <Clock className="w-4 h-4 text-amber-500" />
                        {Math.round(q.current_count / q.processing_rate_per_minute)}m
                      </span>
                    </div>

                  </div>
                );
              })}
            </div>
          )}

          <div className="text-[10px] text-slate-500 text-center border-t border-slate-900 pt-4">
            Smart Queue Algorithm dynamically evaluates wait times and allocates devotee entries.
          </div>

        </div>

      </div>

    </div>
  );
};
export default QueueAllocation;
