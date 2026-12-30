import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, CameraOff, CheckCircle2, Flashlight, QrCode, UserCheck, WifiOff, XCircle } from 'lucide-react';
import { Toggle, report, toast } from '../../components/ui';
import { verifyPass, type GateReply } from '../../lib/actions';
import { ApiError } from '../../lib/api';
import { chime } from '../../lib/audio';
import { gateText, useT } from '../../lib/i18n';
import { checkOffline, kept, prepareOffline, rememberUsed, reportOffline } from '../../lib/offlineGate';
import { dateKey } from '../../lib/sim';
import { useDB, useMeta } from '../../lib/store';

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

interface Result {
  ok: boolean;
  reason: string;
  note: string;
  params: GateReply['params'];
  code: string;
  people?: string;
  raw: string;
}

/** Reads QR codes from the camera: the browser's own reader where there is one, else a small library. */
async function reader(video: HTMLVideoElement): Promise<() => Promise<string | undefined>> {
  const Native = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  if (Native) {
    const detector = new Native({ formats: ['qr_code'] });
    return async () => (await detector.detect(video).catch(() => []))[0]?.rawValue;
  }
  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas');
  const paint = canvas.getContext('2d', { willReadFrequently: true })!;
  return async () => {
    if (!video.videoWidth) return undefined;
    const scale = Math.min(1, 800 / video.videoWidth);
    canvas.width = video.videoWidth * scale;
    canvas.height = video.videoHeight * scale;
    paint.drawImage(video, 0, 0, canvas.width, canvas.height);
    const frame = paint.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(frame.data, frame.width, frame.height)?.data || undefined;
  };
}

export function Gate() {
  const { t, lang, time } = useT();
  const bookings = useDB((d) => d.bookings);
  const scans = useDB((d) => d.scans);
  const { demoMode, offline } = useMeta();
  const [code, setCode] = useState('');
  const [gate, setGate] = useState('Gate 1');
  const [result, setResult] = useState<Result | null>(null);
  const [camera, setCamera] = useState<'off' | 'on' | 'unavailable'>('off');
  const [pretend, setPretend] = useState(false); // demo: behave as if the network had dropped
  const [held, setHeld] = useState(kept);
  const [online, setOnline] = useState(() => navigator.onLine);
  const video = useRef<HTMLVideoElement>(null);
  const finder = useRef<HTMLDivElement>(null);
  const stopCamera = useRef<() => void>(() => {});
  const noNetwork = pretend || offline || !online;

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // while there is a network: report what was let in without one, and keep the offline lists fresh
  useEffect(() => {
    if (noNetwork) return;
    let alive = true;
    const sync = async () => {
      try {
        const { sent, conflicts } = await reportOffline();
        if (sent) toast(t('gate_sent', { n: sent }), 'info');
        if (conflicts) toast(t('gate_conflicts', { n: conflicts }), 'bad');
        await prepareOffline();
      } catch {
        /* the network is not really there: try again later */
      }
      if (alive) setHeld(kept());
    };
    void sync();
    const timer = window.setInterval(sync, 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [noNetwork, t]);

  const show = (next: Result) => {
    setResult(next);
    finder.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (next.reason !== 'check_id') chime(next.ok);
  };

  const checkHere = async (raw: string) => {
    const r = await checkOffline(raw, gate);
    setHeld(kept());
    show({ ...r, note: '', raw });
  };

  const check = async (raw: string, confirmed = false) => {
    const value = raw.trim();
    if (!value) return;
    try {
      if (noNetwork) return await checkHere(value);
      const r = await verifyPass(value, gate, confirmed);
      if (r.booking && ['admit', 'used', 'completed'].includes(r.reason)) rememberUsed(r.booking.code);
      show({
        ...r,
        code: r.booking?.code ?? value.slice(0, 40),
        people: r.booking?.people.map((p) => p.name).join(', '),
        raw: value,
      });
      setCode('');
      void prepareOffline().catch(() => {});
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) return checkHere(value);
      report(error);
    }
  };
  const checkRef = useRef(check);
  checkRef.current = check;

  useEffect(() => () => stopCamera.current(), []);

  // some phones can light the code up: null when this camera cannot
  const [torch, setTorch] = useState<boolean | null>(null);
  const track = useRef<MediaStreamTrack>();
  const toggleTorch = () => {
    const next = !torch;
    track.current
      ?.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] })
      .then(() => setTorch(next))
      .catch(() => setTorch(null));
  };

  const toggleCamera = useCallback(async () => {
    if (camera === 'on') {
      stopCamera.current();
      setCamera('off');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const el = video.current!;
      el.srcObject = stream;
      await el.play();
      track.current = stream.getVideoTracks()[0];
      setTorch((track.current?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch ? false : null);
      const read = await reader(el);
      let last = '';
      let lastAt = 0;
      let busy = false;
      const timer = window.setInterval(async () => {
        if (busy) return;
        busy = true;
        const value = await read().catch(() => undefined);
        // the same code held in front of the camera counts once
        if (value && (value !== last || Date.now() - lastAt > 6000)) await checkRef.current(value);
        if (value) [last, lastAt] = [value, Date.now()];
        busy = false;
      }, 350);
      stopCamera.current = () => {
        window.clearInterval(timer);
        stream.getTracks().forEach((track) => track.stop());
        el.srcObject = null;
        setTorch(null);
      };
      setCamera('on');
    } catch {
      setCamera('unavailable');
    }
  }, [camera]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void check(code);
  };
  const due = bookings.filter((b) => b.status === 'booked' && b.date === dateKey(new Date()) && b.qr).slice(0, 4);
  const admitted = scans.filter((s) => s.ok).length;
  const asking = result?.reason === 'check_id';

  const tone = !result ? '' : result.ok ? 'bg-tulasifill text-white' : asking ? 'bg-goldfill text-ongold' : 'bg-kumkumfill text-white';

  return (
    <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
      <section className="space-y-4">
        <h1 className="title">{t('gate_title')}</h1>
        {noNetwork && (
          <p className="flex items-center gap-2 rounded-xl border border-gold bg-gold/10 px-3 py-2 text-sm font-semibold" role="status">
            <WifiOff className="h-4 w-4 shrink-0 text-gold" />
            {t('gate_noNetwork')}
          </p>
        )}
        {/* the answer covers the camera, so it is seen without scrolling and can be read at arm's length */}
        <div ref={finder} className="relative min-h-[19rem] scroll-mt-4 overflow-hidden rounded-3xl border-2 border-line bg-[#0b0926] md:min-h-[24rem]">
          <video ref={video} muted playsInline className="absolute inset-0 h-full w-full object-cover" />
          {result ? null : camera === 'on' ? (
            <span className="pointer-events-none absolute inset-[14%] rounded-2xl border-4 border-goldfill" />
          ) : (
            <p className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center text-white/85">
              <QrCode className="h-16 w-16 text-goldfill" />
              {t('gate_point')}
            </p>
          )}
          {!result && torch !== null && (
            <button
              type="button"
              className={`btn absolute right-3 top-3 !min-h-[2.75rem] border-2 ${torch ? 'border-goldfill bg-goldfill text-ongold' : 'border-white/60 bg-black/40 text-white'}`}
              aria-pressed={torch}
              onClick={toggleTorch}
            >
              <Flashlight className="h-4 w-4" />
              {t('gate_light')}
            </button>
          )}
          <div aria-live="assertive">
            {result && (
              <div key={`${result.code}${result.reason}${scans.length}${held.queue.length}`} className={`rise absolute inset-0 flex flex-col items-center justify-center overflow-y-auto p-5 text-center ${tone}`}>
                {result.ok ? <CheckCircle2 className="h-20 w-20 shrink-0" /> : asking ? <UserCheck className="h-16 w-16 shrink-0" /> : <XCircle className="h-20 w-20 shrink-0" />}
                <p className="mt-2 font-display text-4xl leading-tight sm:text-5xl">{t(result.ok ? 'gate_letIn' : asking ? 'gate_askId' : 'gate_refuse')}</p>
                <p className="mt-2 text-lg font-semibold">{gateText(lang, result.reason, result.params, result.note)}</p>
                <p className="mt-2 text-sm opacity-90">
                  {result.code}
                  {result.people ? `: ${result.people}` : ''}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {asking && (
                    <button type="button" className="btn bg-[#120F36] text-white hover:brightness-125" onClick={() => check(result.raw, true)}>
                      {t('gate_idMatches')}
                    </button>
                  )}
                  <button type="button" className="btn border-2 border-current" onClick={() => setResult(null)}>
                    {t(asking ? 'cancel' : 'gate_next')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        <button type="button" className="btn-line w-full" onClick={toggleCamera}>
          {camera === 'on' ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
          {camera === 'on' ? t('gate_stop') : t('gate_start')}
        </button>
        {camera === 'unavailable' && (
          <p className="text-sm text-kumkum" role="alert">
            {t('gate_noCamera')}
          </p>
        )}

        <form onSubmit={submit} className="flex gap-2">
          <input className="field uppercase tracking-wider" placeholder="TTD-7QK4MD" aria-label={t('gate_code')} value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" />
          <button type="submit" className="btn-gold">
            {t('gate_check')}
          </button>
        </form>
        <label className="flex items-center gap-3 text-sm text-muted">
          {t('gate_at')}
          <select className="field !w-auto" value={gate} onChange={(e) => setGate(e.target.value)}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={`Gate ${n}`}>
                {t('gate_n', { n })}
              </option>
            ))}
          </select>
        </label>
        <div className="text-sm text-muted">
          {held.syncedAt > 0 && <p>{t('gate_ready', { t: time(held.syncedAt) })}</p>}
          {held.queue.length > 0 && <p className="font-semibold text-gold">{t('gate_queued', { n: held.queue.length })}</p>}
          {demoMode && <Toggle on={pretend} onChange={setPretend} label={t('gate_tryOffline')} help={t('gate_tryOfflineHelp')} />}
        </div>
      </section>

      <section className="space-y-4">
        {demoMode && due.length > 0 && (
          <div className="panel p-4">
            <h2 className="mb-2 font-semibold">{t('gate_demoList')}</h2>
            <ul className="space-y-2">
              {due.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 text-sm">
                    <strong>{b.code}</strong>
                    <span className="block truncate text-muted">{b.people.map((p) => p.name).join(', ')}</span>
                  </span>
                  <button type="button" className="btn-line shrink-0 text-sm" onClick={() => check(b.qr!)}>
                    {t('gate_scanIt')}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {scans.length > 0 && (
          <div>
            <p className="mb-1 text-sm text-muted">{t('gate_tally', { n: admitted, total: scans.length })}</p>
            <ul className="divide-y divide-line border-y border-line">
              {scans.slice(0, 5).map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-2.5 text-sm">
                  {s.ok ? <CheckCircle2 className="h-5 w-5 shrink-0 text-tulasi" /> : <XCircle className="h-5 w-5 shrink-0 text-kumkum" />}
                  <span className="font-bold">{s.code}</span>
                  <span className="min-w-0 flex-1 truncate text-muted">{gateText(lang, s.reason, s.params, s.note)}</span>
                  <span className="shrink-0 text-muted">{time(s.at)}</span>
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
  const { t, lang, time } = useT();
  const scans = useDB((d) => d.scans);
  return (
    <div>
      <h1 className="title mb-4">{t('gate_history')}</h1>
      {!scans.length ? (
        <p className="text-muted">{t('gate_noScans')}</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {scans.map((s) => (
            <li key={s.id} className="flex items-start gap-3 py-3">
              {s.ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-tulasi" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-kumkum" />}
              <div className="min-w-0 flex-1">
                <p className="font-bold">{s.code}</p>
                <p className="text-sm text-muted">{gateText(lang, s.reason, s.params, s.note)}</p>
              </div>
              <p className="text-right text-sm text-muted">
                {time(s.at)}
                <span className="block">{t('gate_n', { n: s.gate.replace('Gate ', '') })}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
