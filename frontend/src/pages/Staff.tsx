import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchStaff, assignStaffTask, updateStaffStatus } from '../api/staffApi';
import { fetchLocations } from '../api/locationApi';
import { 
  Users2, UserCheck, Shield, MapPin, 
  Clock, Plus, RefreshCw, X, Award, CheckCircle 
} from 'lucide-react';

export const Staff: React.FC = () => {
  const queryClient = useQueryClient();
  const [assigningStaff, setAssigningStaff] = useState<any | null>(null);
  
  // Roster inputs
  const [selectedLocId, setSelectedLocId] = useState<string>('');
  const [assignedTask, setAssignedTask] = useState<string>('');

  // 1. Fetch staff members
  const { data: staff, isLoading: staffLoading, refetch } = useQuery({
    queryKey: ['staffRoster'],
    queryFn: fetchStaff,
  });

  // 2. Fetch locations
  const { data: locations } = useQuery({
    queryKey: ['staffLocations'],
    queryFn: fetchLocations,
  });

  // 3. Assign task mutation
  const assignMutation = useMutation({
    mutationFn: (assignData: any) => assignStaffTask(assignData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staffRoster'] });
      setAssigningStaff(null);
      setAssignedTask('');
      setSelectedLocId('');
    },
    onError: (err: any) => {
      alert(err.response?.data?.detail || "Task assignment failed.");
    }
  });

  // 4. Update status mutation
  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => updateStaffStatus(id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staffRoster'] });
    }
  });

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningStaff || !selectedLocId || !assignedTask) return;
    assignMutation.mutate({
      staff_id: assigningStaff.id,
      location_id: selectedLocId,
      task: assignedTask
    });
  };

  const getLocName = (id: string) => {
    const loc = locations?.find((l: any) => l.id === id);
    return loc ? loc.name : 'Unassigned';
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex justify-between items-center bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
            <Users2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-100 tracking-tight">Staff shift Management</h2>
            <p className="text-xs text-slate-400 mt-1">Assign duties, allocate shift zones and track response statuses</p>
          </div>
        </div>

        <button 
          onClick={() => refetch()}
          className="px-4 py-2.5 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-850 hover:text-white transition-all text-xs font-bold flex items-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Roster
        </button>
      </div>

      {/* Staff Roster Grid */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl shadow-lg p-6">
        <h3 className="font-bold text-sm text-slate-200 mb-6">Staff Shift Roster</h3>
        
        {staffLoading ? (
          <div className="p-12 text-center text-slate-550 text-xs">
            Loading staff shift records...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {staff?.map((s: any) => (
              <div key={s.id} className="p-5 rounded-2xl bg-slate-900 border border-slate-850 flex flex-col justify-between gap-4">
                
                <div className="space-y-2">
                  <div className="flex justify-between items-start">
                    <h4 className="font-extrabold text-sm text-slate-200">{s.name}</h4>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold tracking-wider ${
                      s.status === 'AVAILABLE' ? 'bg-emerald-950/60 border border-emerald-500/30 text-emerald-400' :
                      s.status === 'BUSY' ? 'bg-blue-950/60 border border-blue-500/30 text-blue-400' :
                      s.status === 'EMERGENCY' ? 'bg-rose-950/60 border border-rose-500/30 text-rose-400 animate-pulse' :
                      'bg-slate-950 border border-slate-850 text-slate-500'
                    }`}>{s.status}</span>
                  </div>

                  <span className="text-[10px] text-amber-500 font-bold block uppercase tracking-wider">{s.department}</span>
                  
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400 pt-2 border-t border-slate-850">
                    <MapPin className="w-3.5 h-3.5 text-slate-500" />
                    <span>Zone: <strong>{getLocName(s.location_id)}</strong></span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Task: <strong className="text-slate-300">{s.current_task || 'Monitoring compartment entries'}</strong></span>
                  </div>
                </div>

                <div className="flex gap-2 pt-2 border-t border-slate-850/60">
                  <button 
                    onClick={() => setAssigningStaff(s)}
                    className="flex-1 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-[10px] font-bold text-slate-300"
                  >
                    Assign Task
                  </button>
                  {s.status === 'BUSY' && (
                    <button 
                      onClick={() => updateStatusMutation.mutate({ id: s.id, status: 'AVAILABLE' })}
                      className="px-3 py-2 rounded-xl bg-emerald-950/60 border border-emerald-500/20 hover:border-emerald-500/40 text-[10px] font-bold text-emerald-400 flex items-center justify-center gap-1"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      Free
                    </button>
                  )}
                </div>

              </div>
            ))}
          </div>
        )}
      </div>

      {/* Task Assignment Modal */}
      {assigningStaff && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form onSubmit={handleAssignSubmit} className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-sm w-full space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-850 pb-3">
              <h3 className="font-extrabold text-sm text-slate-200">Dispatch Duty: {assigningStaff.name}</h3>
              <button type="button" onClick={() => setAssigningStaff(null)} className="text-slate-500 hover:text-slate-300">
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Duty location Sector</label>
              <select 
                value={selectedLocId} 
                onChange={(e) => setSelectedLocId(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-300"
              >
                <option value="">-- Choose location sector --</option>
                {locations?.map((l: any) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Task / Assignment Details</label>
              <input 
                type="text" 
                required
                value={assignedTask} 
                onChange={(e) => setAssignedTask(e.target.value)}
                placeholder="e.g. Manage Gate 1 entrance validation"
                className="w-full bg-slate-950 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-200"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button 
                type="button" 
                onClick={() => setAssigningStaff(null)}
                className="flex-1 py-2 bg-slate-950 border border-slate-850 hover:bg-slate-900 text-xs font-bold rounded-lg text-slate-450"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="flex-1 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg shadow-lg flex items-center justify-center gap-1.5"
              >
                Assign Duty
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
};
export default Staff;
