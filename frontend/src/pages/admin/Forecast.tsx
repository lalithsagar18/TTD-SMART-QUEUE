import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CrowdCalendar } from '../../components/CrowdCalendar';
import { PageHead, Segmented } from '../../components/ui';
import { useT } from '../../lib/i18n';
import { TYPES, addDays, crowd, crowdBand, dateKey, parseKey, waitMinutes } from '../../lib/sim';
import { useDB } from '../../lib/store';
import type { DarshanType } from '../../lib/types';

const SHORT = { ssd: 'c_shortSsd', special: 'c_shortSpecial', divya: 'c_shortDivya', priority: 'c_shortPriority' } as const;

export const axis = { stroke: 'rgb(var(--line))', tick: { fill: 'rgb(var(--muted))', fontSize: 12 }, tickLine: false } as const;
export const tooltip = {
  contentStyle: { background: 'rgb(var(--raised))', border: '1px solid rgb(var(--line))', borderRadius: 12, color: 'rgb(var(--ink))' },
  labelStyle: { color: 'rgb(var(--muted))' },
  itemStyle: { color: 'rgb(var(--ink))' },
} as const;

export function Forecast() {
  const { t, day, hour, duration } = useT();
  const settings = useDB((d) => d.settings);
  const [date, setDate] = useState(() => dateKey(addDays(new Date(), 1)));
  const [type, setType] = useState<DarshanType>('ssd');
  const [table, setTable] = useState(false);

  const data = Array.from({ length: 21 }, (_, i) => i + 3).map((h) => ({
    hour: hour(h),
    wait: waitMinutes(type, date, h, settings),
    band: crowdBand(crowd(date, h)),
  }));
  const best = data.reduce((a, b) => (b.wait < a.wait ? b : a));
  const worst = data.reduce((a, b) => (b.wait > a.wait ? b : a));

  return (
    <div className="space-y-6">
      <PageHead title={t('c_forecastTitle')} sub={t('c_forecastSub')} />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[26rem_1fr]">
        <section className="panel min-w-0 p-4">
          <CrowdCalendar value={date} onChange={setDate} />
        </section>
        <section className="panel min-w-0 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl">{day(parseKey(date))}</h2>
            <Segmented
              label={t('c_darshanType')}
              value={type}
              onChange={setType}
              options={TYPES.map((x) => ({ value: x, label: t(SHORT[x]) }))}
              className="min-w-0 max-w-full overflow-x-auto"
            />
          </div>
          <p className="mt-2 text-muted">
            {t('c_calmestAt')} <strong className="text-tulasi">{best.hour}</strong> ({duration(best.wait)}). {t('c_longestAt')} <strong className="text-kumkum">{worst.hour}</strong> ({duration(worst.wait)}).
          </p>
          <h3 className="mt-4 text-sm font-semibold text-muted">{t('c_expectedMin')}</h3>
          {table ? (
            <div className="max-h-72 overflow-y-auto" tabIndex={0} role="region" aria-label={t('c_expectedMin')}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="py-1.5 font-semibold">{t('c_hour')}</th>
                    <th className="py-1.5 font-semibold">{t('c_wait')}</th>
                    <th className="py-1.5 font-semibold">{t('c_crowdCol')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((d) => (
                    <tr key={d.hour} className="border-b border-line/50">
                      <td className="py-1">{d.hour}</td>
                      <td className="tabular-nums">{duration(d.wait)}</td>
                      <td>{t(d.band)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-2 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="rgb(var(--line))" strokeOpacity={0.45} vertical={false} />
                  <XAxis dataKey="hour" {...axis} interval={2} />
                  <YAxis {...axis} axisLine={false} />
                  <Tooltip {...tooltip} formatter={(v: number) => [duration(v), t('expectedWait')]} />
                  <Area type="monotone" dataKey="wait" stroke="rgb(var(--gold))" strokeWidth={2} fill="rgb(var(--gold))" fillOpacity={0.18} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
          <button type="button" className="btn-quiet mt-2 !min-h-[2.25rem] text-sm" onClick={() => setTable(!table)}>
            {t(table ? 'c_asChart' : 'c_asTable')}
          </button>
        </section>
      </div>
    </div>
  );
}
