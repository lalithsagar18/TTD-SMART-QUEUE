import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, CameraOff, CheckCircle2, XCircle } from 'lucide-react';
import { reportEn } from '../../components/ui';
import { verifyPass } from '../../lib/actions';
import { chime } from '../../lib/audio';
import { dateKey } from '../../lib/sim';
import { useDB, useMeta } from '../../lib/store';

type Result = Awaited<ReturnType<typeof verifyPass>>;
interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

export function Gate() {
  const bookings = useDB((d) => d.bookings);
  const { demoMode } = useMeta();
  const scans = useDB((d) => d.scans);
  const [code, setCode] = useState('');
  const [gate, setGate] = useState('Gate 1');
  const [result, setResult] = useState<Result | null>(null);
  const [camera, setCamera] = useState<'off' | 'on' | 'unavailable' | 'nodetect'>('off');
  const video = useRef<HTMLVideoElement>(null);
  const stopCamera = useRef<() => void>(() => {});

  const check = async (raw: string) => {
    try {
      const r = await verifyPass(raw.trim(), gate);
      setResult(r);
      chime(r.ok);
      setCode('');
    } catch (e) {
      reportEn(e);
    }
  };
  const checkRef = useRef(check);
  checkRef.current = check;

  useEffect(() => () => stopCamera.current(), []);

  const toggleCamera = async () => {
    if (camera === 'on' || camera === 'nodetect') {
      stopCamera.current();
      setCamera('off');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const el = video.current!;
      el.srcObject = stream;
      await el.play();
      const Ctor = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
      const detector = Ctor ? new Ctor({ formats: ['qr_code'] }) : null;
      let last = '';
      const timer = window.setInterval(async () => {
        if (!detector) return;
        const found = await detector.detect(el).catch(() => []);
        const value = found[0]?.rawValue;
        if (value && value !== last) {
          last = value;
          checkRef.current(value); // the server checks the signature in the whole QR value
        }
      }, 400);
      stopCamera.current = () => {
        window.clearInterval(timer);
        stream.getTracks().forEach((t) => t.stop());
        el.srcObject = null;
      };
      setCamera(detector ? 'on' : 'nodetect');
    } catch {
      setCamera('unavailable');
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim()) check(code);
  };
  const waiting = bookings.filter((b) => b.status === 'booked' && b.date === dateKey(new Date()));
  const admitted = scans.filter((s) => s.ok).length;
  const live = camera === 'on' || camera === 'nodetect';

  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <section className="space-y-4">
        <h1 className="title">Check a pass</h1>
        <div className="relative aspect-square overflow-hidden rounded-3xl border-2 border-line bg-black/60">
          <video ref={video} muted playsInline className="h-full w-full object-cover" />
          {live && <span className="pointer-events-none absolute inset-[18%] rounded-2xl border-4 border-goldfill" />}
          {!live && <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-white/80">Point the camera at the QR code on the pilgrim's golden pass.</p>}
        </div>
        <button type="button" className="btn-line w-full" onClick={toggleCamera}>
          {live ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
          {live ? 'Stop camera' : 'Start camera'}
        </button>
        {camera === 'unavailable' && <p className="text-sm text-kumkum">The camera could not be opened. Allow camera access, or type the code below.</p>}
        {camera === 'nodetect' && <p className="text-sm text-gold">This browser cannot read QR codes itself. Type the code printed on the pass.</p>}

        <form onSubmit={submit} className="flex gap-2">
          <input className="field uppercase tracking-wider" placeholder="TTD-7QK4MD" aria-label="Pass code" value={code} onChange={(e) => setCode(e.target.value)} />
          <button type="submit" className="btn-gold">
            Check
          </button>
        </form>
        <label className="flex items-center gap-3 text-sm text-muted">
          Checking at
          <select className="field !min-h-[2.5rem] !w-auto" value={gate} onChange={(e) => setGate(e.target.value)}>
            {['Gate 1', 'Gate 2', 'Gate 3', 'Gate 4'].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
      </section>

      <section className="space-y-4">
        <div aria-live="assertive">
          {result ? (
            <div key={result.note + scans.length} className={`rise rounded-3xl border-4 p-6 text-center ${result.ok ? 'border-tulasi bg-tulasi/15' : 'border-kumkum bg-kumkum/15'}`}>
              {result.ok ? <CheckCircle2 className="mx-auto h-20 w-20 text-tulasi" /> : <XCircle className="mx-auto h-20 w-20 text-kumkum" />}
              <p className="mt-3 font-display text-4xl">{result.ok ? 'Let them in' : 'Do not admit'}</p>
              <p className="mt-2 text-lg">{result.note}</p>
              {result.booking && (
                <p className="mt-3 text-sm text-muted">
                  {result.booking.code}: {result.booking.people.map((p) => p.name).join(', ')}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-3xl border-2 border-dashed border-line p-8 text-center text-muted">The result shows here, large enough to read at arm's length.</div>
          )}
        </div>

        {scans.length > 0 && (
          <p className="text-sm text-muted">
            {admitted} of the last {scans.length} checks were admitted.
          </p>
        )}

        {demoMode && waiting.length > 0 && (
          <div className="panel p-4">
            <h2 className="mb-2 font-semibold">Passes due today (demo shortcut)</h2>
            <ul className="space-y-2">
              {waiting.slice(0, 4).map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3">
                  <span className="text-sm">
                    <strong>{b.code}</strong>
                    <span className="block text-muted">{b.people.map((p) => p.name).join(', ')}</span>
                  </span>
                  <button type="button" className="btn-line !min-h-[2.25rem] text-sm" onClick={() => check(b.code)}>
                    Check
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

export function ScanHistory() {
  const scans = useDB((d) => d.scans);
  return (
    <div>
      <h1 className="title mb-4">Scan history</h1>
      {!scans.length ? (
        <p className="text-muted">No passes checked yet. Results appear here as you scan.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {scans.map((s) => (
            <li key={s.id} className="flex items-start gap-3 py-3">
              {s.ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-tulasi" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-kumkum" />}
              <div className="min-w-0 flex-1">
                <p className="font-bold">{s.code}</p>
                <p className="text-sm text-muted">{s.note}</p>
              </div>
              <p className="text-right text-sm text-muted">
                {new Date(s.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                <span className="block">{s.gate}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
