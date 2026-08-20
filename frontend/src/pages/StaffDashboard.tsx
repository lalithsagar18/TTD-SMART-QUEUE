import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { 
  Smartphone, Scan, FileText, CheckCircle2, AlertTriangle, 
  XCircle, Send, QrCode, Search, RefreshCw, HelpCircle, Thermometer, Loader2
} from 'lucide-react';

interface ScanLog {
  id: number;
  token_number: string;
  staff_name: string;
  scan_location: string;
  scan_result: string;
  scan_message: string;
  scanned_at: string;
}

export const StaffDashboard: React.FC = () => {
  const [tokenInput, setTokenInput] = useState('');
  const [scanResult, setScanResult] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  
  // Stats
  const [totalScans, setTotalScans] = useState(0);
  const [successScans, setSuccessScans] = useState(0);
  const [rejectScans, setRejectScans] = useState(0);
  
  const [scanHistory, setScanHistory] = useState<ScanLog[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  // Simulated Camera QR scanner
  const [cameraActive, setCameraActive] = useState(false);
  const [simulatedQRIndex, setSimulatedQRIndex] = useState(0);

  const fetchScanStatsAndHistory = async () => {
    try {
      const res = await api.get('/tokens/scan-logs');
      setScanHistory(res.data);
      
      const success = res.data.filter((l: any) => l.scan_result === 'VALID').length;
      setTotalScans(res.data.length);
      setSuccessScans(success);
      setRejectScans(res.data.length - success);
    } catch (e) {
      console.error("Error loading scan logs:", e);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    fetchScanStatsAndHistory();
  }, []);

  const handleVerify = async (val: string, method: string) => {
    setLoading(true);
    setScanResult(null);
    try {
      const res = await api.post(`/tokens/verify/qr?qr_code_value=${val}&scan_location=Gate 1 ${method}`);
      setScanResult(res.data);
      fetchScanStatsAndHistory();
      setTokenInput('');
    } catch (err: any) {
      setScanResult({
        result: 'INVALID_TOKEN',
        message: err.response?.data?.detail || "Scan request failed."
      });
    } finally {
      setLoading(false);
      setCameraActive(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    
    // Check if user entered token number instead of QR hash.
    // In our manual route, we handle search by token number, so let's call that
    setLoading(true);
    setScanResult(null);
    api.post(`/tokens/verify/manual?token_number=${tokenInput.trim()}&scan_location=Gate 1 Manual`)
      .then(res => {
        setScanResult(res.data);
        fetchScanStatsAndHistory();
        setTokenInput('');
      })
      .catch(err => {
        setScanResult({
          result: 'INVALID_TOKEN',
          message: err.response?.data?.detail || "Manual token verification failed."
        });
      })
      .finally(() => setLoading(false));
  };

  const handleCompleteExit = async (tokenId: number) => {
    if (!window.confirm("Mark this devotee as exited? This will complete their queue transaction.")) return;
    try {
      await api.post(`/tokens/${tokenId}/complete`);
      alert("Devotee marked as completed.");
      setScanResult(null);
      fetchScanStatsAndHistory();
    } catch (e: any) {
      alert(e.response?.data?.detail || "Failed to complete token.");
    }
  };

  // Mock a scan for presentation
  const triggerMockScan = (qrVal: string) => {
    handleVerify(qrVal, "Camera QR");
  };

  const getResultCardStyle = (res: string) => {
    switch (res) {
      case 'VALID':
        return {
          bg: 'bg-green-50 border-green-200 text-green-800',
          icon: <CheckCircle2 className="w-12 h-12 text-green-600" />,
          title: 'ACCESS GRANTED'
        };
      case 'TOO_EARLY':
      case 'LATE':
      case 'WRONG_GATE':
      case 'QUEUE_PAUSED':
        return {
          bg: 'bg-amber-50 border-amber-200 text-amber-800',
          icon: <AlertTriangle className="w-12 h-12 text-amber-500" />,
          title: 'WARNING / CHECK WINDOW'
        };
      default:
        return {
          bg: 'bg-red-50 border-red-200 text-red-800',
          icon: <XCircle className="w-12 h-12 text-red-600" />,
          title: 'ACCESS DENIED'
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Top statistics */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 text-center">
          <span className="text-[10px] text-gray-400 font-bold block mb-1">SCANS TODAY</span>
          <span className="font-extrabold text-lg text-gray-900">{totalScans}</span>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 text-center">
          <span className="text-[10px] text-green-600 font-bold block mb-1">ACCEPTED</span>
          <span className="font-extrabold text-lg text-green-600">{successScans}</span>
        </div>
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 text-center">
          <span className="text-[10px] text-red-600 font-bold block mb-1">REJECTED</span>
          <span className="font-extrabold text-lg text-red-600">{rejectScans}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Verification Controls */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
            <h3 className="font-bold text-gray-900 text-sm flex items-center gap-2">
              <Scan className="w-5 h-5 text-emerald-700" />
              Devotee QR Scanner & Input
            </h3>

            {/* Camera View mock */}
            {cameraActive ? (
              <div className="bg-gray-950 rounded-2xl p-6 text-center text-white flex flex-col items-center justify-center space-y-4 aspect-video relative border-2 border-emerald-500">
                <div className="absolute top-2 left-2 flex items-center gap-1.5 text-[9px] text-emerald-400 font-bold bg-black/40 px-2 py-0.5 rounded">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block animate-ping"></span>
                  CAMERA SCANNING ACTIVE
                </div>

                <QrCode className="w-20 h-20 text-emerald-400 animate-pulse" />
                <p className="text-[10px] text-gray-400">Aim target QR inside the screen guidelines.</p>

                {/* Preset Scan Triggers to ease demo verification */}
                <div className="flex gap-2 w-full max-w-xs justify-center flex-wrap pt-2">
                  <button
                    onClick={() => triggerMockScan("VALID_MOCK_QR")} // we will handle fallback or mock codes in backend
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 px-3 rounded text-[10px]"
                  >
                    Simulate Valid Scan
                  </button>
                  <button
                    onClick={() => triggerMockScan("EXPIRED_QR")}
                    className="bg-red-700 hover:bg-red-800 text-white font-bold py-1.5 px-3 rounded text-[10px]"
                  >
                    Simulate Expired
                  </button>
                  <button
                    onClick={() => setCameraActive(false)}
                    className="bg-white/10 hover:bg-white/20 text-white py-1.5 px-3 rounded text-[10px]"
                  >
                    Close Camera
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setCameraActive(true)}
                className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-4 rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
              >
                <Scan className="w-5 h-5" />
                Launch Camera QR Scanner
              </button>
            )}

            {/* Manual entry form */}
            <div className="border-t border-gray-100 pt-4">
              <span className="text-[10px] text-gray-400 font-bold block mb-2">OR MANUAL TOKEN VERIFICATION</span>
              <form onSubmit={handleManualSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-3 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="e.g. TTD-20260807-ABCXYZ"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl py-2 pl-9 pr-4 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-4 rounded-xl text-xs"
                >
                  Verify
                </button>
              </form>
            </div>
          </div>

          {/* Result Card display */}
          {scanResult && (
            <div className={`rounded-2xl border p-6 shadow-sm flex flex-col items-center text-center space-y-4 transition-all duration-200 ${
              getResultCardStyle(scanResult.result).bg
            }`}>
              {getResultCardStyle(scanResult.result).icon}
              <div>
                <h4 className="font-extrabold text-sm tracking-wider uppercase">
                  {getResultCardStyle(scanResult.result).title}
                </h4>
                <span className="bg-white/40 border border-white/60 text-[9px] font-bold px-2 py-0.5 rounded-full mt-1.5 inline-block">
                  RESULT STATE: {scanResult.result}
                </span>
                <p className="text-xs mt-3 leading-relaxed font-semibold">
                  {scanResult.message}
                </p>
              </div>

              {/* If result is valid and devotee is entered, display Mark Complete button */}
              {scanResult.token_details && (
                <div className="w-full border-t border-gray-200/40 pt-4 mt-2 flex flex-col gap-2">
                  <div className="text-left text-[10px] space-y-1 font-semibold text-gray-700">
                    <div>Token: <strong>{scanResult.token_details.token_number}</strong></div>
                    <div>Pilgrims: <strong>{scanResult.token_details.booking?.number_of_people || 1} Devotees</strong></div>
                    <div>Assigned Gate: <strong>Gate {scanResult.token_details.queue?.gate_number || 1}</strong></div>
                    <div>Status: <strong>{scanResult.token_details.token_status}</strong></div>
                  </div>

                  {scanResult.token_details.token_status === 'ENTERED' && (
                    <button
                      onClick={() => handleCompleteExit(scanResult.token_details.id)}
                      className="w-full bg-[#111e38] text-white hover:bg-blue-900 font-bold py-2.5 rounded-xl text-xs shadow mt-2"
                    >
                      Devotee Exited Queue Compartment (Mark Complete)
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Scan History list */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col h-[400px]">
          <h3 className="font-bold text-gray-900 text-sm mb-4 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-emerald-700" />
              Scan History (Logs)
            </span>
            <button 
              onClick={fetchScanStatsAndHistory}
              className="text-[10px] text-emerald-700 font-bold flex items-center gap-1 hover:underline"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </h3>

          <div className="overflow-y-auto flex-1 divide-y divide-gray-50 pr-2">
            {historyLoading ? (
              <div className="h-full flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
              </div>
            ) : scanHistory.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-gray-400">
                No tokens scanned today.
              </div>
            ) : (
              scanHistory.map((log) => (
                <div key={log.id} className="py-2.5 flex items-start justify-between gap-4 text-[11px]">
                  <div>
                    <h4 className="font-bold text-gray-900">{log.token_number}</h4>
                    <span className="text-[9px] text-gray-500">Result: <strong>{log.scan_result}</strong> • Location: {log.scan_location}</span>
                    <p className="text-[10px] text-gray-600 mt-1 italic">{log.scan_message}</p>
                  </div>
                  <span className="text-[9px] text-gray-400 font-semibold shrink-0">
                    {new Date(log.scanned_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default StaffDashboard;
