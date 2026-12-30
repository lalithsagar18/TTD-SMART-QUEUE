import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Twin3D } from '../../components/Twin3D';
import { PageHead, Toggle, report, toast } from '../../components/ui';
import { updateSettings } from '../../lib/actions';
import { formatNumber, useT } from '../../lib/i18n';
import { TYPES, crowd, dateKey, liveStats, waitNow } from '../../lib/sim';
import { useDB, useNow, usePrefs } from '../../lib/store';
import type { Settings, Tunable, ZoneId } from '../../lib/types';
import { axis, tooltip } from './Forecast';

/** Queue length for the next 12 hours: arrivals in, darshan out, hour by hour. */
function project(start: number, s: Settings, from: Date) {
  let queue = start;
  return Array.from({ length: 13 }, (_, i) => {
    const at = new Date(from.getTime() + i * 3_600_000);
    if (i) {
      const arrive = s.arrivals * (0.5 + crowd(dateKey(at), at.getHours())) * (s.festival ? 1.3 : 1);
      const served = s.throughput * (0.7 + s.gatesOpen * 0.1);
      queue = Math.max(0, queue + arrive - served);
    }
    return Math.round(queue);
  });
}

function Slider({ label, value, min, max, step = 1, unit, onChange }: { label: string; value: number; min: number; max: number; step?: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{label}</span>
        <span className="font-display text-xl tabular-nums">
          {formatNumber(value)}
          <span className="ml-1 font-ui text-sm text-muted">{unit}</span>
        </span>
      </span>
      <input type="range" className="mt-1 h-8 w-full accent-[#f4b942]" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function Twin() {
  const { t, hour, duration } = useT();
  const live = useDB((d) => d.settings);
  const { theme } = usePrefs();
  const now = useNow(10_000);
  // only what has been moved here; everything else follows the live queue
  const [edits, setEdits] = useState<Partial<Tunable>>({});
  const [zone, setZone] = useState<ZoneId>('complex');
  const draft: Settings = { ...live, ...edits };
  const change = (patch: Partial<Tunable>) => setEdits((e) => ({ ...e, ...patch }));
  const whatIfColour = theme === 'night' ? '#C9861A' : '#B26F00';
  const nowColour = theme === 'night' ? '#1E9BB5' : '#0080B0';

  const start = liveStats(now, live).inQueue;
  const from = new Date(now);
  const current = project(start, live, from);
  const whatIf = project(start, draft, from);
  const data = current.map((v, i) => ({ hour: i ? hour((from.getHours() + i) % 24) : t('c_now'), current: v, whatIf: whatIf[i] }));
  const dirty = (Object.keys(edits) as (keyof Tunable)[]).some((key) => JSON.stringify(edits[key]) !== JSON.stringify(live[key]));
  const total = TYPES.reduce((a, type) => a + draft.shares[type], 0);
  // four round steps that clear the highest point of either line
  const peak = Math.max(1, ...current, ...whatIf);
  const rise = [1000, 2000, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 25000, 50000].find((v) => v * 4 >= peak) ?? Math.ceil(peak / 4);

  return (
    <div className="space-y-6">
      <PageHead title={t('c_twin')} sub={t('c_twinSub')} />
      {/* the model first; on a wide screen the sliders sit beside it */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[22rem_1fr]">
        <div className="panel min-w-0 p-3 sm:p-5 xl:col-start-2 xl:row-start-1">
          {/* it follows the sliders, so a change can be seen on the hill before it is made */}
          <Twin3D settings={draft} selected={zone} onPick={setZone} />
        </div>

        <section className="panel min-w-0 space-y-4 p-5 xl:col-start-1 xl:row-span-2 xl:row-start-1">
          <Slider label={t('c_gatesOpen')} value={draft.gatesOpen} min={1} max={6} unit={t('c_gatesUnit')} onChange={(gatesOpen) => change({ gatesOpen })} />
          <Slider label={t('c_capacityShort')} value={draft.throughput} min={2000} max={6000} step={100} unit={t('c_anHour')} onChange={(throughput) => change({ throughput })} />
          <Slider label={t('c_arriving')} value={draft.arrivals} min={1500} max={7000} step={100} unit={t('c_anHour')} onChange={(arrivals) => change({ arrivals })} />
          <Toggle on={draft.festival} onChange={(festival) => change({ festival })} label={t('c_festivalCrowd')} />
          <div className="border-t border-line pt-4">
            <p className="font-semibold">{t('c_share')}</p>
            <p className={`mb-2 text-sm ${total === 100 ? 'text-muted' : 'text-kumkum'}`}>{total === 100 ? t('c_adds100') : t('c_addsNot', { n: total })}</p>
            {TYPES.map((type) => (
              <Slider key={type} label={t(type)} value={draft.shares[type]} min={5} max={70} unit="%" onChange={(v) => change({ shares: { ...draft.shares, [type]: v } })} />
            ))}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-gold flex-1"
              disabled={!dirty || total !== 100}
              onClick={() => {
                updateSettings(edits)
                  .then(() => {
                    setEdits({});
                    toast(t('c_twinApplied'));
                  })
                  .catch(report);
              }}
            >
              {t('c_applyLive')}
            </button>
            <button type="button" className="btn-line" disabled={!dirty} onClick={() => setEdits({})}>
              {t('c_undo')}
            </button>
          </div>
        </section>

        <section className="min-w-0 space-y-6 xl:col-start-2">
          <div className="panel p-5">
            <h2 className="font-display text-2xl">{t('c_next12')}</h2>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              <span className="flex items-center gap-2">
                <span className="h-0.5 w-6" style={{ background: nowColour }} />
                {t('c_current')}
              </span>
              <span className="flex items-center gap-2">
                <span className="w-6 border-t-2 border-dashed" style={{ borderColor: whatIfColour }} />
                {t('c_yourChange')}
              </span>
              {!dirty && <span className="ml-auto text-muted">{t('c_linesMatch')}</span>}
            </div>
            <div className="mt-3 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 6, right: 26, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="rgb(var(--line))" strokeOpacity={0.45} vertical={false} />
                  <XAxis dataKey="hour" {...axis} interval={1} />
                  <YAxis {...axis} axisLine={false} domain={[0, rise * 4]} ticks={[0, 1, 2, 3, 4].map((i) => i * rise)} tickFormatter={(v: number) => `${v / 1000}k`} />
                  <Tooltip {...tooltip} formatter={(v: number, name: string) => [t('c_pilgrimsN', { n: formatNumber(v) }), name]} />
                  <Line type="monotone" name={t('c_current')} dataKey="current" stroke={nowColour} strokeWidth={2} dot={false} activeDot={{ r: 5 }} />
                  <Line type="monotone" name={t('c_yourChange')} dataKey="whatIf" stroke={whatIfColour} strokeWidth={2} strokeDasharray="7 5" dot={false} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="panel overflow-x-auto p-5" tabIndex={0} role="region" aria-label={t('c_waitNow')}>
            <table className="w-full min-w-[24rem]">
              <caption className="mb-2 text-left font-display text-2xl">{t('c_waitNow')}</caption>
              <thead>
                <tr className="border-b border-line text-left text-sm text-muted">
                  <th className="py-2 font-semibold">{t('c_darshan')}</th>
                  <th className="py-2 font-semibold">{t('c_currentCol')}</th>
                  <th className="py-2 font-semibold">{t('c_yourChange')}</th>
                </tr>
              </thead>
              <tbody>
                {TYPES.map((type) => {
                  const a = waitNow(type, now, live);
                  const b = waitNow(type, now, draft);
                  return (
                    <tr key={type} className="border-b border-line/50">
                      <th scope="row" className="py-2 text-left font-semibold">
                        {t(type)}
                      </th>
                      <td className="tabular-nums">{duration(a)}</td>
                      <td className={`font-bold tabular-nums ${b < a ? 'text-tulasi' : b > a ? 'text-kumkum' : ''}`}>
                        {duration(b)}
                        {b !== a && <span className="ml-2 text-sm font-semibold">{t(b < a ? 'c_shorter' : 'c_longer')}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
