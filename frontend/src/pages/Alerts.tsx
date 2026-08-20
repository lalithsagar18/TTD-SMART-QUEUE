import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchAlerts, createAlert, resolveAlert } from '../api/alertApi';
import { fetchLocations } from '../api/locationApi';
import { fetchStaff, assignStaffTask } from '../api/staffApi';
import { 
  AlertTriangle, ShieldAlert, Plus, CheckCircle, 
  MapPin, Clock, Users, X, Send, Award, BellRing 
} from 'lucide-react';

export const Alerts: React.FC = () => {
  const queryClient = useQueryClient();
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [assigningAlert, setAssigningAlert] = useState<any | null>(null);

  // Form states
  const [alertType, setAlertType] = useState<string>('CROWD_SURGE');
  const [alertSeverity, setAlertSeverity] = useState<string>('WARNING');
  const [alertMessage, setAlertMessage] = useState<string>('');
  const [alertLocId, setAlertLocId] = useState<string>('');
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');

  // 1. Fetch alerts
  const { data: alerts, isLoading, refetch } = useQuery({
    queryKey: ['alertsList'],
    queryFn: fetchAlerts,
  });

  // 2. Fetch locations for dropdown
  const { data: locations } = useQuery({
    queryKey: ['alertsLocations'],
    queryFn: fetchLocations,
  });

  // 3. Fetch staff members
  const { data: staff } = useQuery({
    queryKey: ['alertsStaff'],
    queryFn: fetchStaff,
  });

  // 4. Create alert mutation
  const createMutation = useMutation({
    mutationFn: (aData: any) => createAlert(aData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alertsList'] });
      setShowAddModal(false);
      setAlertMessage('');
    }
  });

  // 5. Resolve alert mutation
  const resolveMutation = useMutation({
    mutationFn: (id: string) => resolveAlert(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alertsList'] });
    }
  });

  // 6. Assign staff mutation
  const assignStaffMutation = useMutation({
    mutationFn: (assignData: any) => assignStaffTask(assignData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alertsList'] });
      queryClient.invalidateQueries({ queryKey: ['alertsStaff'] });
      setAssigningAlert(null);
      setSelectedStaffId('');
    }
  });

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertMessage) return;
    createMutation.mutate({
      type: alertType,
      severity: alertSeverity,
      message: alertMessage,
      location_id: alertLocId || undefined
    });
  };

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffId || !assigningAlert) return;
    assignStaffMutation.mutate({
      staff_id: selectedStaffId,
      location_id: assigningAlert.location_id,
      task: `RESPOND TO ALERT: ${assigningAlert.message}`
    });
  };

  // Find location object by ID
  const getLocName = (id: string) => {
    const loc = locations?.find((l: any) => l.id === id);
    return loc ? loc.name : 'Vaikuntam Complex';
  };

  // Recommend available staff based on proximity or status
  const availableStaff = staff?.filter((s: any) => s.status === 'AVAILABLE');

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex justify-between items-center bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-100 tracking-tight">Active Alerts & Warnings</h2>
            <p className="text-xs text-slate-400 mt-1">Real-time crowd surges and safety incident management logs</p>
          </div>
        </div>

        <button 
          onClick={() => setShowAddModal(true)}
          className="py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all"
        >
          <Plus className="w-4 h-4" />
          Trigger Alert
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Side: Active Alerts List */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-slate-950 border border-slate-800 p-5 rounded-2xl shadow-lg">
            <h3 className="font-bold text-sm text-slate-200 mb-4">Live Incident Log</h3>
            
            {isLoading ? (
              <div className="text-center p-12 text-slate-500 text-xs">
                Loading warnings list...
              </div>
            ) : alerts?.length === 0 ? (
              <div className="text-center p-12 text-slate-500 text-xs space-y-2">
                <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto opacity-60" />
                <p>System reports clear. No incidents active.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {alerts?.map((al: any) => (
                  <div 
                    key={al.id} 
                    className={`p-4 rounded-xl border flex flex-col sm:flex-row justify-between gap-4 ${
                      al.resolved 
                        ? 'bg-slate-900 border-slate-850 text-slate-500' 
                        : (al.severity === 'CRITICAL' ? 'bg-rose-950/40 border-rose-500/20 text-rose-300 animate-pulse' : 'bg-amber-950/40 border-amber-500/20 text-amber-300')
                    }`}
                  >
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                          al.severity === 'CRITICAL' ? 'bg-rose-600 text-white' :
                          al.severity === 'HIGH' ? 'bg-orange-600 text-white' :
                          al.severity === 'WARNING' ? 'bg-amber-500 text-slate-950' :
                          'bg-slate-800 text-slate-350'
                        }`}>{al.severity}</span>
                        <span className="text-[10px] font-extrabold uppercase text-slate-400">{al.type}</span>
                        <span className="text-[9px] text-slate-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(al.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                      
                      <p className="text-xs font-medium text-slate-200">{al.message}</p>
                      
                      <div className="flex items-center gap-1 text-[10px] text-slate-400">
                        <MapPin className="w-3.5 h-3.5 text-slate-500" />
                        <span>Location: {getLocName(al.location_id)}</span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col justify-end gap-2 items-end shrink-0">
                      {!al.resolved && (
                        <>
                          <button
                            onClick={() => resolveMutation.mutate(al.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px]"
                          >
                            Mark Clean
                          </button>
                          <button
                            onClick={() => setAssigningAlert(al)}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-350 font-bold text-[10px]"
                          >
                            Dispatch Staff
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Available Staff Proximity */}
        <div className="lg:col-span-1 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg space-y-6 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-200">Incident Dispatch Console</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Quickly dispatch available officers to hotspots</p>
          </div>

          <div className="flex-1 my-6 overflow-y-auto max-h-60 space-y-3">
            {availableStaff?.length === 0 ? (
              <div className="text-center p-6 text-slate-550 text-xs">
                No available shift officers. All staff busy.
              </div>
            ) : (
              availableStaff?.map((s: any) => (
                <div key={s.id} className="p-3 rounded-xl bg-slate-900 border border-slate-850 flex justify-between items-center">
                  <div>
                    <h4 className="text-xs font-bold text-slate-200">{s.name}</h4>
                    <span className="text-[9px] text-slate-500 mt-0.5 block">{s.department} · {getLocName(s.location_id)}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-500/20 text-emerald-400 text-[9px] font-bold">
                    AVAILABLE
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="text-[10px] text-slate-600 text-center border-t border-slate-900 pt-4">
            Alert engine automatically evaluates queue levels.
          </div>

        </div>

      </div>

      {/* Manual Trigger Alert Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form onSubmit={handleAddSubmit} className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-sm w-full space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-850 pb-3">
              <h3 className="font-extrabold text-sm text-slate-200">Trigger Safety Incident</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-slate-500 hover:text-slate-300">
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Alert Classification</label>
              <select 
                value={alertType} 
                onChange={(e) => setAlertType(e.target.value)}
                className="w-full bg-slate-950 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-300"
              >
                <option value="CROWD_SURGE">Crowd Surge Overflow</option>
                <option value="QUEUE_OVERFLOW">compartment Overflow</option>
                <option value="MEDICAL_EMERGENCY">Medical Emergency Event</option>
                <option value="GATE_CONGESTION">Gate Congestion Delay</option>
                <option value="SECURITY_ALERT">General Security Alert</option>
                <option value="INFRASTRUCTURE_ISSUE">Infrastructure Failure</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Severity Priority</label>
              <select 
                value={alertSeverity} 
                onChange={(e) => setAlertSeverity(e.target.value)}
                className="w-full bg-slate-950 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-300"
              >
                <option value="INFO">Information Log (INFO)</option>
                <option value="WARNING">Moderate Warning (WARNING)</option>
                <option value="HIGH">High Severity Incident (HIGH)</option>
                <option value="CRITICAL">Critical Emergency (CRITICAL)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Location Sector Hub</label>
              <select 
                value={alertLocId} 
                onChange={(e) => setAlertLocId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-350"
              >
                <option value="">Choose Sector Location</option>
                {locations?.map((l: any) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Incident Details (Message)</label>
              <textarea 
                required
                value={alertMessage} 
                onChange={(e) => setAlertMessage(e.target.value)}
                rows={3}
                placeholder="Describe the congestion or medical incident details..."
                className="w-full bg-slate-950 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-200 text-left"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button 
                type="button" 
                onClick={() => setShowAddModal(false)}
                className="flex-1 py-2 bg-slate-950 border border-slate-850 hover:bg-slate-900 text-xs font-bold rounded-lg text-slate-450"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-lg shadow-lg flex items-center justify-center gap-1.5"
              >
                Trigger Dispatch
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dispatch Staff Modal */}
      {assigningAlert && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <form onSubmit={handleAssignSubmit} className="bg-slate-900 border border-slate-800 p-6 rounded-2xl max-w-sm w-full space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-850 pb-3">
              <h3 className="font-extrabold text-sm text-slate-200">Dispatch Response Officer</h3>
              <button type="button" onClick={() => setAssigningAlert(null)} className="text-slate-500 hover:text-slate-300">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-slate-950 rounded-xl border border-slate-850">
              <span className="text-[9px] text-slate-500 font-bold uppercase">Active Incident</span>
              <p className="text-xs font-medium text-slate-350 mt-1">{assigningAlert.message}</p>
            </div>
            
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Select Available Officer</label>
              <select 
                value={selectedStaffId} 
                onChange={(e) => setSelectedStaffId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-850 rounded-lg p-2.5 text-xs focus:border-amber-500 focus:outline-none text-slate-300"
              >
                <option value="">-- Choose officer --</option>
                {availableStaff?.map((s: any) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.department})</option>
                ))}
              </select>
            </div>

            <div className="flex gap-2 pt-2">
              <button 
                type="button" 
                onClick={() => setAssigningAlert(null)}
                className="flex-1 py-2 bg-slate-950 border border-slate-850 hover:bg-slate-900 text-xs font-bold rounded-lg text-slate-450"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                disabled={!selectedStaffId}
                className="flex-1 py-2 bg-amber-500 hover:bg-amber-600 disabled:bg-slate-800 disabled:text-slate-600 text-slate-950 font-bold text-xs rounded-lg shadow-lg flex items-center justify-center gap-1.5"
              >
                Dispatch Officer
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
};
export default Alerts;
