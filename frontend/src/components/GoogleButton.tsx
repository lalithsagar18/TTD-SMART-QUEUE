/**
 * "Continue with Google". Google draws the button itself, inside its own frame, and hands back a signed
 * token that the server checks. Nothing from Google loads until a screen with this button opens.
 */
import { useEffect, useRef, useState } from 'react';
import { useT } from '../lib/i18n';
import { usePrefs } from '../lib/store';

interface GoogleId {
  initialize(config: { client_id: string; callback: (reply: { credential: string }) => void; itp_support?: boolean }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

let loading: Promise<GoogleId> | null = null;

/** Google's script, fetched once and kept. A failure is forgotten, so the next visit tries again. */
function load(lang: string) {
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve(window.google.accounts.id);
    const script = document.createElement('script');
    script.src = `https://accounts.google.com/gsi/client?hl=${lang}`;
    script.async = true;
    const fail = () => {
      script.remove();
      loading = null;
      reject(new Error('Google script did not load'));
    };
    script.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : fail());
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}

// Google is set up once; whichever screen shows the button now receives the token
let receive: (credential: string) => void = () => {};
let startedFor = '';

export function GoogleButton({ clientId, onCredential }: { clientId?: string; onCredential: (credential: string) => void }) {
  const { t } = useT();
  const { lang } = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(onCredential);
  latest.current = onCredential;
  const [failed, setFailed] = useState(false);
  const [told, setTold] = useState(false);

  useEffect(() => {
    if (!clientId) return;
    let alive = true;
    setFailed(false);
    receive = (credential) => latest.current(credential);
    load(lang)
      .then((google) => {
        const parent = box.current;
        if (!alive || !parent) return;
        if (startedFor !== clientId) {
          google.initialize({ client_id: clientId, callback: (reply) => receive(reply.credential), itp_support: true });
          startedFor = clientId;
        }
        parent.replaceChildren();
        const width = Math.round(Math.min(400, Math.max(220, parent.clientWidth || 320)));
        google.renderButton(parent, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', logo_alignment: 'center', width, locale: lang });
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [clientId, lang]);

  if (!clientId) {
    // the site has no Google client ID yet: say so rather than pretend
    return (
      <div>
        <button type="button" className="btn w-full border border-[#747775] bg-white text-[#1f1f1f] hover:bg-[#f2f2f2]" onClick={() => setTold(true)}>
          {t('googleButton')}
        </button>
        {told && (
          <p role="status" className="mt-2 text-sm text-muted">
            {t('googleNotSet')}
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      {/* Google's frame is drawn for a light page; saying so keeps a white box from appearing behind it at night */}
      <div ref={box} className="flex min-h-[2.75rem] justify-center" style={{ colorScheme: 'light' }} />
      {failed && (
        <p role="alert" className="mt-2 text-sm font-semibold text-kumkum">
          {t('googleNoLoad')}
        </p>
      )}
    </div>
  );
}
