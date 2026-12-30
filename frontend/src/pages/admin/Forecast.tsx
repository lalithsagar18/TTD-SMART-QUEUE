import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CrowdCalendar } from '../../components/CrowdCalendar';
import { BAND_STYLE, PageHead, Segmented } from '../../components/ui';
import { formatNumber, useT, type Key } from '../../lib/i18n';
import { ahead, crowdLevel, suggestion } from '../../lib/outlook';
import { TYPES, addDays, crowd, crowdBand, dateKey, parseKey, waitMinutes } from '../../lib/sim';
import { useDB, useNow } from '../../lib/store';
import type { DarshanType } from '../../lib/types';

const SHORT = { ssd: 'c_shortSsd', special: 'c_shortSpecial', divya: 'c_shortDivya', priority: 'c_shortPriority' } as const;

export const axis = { stroke: 'rgb(var(--line))', tick: { fill: 'rgb(var(--muted))', fontSize: 12 }, tickLine: false } as const;
export const tooltip = {
  contentStyle: { background: 'rgb(var(--raised))', border: '1px solid rgb(var(--line))', borderRadius: 12, color: 'rgb(var(--ink))' },
  labelStyle: { color: 'rgb(var(--muted))' },
  itemStyle: { color: 'rgb(var(--ink))' },
} as const;

const HORIZONS: [number, Key][] = [
  [0.5, 'h_in30'],
  [1, 'h_in1'],
  [3, 'h_in3'],
  [6, 'h_in6'],
  [24, 'h_tomorrow'],
];

const WIDE_ONLY: Key[] = ['h_filled', 'h_crowd', 'h_do'];

/** The queue in half an hour, in one, three and six hours and tomorrow, with what to do about each. */
function NextHours() {
  const { t, duration } = useT();
  const settings = useDB((d) => d.settings);
  const now = useNow(10_000);
  const start = ahead(now, 0, settings).inQueue;

  return (
    <section className="panel p-5">
      <h2 className="font-display text-2xl">{t('h_next')}</h2>
      <p className="text-sm text-muted">{t('h_note')}</p>
      <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label={t('h_next')}>
        {/* a phone shows when, how many and how long; the rest of each row is folded into those cells */}
        <table className="w-full text-left sm:min-w-[40rem]">
          <thead>
            <tr className="border-b border-line text-sm text-muted">
              {(['h_when', 'h_queue', 'h_filled', 'c_ssdWait', 'h_crowd', 'h_do'] as Key[]).map((key) => (
                <th key={key} className={`py-2 pr-3 font-semibold ${WIDE_ONLY.includes(key) ? 'hidden sm:table-cell' : ''}`}>
                  {t(key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {HORIZONS.map(([hours, label]) => {
              const next = ahead(now, hours, settings);
              const level = crowdLevel(next.filled);
              const change = next.inQueue - start;
              const tip = level === 'calm' ? null : suggestion(settings, next.at);
              const percent = Math.round(next.filled * 100);
              const todo = tip ? t(tip.key, tip.vars) : t(level === 'calm' ? 'q_steady' : 'h_watch');
              return (
                <tr key={label} className="border-b border-line/50">
                  <th scope="row" className="py-2.5 pr-3 font-semibold">
                    {t(label)}
                    {level !== 'calm' && <span className="mt-1 block text-sm font-normal text-muted sm:hidden">{todo}</span>}
                  </th>
                  <td className="pr-3 tabular-nums">
                    <span className="font-display text-xl">{formatNumber(next.inQueue)}</span>
                    <span className={`block text-sm sm:ml-2 sm:inline ${change > 0 ? 'text-kumkum' : 'text-tulasi'}`}>{`${change < 0 ? '−' : '+'}${formatNumber(Math.abs(change))}`}</span>
                  </td>
                  <td className="hidden pr-3 sm:table-cell">
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-20 overflow-hidden rounded-full bg-raised" aria-hidden="true">
                        <span className={`block h-full rounded-full ${BAND_STYLE[level].dot}`} style={{ width: `${Math.min(100, percent)}%` }} />
                      </span>
                      <span className="text-sm tabular-nums">{percent}%</span>
                    </span>
                  </td>
                  <td className="tabular-nums sm:pr-3">
                    {duration(next.wait)}
                    <span className={`block text-sm font-semibold sm:hidden ${BAND_STYLE[level].text}`}>{t(level)}</span>
                  </td>
                  <td className={`hidden pr-3 font-semibold sm:table-cell ${BAND_STYLE[level].text}`}>{t(level)}</td>
                  <td className="hidden text-sm sm:table-cell">{todo}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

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
      <NextHours />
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
