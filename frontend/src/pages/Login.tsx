import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Bell, Gopuram, Hills, Namam } from '../components/Art';
import { GoogleButton } from '../components/GoogleButton';
import { LangSelect, Segmented, ThemeButton } from '../components/ui';
import { demoSignIn, googleSignIn, prepare, requestOtp, staffSignIn, verifyOtp, type Auth } from '../lib/actions';
import { chime, ringBell } from '../lib/audio';
import { errorText, useT } from '../lib/i18n';
import { useInstall } from '../lib/offline';
import { waitNow } from '../lib/sim';
import { useDB, useMeta, useNow, useSession } from '../lib/store';
import type { Role } from '../lib/types';

const HOME: Record<Role, string> = { pilgrim: '/pilgrim', staff: '/staff', admin: '/admin' };

export function Login() {
  const { t, lang, duration } = useT();
  const { demoMode, demoStaff, demoAdmin, googleClientId, ready } = useMeta();
  const navigate = useNavigate();
  const session = useSession();
  const settings = useDB((d) => d.settings);
  const now = useNow(5000);
  const install = useInstall();

  const [role, setRole] = useState<Role>('pilgrim');
  const [mobile, setMobile] = useState('');
  const [sent, setSent] = useState<{ demoCode?: string } | null>(null);
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [needsName, setNeedsName] = useState(false);
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  // a refusal from Google is said by its button, not under the mobile number
  const [viaGoogle, setViaGoogle] = useState(false);
  const [justTexted, setJustTexted] = useState(false);

  if (session && !opening) return <Navigate to={HOME[session.role]} replace />;
  const waiting = busy || opening;
  const who = role === 'staff' ? demoStaff : demoAdmin;

  /** Ring, open the doors, then step through. */
  const enter = async (auth: Auth) => {
    const stepIn = await prepare(auth);
    setOpening(true);
    ringBell();
    window.setTimeout(() => chime(true), 600);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(
      () => {
        stepIn();
        navigate(HOME[auth.user.role], { replace: true });
      },
      calm ? 200 : 2100,
    );
  };

  /** One request at a time, with its refusal shown under the form. */
  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await job();
    } catch (e) {
      setError(errorText(lang, e));
    } finally {
      setBusy(false);
    }
  };

  /** Ask for a code. A texted one can be asked for again after half a minute. */
  const askForCode = async () => {
    setViaGoogle(false);
    const reply = await requestOtp(mobile);
    setSent(reply);
    setOtp('');
    if (reply.demoCode) return;
    setJustTexted(true);
    window.setTimeout(() => setJustTexted(false), 30_000);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (waiting) return;
    setViaGoogle(false);
    setError('');
    if (!/^\d{10}$/.test(mobile)) return setError(t('badMobile'));
    if (!sent) return void run(askForCode);
    if (!/^\d{6}$/.test(otp)) return setError(t('wrongOtp'));
    if (needsName && !name.trim()) return setError(t('needName'));
    void run(async () => {
      const reply = await verifyOtp(mobile, otp, name.trim());
      if ('needsName' in reply) setNeedsName(true);
      else await enter(reply);
    });
  };

  const continueWithGoogle = (credential: string) => {
    if (waiting) return;
    setViaGoogle(true);
    void run(async () => enter(await googleSignIn(credential)));
  };

  const signInWithPassword = (e: FormEvent) => {
    e.preventDefault();
    if (waiting || !loginId.trim() || !password) return;
    void run(async () => enter(await staffSignIn(loginId.trim(), password)));
  };

  const problem = error && (
    <p role="alert" className="text-sm font-semibold text-kumkum">
      {error}
    </p>
  );

  return (
    <main className="relative min-h-screen overflow-hidden">
      <Hills />
      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-3 sm:px-8 sm:py-4">
        <header className="flex items-center justify-between gap-3">
          <Link to="/" className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Namam />
            <span className="min-w-0 font-display text-base leading-tight sm:text-xl">{t('appName')}</span>
          </Link>
          <div className="flex gap-2">
            {install && (
              <button type="button" className="btn-quiet !hidden !min-h-[2.5rem] !px-3 sm:!inline-flex" onClick={install} title={t('install')} aria-label={t('install')}>
                <Download className="h-4 w-4" />
              </button>
            )}
            <LangSelect />
            <ThemeButton />
          </div>
        </header>

        <div className="grid flex-1 items-center gap-3 py-2 sm:gap-5 sm:py-4 lg:grid-cols-[1.15fr_1fr] lg:gap-12">
          <section className="text-center">
            <h1 className="font-display text-[clamp(1.9rem,3.6vw,3.1rem)] leading-[1.12] drop-shadow-[0_4px_18px_rgb(0_0_0/0.45)]">{t('tagline')}</h1>
            <Doorway open={opening} />
          </section>

          <section className="arch mx-auto w-full max-w-md border border-gold/40 bg-surface/90 px-5 pb-5 pt-6 shadow-2xl backdrop-blur-md sm:px-8 sm:pb-6 sm:pt-12">
            <h2 className="mx-auto max-w-[17rem] text-center font-display text-xl leading-snug sm:text-2xl">{t('loginTitle')}</h2>
            <p className="mx-auto mt-2 max-w-sm text-center text-sm text-muted">{t('loginSub')}</p>

            <Segmented<Role>
              className="mt-4 sm:mt-5"
              label="Who is signing in"
              value={role}
              onChange={(r) => {
                setRole(r);
                setError('');
                setPassword('');
              }}
              options={[
                { value: 'pilgrim', label: t('pilgrim') },
                { value: 'staff', label: t('staff') },
                { value: 'admin', label: t('control') },
              ]}
            />

            {role === 'pilgrim' ? (
              <>
              <div className="mt-4 sm:mt-5">
                {ready ? <GoogleButton clientId={googleClientId} onCredential={continueWithGoogle} /> : <div className="min-h-[2.75rem]" />}
                {viaGoogle && problem}
                <p className="mt-2 text-center text-xs text-muted">
                  {t('googlePrivacy')}
                  {demoMode && ` ${t('demoTwoDays')}`}{' '}
                  <Link to="/privacy" className="underline underline-offset-4">
                    {t('privacy')}
                  </Link>
                </p>
                <p className="mt-3 flex items-center gap-3 text-sm text-muted">
                  <span className="h-px flex-1 bg-line" />
                  {t('googleOr')}
                  <span className="h-px flex-1 bg-line" />
                </p>
              </div>
              <form onSubmit={submit} className="mt-3 space-y-3 sm:space-y-4" noValidate>
                <div>
                  <label htmlFor="mobile" className="label">
                    {t('mobile')}
                  </label>
                  <div className="flex gap-2">
                    <span className="field !w-auto inline-flex items-center text-muted">+91</span>
                    <input
                      id="mobile"
                      className="field tracking-wider"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={10}
                      placeholder="9000000001"
                      value={mobile}
                      onChange={(e) => {
                        setMobile(e.target.value.replace(/\D/g, ''));
                        setSent(null);
                        setNeedsName(false);
                        setOtp('');
                        setError('');
                      }}
                    />
                  </div>
                </div>

                {sent && (
                  <div className="rise space-y-4">
                    {sent.demoCode ? (
                      <p className="rounded-xl border border-dashed border-gold/70 px-3 py-2 text-sm text-gold">{t('demoOtp', { otp: sent.demoCode })}</p>
                    ) : (
                      <p role="status" className="text-sm text-muted">
                        {t('codeTexted', { mobile })}
                      </p>
                    )}
                    <div>
                      <label htmlFor="otp" className="label">
                        {t('enterOtp')}
                      </label>
                      <input
                        id="otp"
                        className="field text-center text-2xl font-bold tracking-[0.55em]"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => {
                          setOtp(e.target.value.replace(/\D/g, ''));
                          setError('');
                        }}
                        autoFocus
                      />
                      {!sent.demoCode && !needsName && (
                        <button
                          type="button"
                          className="mt-1 min-h-[2.75rem] text-sm font-semibold underline underline-offset-4 disabled:opacity-50"
                          disabled={waiting || justTexted}
                          onClick={() => void run(askForCode)}
                        >
                          {t('sendAgain')}
                        </button>
                      )}
                    </div>
                    {needsName && (
                      <div>
                        <label htmlFor="name" className="label">
                          {t('yourName')}
                        </label>
                        <input id="name" className="field" autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                      </div>
                    )}
                  </div>
                )}

                {!viaGoogle && problem}
                <button type="submit" className="btn-gold w-full text-base" disabled={waiting}>
                  {sent ? t('openDoors') : t('sendOtp')}
                </button>
                {demoMode && (
                  <button type="button" className="btn-line w-full" disabled={waiting} onClick={() => run(async () => enter(await demoSignIn('pilgrim')))}>
                    {t('tryDemo')}
                  </button>
                )}
              </form>
              </>
            ) : !ready ? (
              <p className="mt-5 text-center text-muted">{t('opening')}</p>
            ) : demoMode ? (
              <div className="mt-5 space-y-4">
                <dl className="rounded-xl border border-line px-4 py-3 text-sm">
                  <div className="flex justify-between gap-3 py-1">
                    <dt className="text-muted">{t('staffId')}</dt>
                    <dd className="font-bold tracking-wide">{who?.id}</dd>
                  </div>
                  <div className="flex justify-between gap-3 py-1">
                    <dt className="text-muted">{t('name')}</dt>
                    <dd className="font-semibold">{who?.name}</dd>
                  </div>
                </dl>
                {problem}
                <button type="button" className="btn-gold w-full text-base" disabled={waiting} onClick={() => run(async () => enter(await demoSignIn(role)))}>
                  {t('useDemoStaff')}
                </button>
              </div>
            ) : (
              <form onSubmit={signInWithPassword} className="mt-5 space-y-4">
                <label className="block">
                  <span className="label">{t('staffId')}</span>
                  <input className="field uppercase" autoComplete="username" maxLength={32} value={loginId} onChange={(e) => setLoginId(e.target.value)} />
                </label>
                <label className="block">
                  <span className="label">{t('password')}</span>
                  <input type="password" className="field" autoComplete="current-password" maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
                {problem}
                <button type="submit" className="btn-gold w-full text-base" disabled={waiting || !loginId.trim() || !password}>
                  {t('signIn')}
                </button>
              </form>
            )}
          </section>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="flex items-center gap-2 rounded-full bg-bg/70 px-3 py-1.5 backdrop-blur">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inset-0 rounded-full bg-tulasi" style={{ animation: 'ring-out 1.8s infinite' }} />
              <span className="relative h-2.5 w-2.5 rounded-full bg-tulasi" />
            </span>
            {t('waitNow')}: <strong>{ready ? duration(waitNow('ssd', now, settings)) : '…'}</strong>
          </p>
          {install && (
            // the header has no room for this on a phone
            <button type="button" className="btn-quiet !min-h-[2.5rem] sm:!hidden" onClick={install}>
              <Download className="h-4 w-4" />
              {t('install')}
            </button>
          )}
          <p className="rounded-full bg-bg/70 px-3 py-1.5 text-muted backdrop-blur">{t('notOfficial')}</p>
        </footer>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-20 transition-opacity duration-700"
        style={{
          opacity: opening ? 1 : 0,
          transitionDelay: opening ? '1.35s' : '0s',
          background: 'radial-gradient(circle at 35% 55%, #fffbe9 0%, #ffd873 35%, #b5731a 70%, rgb(var(--bg)) 100%)',
        }}
      />
    </main>
  );
}

function Doorway({ open }: { open: boolean }) {
  return (
    <div className="relative mx-auto mt-2 w-full max-w-[clamp(4.5rem,11.5vh,7.5rem)] sm:mt-3 sm:max-w-[11.5rem] lg:max-w-[clamp(11rem,calc((100vh_-_300px)/2),19rem)]">
      <Gopuram className="relative z-10 mx-auto -mb-1 w-[78%]" />
      <div
        className="relative aspect-[4/4.6] w-full overflow-hidden rounded-t-full border-[9px] border-b-[12px] border-[#b07d1f] bg-[#3a2406] shadow-[0_0_70px_-10px_rgb(244_185_66/0.55)]"
        style={{ perspective: '900px' }}
      >
        <div
          className="absolute inset-0 transition-all duration-[1500ms]"
          style={{
            background: 'radial-gradient(circle at 50% 62%, #fffdf2 0%, #ffd873 28%, #c07c17 62%, #3a2406 100%)',
            transform: open ? 'scale(1.5)' : 'scale(0.9)',
          }}
        />
        <Leaf side="left" open={open} />
        <Leaf side="right" open={open} />
        <Bell className="absolute left-1/2 top-0 z-10 h-14 w-9 -translate-x-1/2 sm:h-24 sm:w-14" />
      </div>
      <div className="mx-[-8%] h-3 rounded-sm bg-[#8a5f16]" />
      <div className="mx-[-16%] h-3 rounded-sm bg-[#6b4810]" />
    </div>
  );
}

function Leaf({ side, open }: { side: 'left' | 'right'; open: boolean }) {
  const left = side === 'left';
  return (
    <div
      className={`door-gold absolute inset-y-0 w-1/2 ${left ? 'left-0' : 'right-0'}`}
      style={{
        borderRadius: left ? '100% 0 0 0 / 43.5% 0 0 0' : '0 100% 0 0 / 0 43.5% 0 0',
        transformOrigin: left ? 'left center' : 'right center',
        transform: open ? `rotateY(${left ? 82 : -82}deg)` : 'none',
        transition: 'transform 1.7s cubic-bezier(0.65, 0, 0.25, 1) 0.25s',
        boxShadow: `inset ${left ? '-3px' : '3px'} 0 0 rgb(80 48 4 / 0.65)`,
      }}
    >
      <svg viewBox="0 0 100 230" preserveAspectRatio="none" className="h-full w-full" fill="none" stroke="#6b430a" aria-hidden="true">
        {[0, 1, 2, 3].map((row) => {
          const y = 62 + row * 41;
          return (
            <g key={row}>
              <rect x="17" y={y} width="66" height="34" rx="3" strokeWidth="1.6" />
              <rect x="23" y={y + 5} width="54" height="24" rx="2" strokeWidth="0.8" opacity="0.7" />
              <circle cx="50" cy={y + 17} r="4" strokeWidth="1.4" />
              {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
                <ellipse key={a} cx="50" cy={y + 9} rx="2.4" ry="4.4" strokeWidth="0.9" transform={`rotate(${a} 50 ${y + 17})`} />
              ))}
            </g>
          );
        })}
        {[70, 100, 130, 160, 190, 218].map((y) => (
          <circle key={y} cx={left ? 9 : 91} cy={y} r="2.6" fill="#ffe29a" strokeWidth="0.8" />
        ))}
        <circle cx={left ? 91 : 9} cy="139" r="7" strokeWidth="2.6" stroke="#5a3704" />
        <circle cx={left ? 91 : 9} cy="131" r="3" fill="#5a3704" />
      </svg>
    </div>
  );
}
