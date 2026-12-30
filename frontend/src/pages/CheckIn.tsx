import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Check, LifeBuoy, MapPin } from 'lucide-react';
import { Namam } from '../components/Art';
import { LangSelect } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { errorText, useT, type Key } from '../lib/i18n';
import { ZONES } from '../lib/sim';
import type { ZoneId } from '../lib/types';

interface Seen {
  name: string;
  family: string;
  zone: ZoneId;
  missing: boolean;
  seenAt?: number;
}

/** The page a relative opens from the family's link: no sign-in, two things to do. */
export function CheckIn() {
  const { key = '' } = useParams();
  const { t, lang } = useT();
  const [person, setPerson] = useState<Seen | null>(null);
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const path = `/checkin/${encodeURIComponent(key)}`;

  const say = (error: unknown) => setProblem(error instanceof ApiError && error.status === 404 ? t('ciBad') : errorText(lang, error));

  useEffect(() => {
    api<Seen>('GET', path).then(setPerson).catch(say);
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (body: { zone?: ZoneId; help?: boolean }) => {
    setBusy(true);
    setProblem('');
    try {
      setPerson(await api<Seen>('POST', path, body));
      setSaved(true);
    } catch (error) {
      say(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto min-h-screen max-w-lg px-4 py-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Namam />
          <span className="font-display">{t('appName')}</span>
        </div>
        <LangSelect />
      </header>

      {!person ? (
        <p className="mt-16 text-center text-muted" role="status">
          {problem || t('opening')}
        </p>
      ) : (
        <div className="mt-6 space-y-5">
          <div className="text-center">
            <h1 className="title">{t('ciHello', { name: person.name })}</h1>
            <p className="mt-2 text-muted">{t('ciSub', { family: person.family })}</p>
          </div>

          <div aria-live="polite">
            {person.missing ? (
              <p className="rounded-2xl bg-kumkumfill px-4 py-4 text-center text-lg font-semibold text-white">{t('ciTold')}</p>
            ) : saved ? (
              <p className="flex items-center justify-center gap-2 rounded-2xl border border-tulasi px-4 py-3 text-center font-semibold">
                <Check className="h-5 w-5 shrink-0 text-tulasi" />
                {t('ciSaved', { family: person.family, zone: t(`z_${person.zone}` as Key) })}
              </p>
            ) : null}
            {problem && <p className="mt-2 text-center font-semibold text-kumkum">{problem}</p>}
          </div>

          <ul className="grid grid-cols-2 gap-2">
            {(Object.keys(ZONES) as ZoneId[]).map((zone) => (
              <li key={zone}>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={person.zone === zone}
                  onClick={() => send({ zone })}
                  className={`flex min-h-[3.5rem] w-full items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left text-sm font-semibold ${
                    person.zone === zone ? 'border-gold bg-goldfill text-ongold' : 'border-line bg-surface hover:border-gold'
                  }`}
                >
                  <MapPin className="h-4 w-4 shrink-0" />
                  {t(`z_${zone}` as Key)}
                </button>
              </li>
            ))}
          </ul>

          {!person.missing && (
            <button type="button" disabled={busy} onClick={() => send({ help: true })} className="btn w-full bg-kumkumfill !min-h-[3.75rem] text-lg text-white">
              <LifeBuoy className="h-6 w-6" />
              {t('ciLost')}
            </button>
          )}
          <p className="text-center text-sm text-muted">{t('sosDemo')}</p>
        </div>
      )}
    </main>
  );
}
