import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Diya } from '../../components/Art';
import { PageHead, Segmented, Toggle } from '../../components/ui';
import { useT, type Key } from '../../lib/i18n';
import { SLOT_HOURS, TYPES, addDays, dateKey, waitMinutes } from '../../lib/sim';
import { useDB } from '../../lib/store';
import type { DarshanType } from '../../lib/types';

interface Step {
  key: Key;
  at: Date;
}
interface Plan {
  steps: Step[];
  type: DarshanType;
  date: string;
  hour: number;
}

const plus = (d: Date, min: number) => new Date(d.getTime() + min * 60_000);
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function Planner() {
  const { t, time, day, duration } = useT();
  const settings = useDB((d) => d.settings);
  const [arrive, setArrive] = useState(() => {
    const d = addDays(new Date(), 1);
    d.setHours(6, 0, 0, 0);
    return localInput(d);
  });
  const [route, setRoute] = useState<'road' | 'foot'>('road');
  const [type, setType] = useState<DarshanType>('ssd');
  const [tonsure, setTonsure] = useState(true);
  const [food, setFood] = useState(true);
  const [plan, setPlan] = useState<Plan | null>(null);

  const make = (e: FormEvent) => {
    e.preventDefault();
    const start = new Date(arrive);
    if (Number.isNaN(+start)) return;
    const kind: DarshanType = route === 'foot' && type === 'ssd' ? 'divya' : type;
    const steps: Step[] = [{ key: 'p_arrive', at: start }];
    let clock = plus(start, 30);
    const add = (key: Key, minutes: number) => {
      steps.push({ key, at: clock });
      clock = plus(clock, minutes);
    };
    add(route === 'foot' ? 'p_climb' : 'p_road', route === 'foot' ? 240 : 75);
    if (tonsure) add('p_tonsure', 60);
    add('p_bath', 45);
    if (food) add('p_food', 45);

    // the slot that gets you through darshan soonest, counting the wait in line
    const ready = plus(clock, 30);
    let slot: { at: Date; done: number } | undefined;
    for (let d = 0; d < 2; d++)
      for (const h of SLOT_HOURS) {
        const at = addDays(ready, d);
        at.setHours(h, 0, 0, 0);
        const done = +at + waitMinutes(kind, dateKey(at), h, settings) * 60_000;
        if (at >= ready && (!slot || done < slot.done)) slot = { at, done };
      }
    if (!slot) return;
    const wait = waitMinutes(kind, dateKey(slot.at), slot.at.getHours(), settings);
    steps.push({ key: 'p_gate', at: plus(slot.at, -30) });
    clock = plus(slot.at, wait);
    add('p_darshan', 20);
    add('p_laddu', 40);
    add('p_return', 0);
    setPlan({ steps, type: kind, date: dateKey(slot.at), hour: slot.at.getHours() });
  };

  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[22rem_1fr]">
      <div>
        <PageHead title={t('planTitle')} sub={t('planSub')} />
        <form onSubmit={make} className="panel space-y-4 p-4">
          <label className="block">
            <span className="label">{t('arriveAt')}</span>
            <input type="datetime-local" className="field" value={arrive} min={localInput(new Date())} onChange={(e) => setArrive(e.target.value)} required />
          </label>
          <Segmented
            label={t('planTitle')}
            value={route}
            onChange={setRoute}
            options={[
              { value: 'road', label: t('byRoad') },
              { value: 'foot', label: t('onFoot') },
            ]}
          />
          <label className="block">
            <span className="label">{t('stepType')}</span>
            <select className="field" value={type} onChange={(e) => setType(e.target.value as DarshanType)}>
              {TYPES.map((x) => (
                <option key={x} value={x}>
                  {t(x)}
                </option>
              ))}
            </select>
          </label>
          <div>
            <Toggle on={tonsure} onChange={setTonsure} label={t('wantTonsure')} />
            <Toggle on={food} onChange={setFood} label={t('wantFood')} />
          </div>
          <button type="submit" className="btn-gold w-full">
            {t('makePlan')}
          </button>
        </form>
      </div>

      {plan ? (
        <div className="rise">
          <ol className="relative ml-3 border-l-2 border-dashed border-gold/60">
            {plan.steps.map((s, i) => (
              <li key={s.key} className="rise relative pb-5 pl-8" style={{ animationDelay: `${i * 0.07}s` }}>
                <span className="absolute -left-[1.15rem] top-0">
                  <Diya className="h-7 w-9" lit={s.key === 'p_darshan' || s.key === 'p_gate'} />
                </span>
                <p className="text-sm font-bold text-gold">
                  {day(s.at)}, {time(s.at)}
                </p>
                <p className={s.key === 'p_darshan' ? 'font-display text-2xl' : 'font-semibold'}>{t(s.key)}</p>
                {s.key === 'p_gate' && (
                  <p className="text-sm text-muted">
                    {t(plan.type)}. {t('expectedWait')}: {duration(waitMinutes(plan.type, plan.date, plan.hour, settings))}
                  </p>
                )}
              </li>
            ))}
          </ol>
          <Link to={`/pilgrim/book?type=${plan.type}&date=${plan.date}&hour=${plan.hour}`} className="btn-gold">
            {t('bookThisSlot')}
          </Link>
        </div>
      ) : (
        <div className="hidden self-center text-center lg:block">
          <Diya className="mx-auto h-24 w-32" />
          <p className="mt-4 text-muted">{t('planEmpty')}</p>
        </div>
      )}
    </div>
  );
}
