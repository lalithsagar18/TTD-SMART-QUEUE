import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CrowdCalendar } from '../../components/CrowdCalendar';
import { PageHead, Segmented } from '../../components/ui';
import { formatDay, formatDuration, formatHour, translate } from '../../lib/i18n';
import { TYPES, addDays, crowd, crowdBand, dateKey, parseKey, waitMinutes } from '../../lib/sim';
import { useDB } from '../../lib/store';
import type { DarshanType } from '../../lib/types';

export const axis = { stroke: 'rgb(var(--line))', tick: { fill: 'rgb(var(--muted))', fontSize: 12 }, tickLine: false } as const;
export const tooltip = {
  contentStyle: { background: 'rgb(var(--raised))', border: '1px solid rgb(var(--line))', borderRadius: 12, color: 'rgb(var(--ink))' },
  labelStyle: { color: 'rgb(var(--muted))' },
  itemStyle: { color: 'rgb(var(--ink))' },
} as const;

export function Forecast() {
  const settings = useDB((d) => d.settings);
  const [date, setDate] = useState(() => dateKey(addDays(new Date(), 1)));
  const [type, setType] = useState<DarshanType>('ssd');
  const [table, setTable] = useState(false);

  const data = Array.from({ length: 21 }, (_, i) => i + 3).map((h) => ({
    hour: formatHour('en', h),
    wait: waitMinutes(type, date, h, settings),
    band: crowdBand(crowd(date, h)),
  }));
  const best = data.reduce((a, b) => (b.wait < a.wait ? b : a));
  const worst = data.reduce((a, b) => (b.wait > a.wait ? b : a));

  return (
    <div className="space-y-6">
      <PageHead title="Crowd forecast" sub="Expected waiting time by day and hour. The model is a demo rule set, not trained on TTD records." />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[26rem_1fr]">
        <section className="panel min-w-0 p-4">
          <CrowdCalendar value={date} onChange={setDate} />
        </section>
        <section className="panel min-w-0 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl">{formatDay('en', parseKey(date))}</h2>
            <Segmented
              label="Darshan type"
              value={type}
              onChange={setType}
              options={TYPES.map((x) => ({ value: x, label: translate('en', x).replace(' Darshan', '').replace('Senior and differently abled', 'Priority') }))}
              className="min-w-0 max-w-full overflow-x-auto"
            />
          </div>
          <p className="mt-2 text-muted">
            Calmest at <strong className="text-tulasi">{best.hour}</strong> ({formatDuration('en', best.wait)}). Longest at <strong className="text-kumkum">{worst.hour}</strong> ({formatDuration('en', worst.wait)}).
          </p>
          <h3 className="mt-4 text-sm font-semibold text-muted">Expected wait in minutes</h3>
          {table ? (
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="py-1.5 font-semibold">Hour</th>
                    <th className="py-1.5 font-semibold">Wait</th>
                    <th className="py-1.5 font-semibold">Crowd</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((d) => (
                    <tr key={d.hour} className="border-b border-line/50">
                      <td className="py-1">{d.hour}</td>
                      <td className="tabular-nums">{formatDuration('en', d.wait)}</td>
                      <td>{translate('en', d.band)}</td>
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
                  <Tooltip {...tooltip} formatter={(v: number) => [formatDuration('en', v), 'Expected wait']} />
                  <Area type="monotone" dataKey="wait" stroke="rgb(var(--gold))" strokeWidth={2} fill="rgb(var(--gold))" fillOpacity={0.18} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
          <button type="button" className="btn-quiet mt-2 !min-h-[2.25rem] text-sm" onClick={() => setTable(!table)}>
            {table ? 'Show as chart' : 'Show as table'}
          </button>
        </section>
      </div>
    </div>
  );
}
