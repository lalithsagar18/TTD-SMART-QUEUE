/** Seva Mitra chat and voice commands, plus the emergency dialog. */
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { HeartPulse, Mic, Send, ShieldAlert, UserRoundSearch, X } from 'lucide-react';
import { raiseSOS } from '../lib/actions';
import { askAI } from '../lib/aiHelper';
import { ADMIN_EXAMPLES, EXAMPLES, ask, nextBooking, type Reply } from '../lib/assistant';
import { chime, speak, stopSpeaking } from '../lib/audio';
import { errorText, translate, useT, type Key } from '../lib/i18n';
import { prefs, useSession } from '../lib/store';
import { listen } from '../lib/voice';
import { Conch } from './Art';
import { Dialog, setHelper, setSOS, useUI, type Helper } from './ui';

const ERRORS: Record<string, Key> = {
  unsupported: 'voiceUnsupported',
  'not-allowed': 'micBlocked',
  'service-not-allowed': 'micBlocked',
  'audio-capture': 'micBlocked',
  network: 'voiceNetwork',
  'language-not-supported': 'voiceUnsupported',
  'no-speech': 'noSpeech',
};

interface Message {
  from: 'me' | 'bot';
  text: string;
  reply?: Reply;
  /** a yes or no has been given */
  answered?: boolean;
}

/** Yes or no for a change the helper is about to make. */
function Thinking() {
  const { t } = useT();
  return (
    <p className="flex w-fit items-center gap-1.5 rounded-2xl rounded-bl-sm bg-raised px-3.5 py-3" role="status">
      {[0, 0.15, 0.3].map((delay) => (
        <span key={delay} aria-hidden="true" className="h-2 w-2 animate-bounce rounded-full bg-goldfill" style={{ animationDelay: `${delay}s` }} />
      ))}
      <span className="sr-only">{t('thinking')}</span>
    </p>
  );
}

function Confirm({ onAnswer }: { onAnswer: (yes: boolean) => void }) {
  const { t } = useT();
  return (
    <div className="mt-2 flex gap-2">
      <button type="button" className="btn-gold !min-h-[2.5rem] flex-1 text-sm" onClick={() => onAnswer(true)}>
        {t('yesDo')}
      </button>
      <button type="button" className="btn-line !min-h-[2.5rem] flex-1 text-sm" onClick={() => onAnswer(false)}>
        {t('noThanks')}
      </button>
    </div>
  );
}

/** Opens the helper from a header: by voice, or by typing. */
export function HelperButtons({ voiceClass = '', labelClass = 'hidden xl:inline', className = '' }: { voiceClass?: string; labelClass?: string; className?: string }) {
  const { t } = useT();
  const { helper } = useUI();
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <button type="button" className={`btn-line !min-h-[2.5rem] !w-10 !px-0 ${voiceClass}`} onClick={() => setHelper('voice')} aria-label={t('voiceTitle')} title={t('voiceTitle')}>
        <Mic className="h-4 w-4" />
      </button>
      <button
        type="button"
        className="btn-line !min-h-[2.5rem] min-w-[2.5rem] !border-gold/60 !px-2.5 text-gold"
        aria-expanded={helper === 'chat'}
        onClick={() => setHelper(helper === 'chat' ? 'none' : 'chat')}
        aria-label={t('guide')}
        title={t('guide')}
      >
        <Conch className="h-5 w-5" />
        <span className={labelClass}>{t('guide')}</span>
      </button>
    </div>
  );
}

export function Companion() {
  const panel = useUI().helper;
  const setPanel = (next: Helper) => setHelper(next);
  const [messages, setMessages] = useState<Message[]>([]);
  const [thinking, setThinking] = useState(false);
  const me = useSession();
  const { t, lang } = useT();
  const navigate = useNavigate();
  const admin = me?.role === 'admin';
  const examples = (admin ? ADMIN_EXAMPLES : EXAMPLES)[lang];
  // a panel left open does not come back after signing out
  useEffect(() => () => setHelper('none'), []);

  /** Ask, record the exchange and carry out what needs no confirmation. */
  const run = async (text: string) => {
    const earlier = messages.map((m) => ({ who: m.from, text: m.text }));
    setMessages((m) => [...m, { from: 'me', text }]);
    let reply: Reply = await ask(text).catch((e) => ({ text: errorText(prefs.get().lang, e) }));
    if (reply.open) {
      // the app's own line stays if the AI is off, busy or unreachable
      setThinking(true);
      const answer = await askAI(text, earlier);
      setThinking(false);
      if (answer) reply = { ...reply, text: answer, ai: true };
    }
    setMessages((m) => [...m, { from: 'bot', text: reply.text, reply }]);
    if (reply.sos) setSOS(true);
    else if (reply.go && !reply.button) navigate(reply.go);
    return reply;
  };
  /** Carry out, or drop, a change that was waiting for an answer. */
  const answer = async (reply: Reply, yes: boolean) => {
    setMessages((m) => m.map((x) => (x.reply === reply ? { ...x, answered: true } : x)));
    const lang = prefs.get().lang;
    const text = yes ? await reply.confirm!().catch((e) => errorText(lang, e)) : translate(lang, 'h_nothingChanged');
    setMessages((m) => [...m, { from: 'bot', text }]);
    if (prefs.get().speak) speak(text, lang);
    return text;
  };
  const open = (to: string) => {
    navigate(to);
    setPanel('none');
  };

  return (
    <>
      {panel === 'chat' && (
        <Chat
          messages={messages}
          thinking={thinking}
          examples={examples}
          admin={admin}
          onSend={async (text) => {
            const reply = await run(text);
            if (prefs.get().speak) speak(reply.text, prefs.get().lang);
            // step aside when a screen opens, after a moment to read the reply on wide screens
            if (reply.sos) setPanel('none');
            else if (reply.go && !reply.button) window.setTimeout(() => setPanel('none'), window.innerWidth < 1024 ? 0 : 1400);
          }}
          onOpen={open}
          onAnswer={answer}
          onVoice={() => setPanel('voice')}
          onClose={() => setPanel('none')}
        />
      )}
      {panel === 'voice' && <Voice examples={examples} run={run} answer={answer} onOpen={open} onClose={() => setPanel('none')} admin={admin} />}
    </>
  );
}

function Chat({
  messages,
  thinking,
  examples,
  admin,
  onSend,
  onOpen,
  onAnswer,
  onVoice,
  onClose,
}: {
  messages: Message[];
  thinking: boolean;
  examples: string[];
  admin: boolean;
  onSend: (text: string) => void;
  onOpen: (to: string) => void;
  onAnswer: (reply: Reply, yes: boolean) => void;
  onVoice: () => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const hint = t(admin ? 'h_hint' : 'ask');
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // braces matter: newer browsers return a promise here, which React would treat as a cleanup
    end.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, thinking]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text);
    setText('');
  };

  return (
    <section
      aria-label={t('guide')}
      className="rise fixed inset-x-3 bottom-3 z-50 flex h-[min(76vh,36rem)] flex-col overflow-hidden rounded-t-[5rem] rounded-b-2xl border border-gold/50 bg-surface shadow-2xl sm:left-auto sm:right-4 sm:w-[24rem]"
    >
      <header className="relative bg-raised px-5 pb-3 pt-5 text-center">
        <Conch className="mx-auto h-8 w-8 text-gold" />
        <h2 className="font-display text-xl">{t('guide')}</h2>
        <p className="text-xs text-muted">{t('guideSub')}</p>
        <button type="button" className="btn-quiet absolute left-3 top-3 !min-h-0 !p-2" onClick={onVoice} aria-label={t('voiceTitle')} title={t('voiceTitle')}>
          <Mic className="h-5 w-5" />
        </button>
        <button type="button" className="btn-quiet absolute right-3 top-3 !min-h-0 !p-2" onClick={onClose} aria-label={t('close')}>
          <X className="h-5 w-5" />
        </button>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite" tabIndex={0}>
        {messages.length === 0 && (
          <div>
            <p className="mb-2 text-sm text-muted">{t('trySaying')}</p>
            <div className="flex flex-col items-start gap-2">
              {examples.map((x) => (
                <button key={x} type="button" className="chip hover:border-gold hover:text-gold" onClick={() => onSend(x)}>
                  {x}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.from === 'me' ? 'flex justify-end' : ''}>
            <div className={`max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm ${m.from === 'me' ? 'rounded-br-sm bg-goldfill font-semibold text-ongold' : 'rounded-bl-sm bg-raised'}`}>
              {m.text}
              {m.reply?.ai && <span className="mt-1.5 block text-xs text-muted">{t('aiAnswer')}</span>}
              {m.reply?.confirm && !m.answered && <Confirm onAnswer={(yes) => onAnswer(m.reply!, yes)} />}
              {m.reply?.button && m.reply.go && (
                <button type="button" className="btn-line mt-2 !min-h-[2.25rem] w-full text-sm" onClick={() => onOpen(m.reply!.go!)}>
                  {m.reply.button}
                </button>
              )}
            </div>
          </div>
        ))}
        {thinking && <Thinking />}
        <div ref={end} />
      </div>

      <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
        <input className="field !min-h-[2.75rem] text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder={hint} aria-label={hint} autoFocus />
        <button type="submit" className="btn-gold !px-3.5" aria-label={t('send')}>
          <Send className="h-5 w-5" />
        </button>
      </form>
    </section>
  );
}

function Voice({
  examples,
  run,
  answer,
  onOpen,
  onClose,
  admin,
}: {
  examples: string[];
  run: (text: string) => Promise<Reply>;
  answer: (reply: Reply, yes: boolean) => Promise<string>;
  onOpen: (to: string) => void;
  onClose: () => void;
  admin: boolean;
}) {
  const { t, lang } = useT();
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState<Reply | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [typed, setTyped] = useState('');
  const stop = useRef<() => void>(() => {});
  const timer = useRef<number>();

  useEffect(
    () => () => {
      stop.current();
      stopSpeaking();
      window.clearTimeout(timer.current);
    },
    [],
  );
  // a real modal dialog: the keyboard stays on this screen, and focus goes back where it was afterwards
  const screen = useRef<HTMLDialogElement>(null);
  // (a layout effect, so it is closed while still on the page: that is when focus can be handed back)
  useLayoutEffect(() => {
    const d = screen.current;
    d?.showModal();
    return () => d?.close();
  }, []);

  const handle = async (text: string) => {
    setHeard(text);
    setProblem('');
    setReply(null);
    setBusy(true);
    const r = await run(text);
    setBusy(false);
    setReply(r);
    speak(r.text, prefs.get().lang);
    if (r.sos) onClose();
    else if (r.go && !r.button) timer.current = window.setTimeout(onClose, 1800);
  };

  const start = () => {
    if (listening) {
      stop.current();
      setListening(false);
      return;
    }
    stopSpeaking();
    setProblem('');
    setHeard('');
    setReply(null);
    setListening(true);
    stop.current = listen(lang, {
      text: (value, final) => {
        setHeard(value);
        if (final) handle(value);
      },
      error: (code) => {
        if (code !== 'aborted') setProblem(translate(lang, ERRORS[code] ?? 'voiceUnsupported'));
      },
      end: () => setListening(false),
    });
  };

  return (
    <dialog
      ref={screen}
      aria-label={t('voiceTitle')}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="fixed inset-0 z-50 m-0 flex h-full max-h-none w-full max-w-none flex-col items-center justify-center overflow-y-auto border-0 bg-bg/95 px-4 py-10 text-center text-ink backdrop-blur"
    >
      <button type="button" className="btn-line absolute right-4 top-4 !w-11 !px-0" onClick={onClose} aria-label={t('close')}>
        <X className="h-5 w-5" />
      </button>
      <h2 className="title">{t('voiceTitle')}</h2>

      <div className="relative my-8 flex h-40 w-40 items-center justify-center">
        {listening &&
          [0, 0.5, 1].map((d) => <span key={d} className="absolute inset-6 rounded-full border-2 border-gold" style={{ animation: `ring-out 1.6s ${d}s ease-out infinite` }} />)}
        <button type="button" onClick={start} className="btn-gold !h-28 !w-28 !px-0" aria-label={t('tapSpeak')} aria-pressed={listening}>
          <Mic className="h-12 w-12" />
        </button>
      </div>

      <div className="flex h-10 items-center gap-1" aria-hidden="true">
        {Array.from({ length: 24 }, (_, i) => (
          <span
            key={i}
            className="w-1.5 rounded-full bg-goldfill"
            style={{ height: '2.5rem', transform: 'scaleY(0.12)', animation: listening ? `wave ${0.7 + (i % 5) * 0.12}s ${i * 0.04}s ease-in-out infinite` : 'none' }}
          />
        ))}
      </div>

      <p className="mt-3 font-semibold text-muted">{listening ? t('listening') : t('tapSpeak')}</p>
      <div aria-live="polite" className="mt-3 max-w-xl">
        {heard && <p className="font-display text-2xl">{heard}</p>}
        {busy && (
          <div className="mt-3 flex justify-center">
            <Thinking />
          </div>
        )}
        {reply && (
          <p className="mt-3 whitespace-pre-line rounded-2xl bg-raised px-4 py-3 text-left">
            {reply.text}
            {reply.ai && <span className="mt-1.5 block text-xs text-muted">{t('aiAnswer')}</span>}
          </p>
        )}
        {reply?.confirm && <Confirm onAnswer={async (yes) => setReply({ text: await answer(reply, yes) })} />}
        {reply?.button && reply.go && (
          <button type="button" className="btn-gold mt-3" onClick={() => onOpen(reply.go!)}>
            {reply.button}
          </button>
        )}
        {problem && <p className="mt-3 rounded-xl border border-kumkum px-4 py-3 text-sm">{problem}</p>}
      </div>

      <p className="mt-8 text-sm text-muted">{t('trySaying')}</p>
      <div className="mt-2 flex max-w-2xl flex-wrap justify-center gap-2">
        {examples.map((x) => (
          <button key={x} type="button" className="chip hover:border-gold hover:text-gold" onClick={() => handle(x)}>
            {x}
          </button>
        ))}
      </div>
      <form
        className="mt-5 flex w-full max-w-md gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (typed.trim()) handle(typed);
          setTyped('');
        }}
      >
        <input className="field" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t('typeCommand')} aria-label={t('typeCommand')} />
        <button type="submit" className="btn-line" aria-label={t('send')}>
          <Send className="h-5 w-5" />
        </button>
      </form>
    </dialog>
  );
}

export function SosDialog() {
  const { sos } = useUI();
  const { t, lang } = useT();
  const me = useSession();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  // "sent" is shown only once the server has the alert
  const send = async (kind: 'Medical' | 'Lost person' | 'Safety') => {
    const booking = me && nextBooking(me.id);
    setBusy(true);
    setProblem('');
    try {
      await raiseSOS(kind, booking?.status === 'checkedIn' ? 'complex' : 'gate');
      chime(true);
      setSent(true);
    } catch (e) {
      setProblem(errorText(lang, e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={sos}
      title={t('sos')}
      onClose={() => {
        setSOS(false);
        setSent(false);
        setProblem('');
      }}
    >
      {sent ? (
        <p className="rounded-xl border border-tulasi px-4 py-3 font-semibold">{t('sosSent')}</p>
      ) : (
        <>
          <p className="mb-3 text-muted">{t('sosAsk')}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ['Medical', 'sosMedical', HeartPulse],
                ['Lost person', 'sosLost', UserRoundSearch],
                ['Safety', 'sosSafety', ShieldAlert],
              ] as const
            ).map(([kind, key, Icon]) => (
              <button key={kind} type="button" disabled={busy} onClick={() => send(kind)} className="flex min-h-[6rem] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-kumkum font-bold hover:bg-kumkum/15">
                <Icon className="h-8 w-8 text-kumkum" />
                {t(key)}
              </button>
            ))}
          </div>
          {problem && (
            <p role="alert" className="mt-3 font-semibold text-kumkum">
              {problem}
            </p>
          )}
        </>
      )}
      <p className="mt-4 text-sm text-muted">{t('sosDemo')}</p>
    </Dialog>
  );
}
