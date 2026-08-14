import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchPilgrims, registerPilgrim, updatePilgrim } from '../api/pilgrimApi';
import { fetchQueues } from '../api/queueApi';
import { 
  Users, UserPlus, Search, ShieldCheck, Clock, 
  Trash2, RefreshCw, X, Check, Eye 
} from 'lucide-react';

export const Pilgrims: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showRegModal, setShowRegModal] = useState<boolean>(false);
  
  // Registration form inputs
  const [regName, setRegName] = useState<string>('');
  const [regMobile, setRegMobile] = useState<string>('');
  const [regEmail, setRegEmail] = useState<string>('');
  const [regDarshanType, setRegDarshanType] = useState<string>('General Darshan');
  const [regQueueId, setRegQueueId] = useState<string>('');

  // 1. Fetch pilgrims
  const { data: pilgrims, isLoading, refetch } = useQuery({
    queryKey: ['pilgrimsList'],
    queryFn: fetchPilgrims,
  });

  // 2. Fetch queues for registration select dropdown
  const { data: queues } = useQuery({
    queryKey: ['registerQueues'],
    queryFn: fetchQueues,
  });

  // 3. Mutation for creating pilgrim
  const createMutation = useMutation({
    mutationFn: (pData: any) => registerPilgrim(pData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pilgrimsList'] });
      setShowRegModal(false);
      // Reset fields
      setRegName('');
      setRegMobile('');
      setRegEmail('');
    },
    onError: (err: any) => {
      alert(err.response?.data?.detail || "Failed to register pilgrim.");
    }
  });

  // 4. Mutation for updating pilgrim status
  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => updatePilgrim(id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pilgrimsList'] });
    }
  });

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName || !regMobile) return;
    createMutation.mutate({
      name: regName,
      mobile: regMobile,
      email: regEmail || undefined,
      darshan_type: regDarshanType,
      queue_id: regQueueId || undefined
    });
  };

  // Filter list
  const filteredPilgrims = pilgrims?.filter((p: any) => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.token_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.mobile.includes(searchTerm)
  );

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-100 tracking-tight">Pilgrim Management</h2>
            <p className="text-xs text-slate-400 mt-1">Register devotees and update status check logs</p>
          </div>
        </div>

        <div className="flex gap-2 w-full sm:w-auto">
          <button 
            onClick={() => setShowRegModal(true)}
            className="flex-1 sm:flex-initial py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg transition-all"
          >
            <UserPlus className="w-4 h-4" />
            Register Devotee
          </button>
          
          <button 
            onClick={() => refetch()}
            className="py-2.5 px-3 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-850 text-slate-400 hover:text-white transition-all text-xs"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main List Table */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl shadow-lg overflow-hidden">
        
        {/* Search bar controls */}
        <div className="p-4 border-b border-slate-900 bg-slate-950/40 flex items-center gap-2">
          <Search className="w-4 h-4 text-slate-500 ml-2" />
          <input 
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name, token number, or mobile..."
            className="w-full sm:w-80 bg-slate-900 border border-slate-850 rounded-lg p-2 text-xs focus:border-amber-500 focus:outline-none text-slate-300"
          />
        </div>

        {/* Table list */}
        {isLoading ? (
          <div className="p-12 text-center text-slate-500 text-xs">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-amber-500/60" />
            <p>Loading pilgrim logs...</p>
          </div>
        ) : filteredPilgrims?.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-xs">
            No matching pilgrims found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-900 text-slate-500 text-[10px] uppercase font-bold tracking-wider">
                  <th className="p-4">Devotee Name</th>
                  <th className="p-4">Token Number</th>
                  <th className="p-4">Mobile</th>
                  <th className="p-4">Assigned Queue</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Entry Time</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/60 text-xs text-slate-350">
                {filteredPilgrims?.map((p: any) => {
                  const pQueue = queues?.find((q: any) => q.id === p.queue_id);
                  return (
                    <tr key={p.id} className="hover:bg-slate-900/40 transition-colors">
                      <td className="p-4 font-bold text-slate-200">{p.name}</td>
                      <td className="p-4 font-mono text-amber-500 font-semibold">{p.token_number}</td>
                      <td className="p-4 text-slate-400">{p.mobile}</td>
                      <td className="p-4 font-semibold text-slate-200">{pQueue ? pQueue.name : 'Unallocated'}</td>
                      <td className="p-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-extrabold tracking-wider ${
                          p.status === 'COMPLETED' ? 'bg-emerald-950/60 border border-emerald-500/30 text-emerald-400' :
                          p.status === 'CALLED' ? 'bg-blue-950/60 border border-blue-500/30 text-blue-400' :
                          p.status === 'WAITING' ? 'bg-amber-950/60 border border-amber-500/30 text-amber-400' :
                          'bg-slate-900 border border-slate-800 text-slate-500'
                        }`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="p-4 text-slate-500">
                        {p.actual_entry_time ? new Date(p.actual_entry_time).toLocaleTimeString() : '--:--'}
                      </td>
                      <td className="p-4 text-right space-x-2">
                        {p.status === 'WAITING' && (
                          <button
                            onClick={() => updateStatusMutation.mutate({ id: p.id, status: 'CALLED' })}
                            className="px-2 py-1 rounded bg-blue-950 border border-blue-900 hover:border-blue-700 text-blue-400 font-bold text-[9px]"
                          >
                            Call Gate
                          </button>
                        )}
                        {p.status === 'CALLED' && (
                          <button
                            onClick={() => updateStatusMutation.mutate({ id: p.id, status: 'ENTERED' })}
                            className="px-2 py-1 rounded bg-amber-950 border border-amber-900 hover:border-amber-700 text-amber-400 font-bold text-[9px]"
                          >
                            Admit Gate
                          </button>
                        )}
                        {p.status === 'ENTERED' && (
                          <button
                            onClick={() => updateStatusMutation.mutate({ id: p.id, status: 'COMPLETED' })}
                            className="px-2 py-1 rounded bg-emerald-950 border border-emerald-900 hover:border-emerald-700 text-emerald-400 font-bold text-[9px]"
                          >
                            Complete
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

      </div>

      {/* Registration Modal */}
      {showRegModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form onSubmit={handleRegisterSubmit} className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-sm w-full space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-850 pb-3">
              <h3 className="font-extrabold text-sm text-slate-200">Register Pilgrim Darshan</h3>
              <button type="button" onClick={() => setShowRegModal(false)} className="text-slate-500 hover:text-slate-300">
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Devotee Full Name</label>
              <input 
                type="text" 
                required
                value={regName} 
                onChange={(e) => setRegName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-200"
              />
            </div>
            
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Mobile Number</label>
              <input 
                type="tel" 
                required
                value={regMobile} 
                onChange={(e) => setRegMobile(e.target.value)}
                className="w-full bg-slate-950 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-200"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Email Address (Optional)</label>
              <input 
                type="email" 
                value={regEmail} 
                onChange={(e) => setRegEmail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-200"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Darshan Ticket Type</label>
              <select 
                value={regDarshanType} 
                onChange={(e) => setRegDarshanType(e.target.value)}
                className="w-full bg-slate-950 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-300"
              >
                <option value="General Darshan">General Darshan</option>
                <option value="Special Entry Darshan">Special Entry Darshan (Rs. 300)</option>
                <option value="Divya Darshan">Divya Darshan (Footpath)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Queue Channel Allocation</label>
              <select 
                value={regQueueId} 
                onChange={(e) => setRegQueueId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-350"
              >
                <option value="">Auto-allocate on registration</option>
                {queues?.map((q: any) => (
                  <option key={q.id} value={q.id}>{q.name}</option>
                ))}
              </select>
            </div>

            <div className="flex gap-2 pt-2">
              <button 
                type="button" 
                onClick={() => setShowRegModal(false)}
                className="flex-1 py-2 bg-slate-950 border border-slate-850 hover:bg-slate-900 text-xs font-bold rounded-lg text-slate-450"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                disabled={createMutation.isPending}
                className="flex-1 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg shadow-lg flex items-center justify-center gap-1.5"
              >
                {createMutation.isPending ? 'Saving...' : 'Save Devotee'}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
};
export default Pilgrims;
