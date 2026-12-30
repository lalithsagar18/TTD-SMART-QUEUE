import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Plus, Printer, Trash2 } from 'lucide-react';
import { Petals } from '../../components/Art';
import { CrowdCalendar } from '../../components/CrowdCalendar';
import { GoldPass } from '../../components/GoldPass';
import { SunArc, usePlacesLeft } from '../../components/SunArc';
import { PageHead } from '../../components/ui';
import { createBooking } from '../../lib/actions';
import { calmestHour } from '../../lib/assistant';
import { chime, ringBell } from '../../lib/audio';
import { errorText, useT, type Key } from '../../lib/i18n';
import { DARSHAN, SLOT_HOURS, TYPES, addDays, dateKey, parseKey, waitMinutes, waitNow } from '../../lib/sim';
import { db, useDB, useSession } from '../../lib/store';
import type { Booking, DarshanType, Person } from '../../lib/types';

const STEPS: Key[] = ['stepType', 'stepDay', 'stepTime', 'stepWho', 'stepReview'];
/** A person still being typed in: gender stays empty until chosen, so nobody is put down as one by default. */
type Draft = Omit<Person, 'gender'> & { gender: Person['gender'] | '' };
const blank = (): Draft => ({ name: '', age: 0, gender: '' });

/** Who was on this pilgrim's latest pass, so a family types its names and ages only once. */
function lastPeople(owner: string, name: string): Draft[] {
  const [latest] = db.get().bookings.filter((b) => b.owner === owner).sort((a, b) => b.createdAt - a.createdAt);
  return latest ? latest.people.map((p) => ({ ...p })) : [{ ...blank(), name }];
}

export function Book() {
  const me = useSession()!;
  const { t, lang, duration, day, hour } = useT();
  const settings = useDB((d) => d.settings);
  const [params] = useSearchParams();

  const [step, setStep] = useState(0);
  const [type, setType] = useState<DarshanType>('ssd');
  const [date, setDate] = useState(() => dateKey(addDays(new Date(), 1)));
  const [slot, setSlot] = useState<number | null>(null);
  const [people, setPeople] = useState<Draft[]>(() => lastPeople(me.id, me.name));
  const [error, setError] = useState('');
  const [done, setDone] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false);

  // arriving from chat or voice with a choice already made
  useEffect(() => {
    const wantedType = params.get('type') as DarshanType | null;
    const wantedDate = params.get('date');
    setDone(null);
    setSlot(null);
    if (wantedType && TYPES.includes(wantedType)) setType(wantedType);
    const valid = !!wantedDate && /^\d{4}-\d{2}-\d{2}$/.test(wantedDate) && wantedDate >= dateKey(new Date());
    if (valid) setDate(wantedDate!);
    const wantedHour = Number(params.get('hour'));
    const timed = valid && SLOT_HOURS.includes(wantedHour);
    if (timed) setSlot(wantedHour);
    const count = Math.min(6, Math.floor(Number(params.get('count')) || 0));
    if (count > 0) setPeople((now) => Array.from({ length: count }, (_, i) => now[i] ?? blank()));
    setStep(timed ? 3 : valid ? 2 : wantedType ? 1 : 0);
  }, [params]);

  const price = DARSHAN[type].price * people.length;
  const left = usePlacesLeft(date, type);
  // full for this many people
  const full = (h: number) => (left[h] ?? people.length) < people.length;
  const best = calmestHour(date, full);
  // why that hour: its wait, against the busiest hour of the same day
  const suggested = (h: number) => {
    const mine = waitMinutes(type, date, h, settings);
    const most = Math.max(...SLOT_HOURS.map((other) => waitMinutes(type, date, other, settings)));
    return most - mine >= 15 ? t('b_why', { wait: duration(mine), saves: duration(most - mine) }) : t('b_whySame', { wait: duration(mine) });
  };

  const go = (to: number) => {
    setError('');
    setStep(to);
  };
  const goNext = () => {
    if (step === 3 && people.some((p) => !p.name.trim() || p.age < 1 || p.age > 120 || !p.gender)) return setError(t('needNames'));
    if (step === 3 && slot !== null && full(slot)) return setError(t('err_slot_full'));
    go(step + 1);
  };
  const confirm = async () => {
    setError('');
    setBusy(true);
    try {
      // the review step is only reached once every gender is chosen
      const booking = await createBooking({ type, date, hour: slot!, people: people.map((p) => ({ ...p, name: p.name.trim() }) as Person) });
      ringBell();
      window.setTimeout(() => chime(true), 500);
      setDone(booking);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(errorText(lang, e));
    } finally {
      setBusy(false);
    }
  };
  const patch = (i: number, change: Partial<Draft>) => setPeople(people.map((p, k) => (k === i ? { ...p, ...change } : p)));

  if (done) {
    return (
      <div className="mx-auto max-w-md text-center">
        <Petals />
        <h1 className="title mb-5">{t('booked')}</h1>
        <GoldPass booking={done} />
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Link to="/pilgrim" className="btn-gold">
            {t('journeyTitle')}
          </Link>
          <button type="button" className="btn-line" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            {t('print')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHead title={t(STEPS[step])} />

      <ol className="mb-6 flex items-center gap-1.5" aria-label={t('bookingSteps')}>
        {STEPS.map((key, i) => (
          <li key={key} className="flex flex-1 items-center gap-1.5 last:flex-none">
            <button
              type="button"
              disabled={i > step}
              onClick={() => go(i)}
              aria-current={i === step ? 'step' : undefined}
              aria-label={`${i + 1}. ${t(key)}`}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold ${
                i < step ? 'border-transparent bg-goldfill text-ongold' : i === step ? 'border-gold text-gold' : 'border-line text-muted'
              }`}
            >
              {i < step ? <Check className="h-4 w-4" /> : i + 1}
            </button>
            {i < STEPS.length - 1 && <span className={`h-0.5 flex-1 rounded ${i < step ? 'bg-goldfill' : 'bg-line'}`} />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {TYPES.map((x) => (
            <button
              key={x}
              type="button"
              onClick={() => {
                setType(x);
                setStep(1);
              }}
              className={`arch border-2 bg-surface px-5 pb-5 pt-9 text-center transition hover:-translate-y-1 hover:border-gold ${type === x ? 'border-gold' : 'border-line'}`}
            >
              <span className="block font-display text-2xl leading-snug">{t(x)}</span>
              <span className="mt-2 block text-sm text-muted">{t(`${x}Note` as Key)}</span>
              <span className="mt-4 flex items-center justify-between border-t border-line pt-3 text-sm">
                <strong>{DARSHAN[x].price ? `₹${DARSHAN[x].price}` : t('free')}</strong>
                <span className="text-muted">
                  {t('expectedWait')}: <strong className="text-ink">{duration(waitNow(x, Date.now(), settings))}</strong>
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      {step === 1 && (
        <div className="panel p-4 sm:p-6">
          <CrowdCalendar
            value={date}
            onChange={(key) => {
              setDate(key);
              setSlot(null);
              setStep(2);
            }}
          />
        </div>
      )}

      {step === 2 && (
        <div className="panel p-3 sm:p-6">
          <p className="mb-2 text-center font-semibold">{day(parseKey(date))}</p>
          <SunArc date={date} type={type} value={slot} onChange={setSlot} left={left} full={full} />
          {best !== undefined && (
            <div className="mx-auto mt-4 flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-tulasi bg-raised px-4 py-3">
              <p className="min-w-0 flex-1">
                <span className="block text-sm text-muted">{t('b_best')}</span>
                <span className="block font-display text-3xl">{hour(best)}</span>
                <span className="block text-sm">{suggested(best)}</span>
              </p>
              <button type="button" className="btn-gold" aria-pressed={slot === best} onClick={() => setSlot(best)}>
                {t('b_choose', { t: hour(best) })}
              </button>
            </div>
          )}
          {!SLOT_HOURS.some((h) => date !== dateKey(new Date()) || h > new Date().getHours()) && (
            <p className="mt-3 text-center text-kumkum">{t('stepDay')}</p>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          {people.map((p, i) => (
            <fieldset key={i} className="panel grid gap-3 p-4 sm:grid-cols-[1fr_6rem_9rem_auto] sm:items-end">
              <legend className="sr-only">
                {t('pilgrim')} {i + 1}
              </legend>
              <label>
                <span className="label">{t('name')}</span>
                <input className="field" maxLength={60} value={p.name} onChange={(e) => patch(i, { name: e.target.value })} />
              </label>
              <label>
                <span className="label">{t('age')}</span>
                <input className="field" inputMode="numeric" maxLength={3} value={p.age || ''} onChange={(e) => patch(i, { age: Number(e.target.value.replace(/\D/g, '')) })} />
              </label>
              <label>
                <span className="label">{t('gender')}</span>
                <select className="field" value={p.gender} onChange={(e) => patch(i, { gender: e.target.value as Person['gender'] })}>
                  <option value="" disabled>
                    {t('choose')}
                  </option>
                  <option value="F">{t('female')}</option>
                  <option value="M">{t('male')}</option>
                  <option value="O">{t('other')}</option>
                </select>
              </label>
              <button type="button" className="btn-quiet !px-3" disabled={people.length === 1} onClick={() => setPeople(people.filter((_, k) => k !== i))} aria-label={t('remove')}>
                <Trash2 className="h-4 w-4" />
              </button>
            </fieldset>
          ))}
          {people.length < 6 && (
            <button type="button" className="btn-line" onClick={() => setPeople([...people, blank()])}>
              <Plus className="h-4 w-4" />
              {t('addPerson')}
            </button>
          )}
        </div>
      )}

      {step === 4 && slot !== null && (
        <div className="arch mx-auto max-w-md border border-gold/60 bg-surface px-6 pb-6 pt-12 text-center">
          <p className="font-display text-3xl">{t(type)}</p>
          <p className="mt-1 text-lg">
            {day(parseKey(date))}, {hour(slot)}
          </p>
          <ul className="mt-4 divide-y divide-line border-y border-line text-left">
            {people.map((p, i) => (
              <li key={i} className="flex justify-between py-2">
                <span className="font-semibold">{p.name}</span>
                <span className="text-muted">
                  {p.age}, {t(p.gender === 'F' ? 'female' : p.gender === 'M' ? 'male' : 'other')}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex justify-between text-lg">
            <span>{t('total')}</span>
            <strong className="font-display text-2xl">{price ? `₹${price}` : t('free')}</strong>
          </p>
          <button type="button" className="btn-gold mt-4 w-full text-base" onClick={confirm} disabled={busy}>
            {t('confirm')}
          </button>
          <p className="mt-3 text-sm text-muted">{t('noMoney')}</p>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 font-semibold text-kumkum">
          {error}
        </p>
      )}

      <div className="mt-6 flex justify-between gap-3">
        <button type="button" className="btn-quiet" disabled={step === 0} onClick={() => go(step - 1)}>
          <ArrowLeft className="h-4 w-4" />
          {t('back')}
        </button>
        {step < 4 && (
          <button type="button" className="btn-gold" disabled={step === 2 && (slot === null || full(slot))} onClick={goNext}>
            {t('next')}
          </button>
        )}
      </div>
    </div>
  );
}
