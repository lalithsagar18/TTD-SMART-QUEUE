/** Pilgrim records and reports. */
import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Diya } from '../../components/Art';
import { Dialog, PageHead, report, toast } from '../../components/ui';
import { cancelBooking, findBookings } from '../../lib/actions';
import { formatDay, formatHour, formatNumber, tagText, translate, useT, type Key } from '../../lib/i18n';
import { addDays, dateKey, parseKey } from '../../lib/sim';
import { useDB, useMeta } from '../../lib/store';
import type { Booking, BookingStatus } from '../../lib/types';
import { axis, tooltip } from './Forecast';

const STATUS: Record<BookingStatus, { key: Key; style: string }> = {
  booked: { key: 'c_booked', style: 'border-gold text-gold' },
  checkedIn: { key: 'c_checkedIn', style: 'border-peacock text-peacock' },
  completed: { key: 'c_completed', style: 'border-tulasi text-tulasi' },
  cancelled: { key: 'c_cancelled', style: 'border-kumkum text-kumkum' },
  expired: { key: 'c_expired', style: 'border-line text-muted' },
};
const GENDER = { F: 'c_female', M: 'c_male', O: 'c_otherG' } as const;

function download(name: string, rows: (string | number)[][]) {
  // a leading apostrophe stops spreadsheet programs treating typed text as a formula
  const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const url = URL.createObjectURL(new Blob(['﻿' + rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const PAGE = 50; // what one request to the server gives back
const CSV_MOST = 5000;

/** The first `most` bookings that match, fetched a page at a time. */
async function fetchRows(q: string, status: string, most: number) {
  const rows: Booking[] = [];
  let total = 0;
  do {
    const page = await findBookings(q, status, rows.length);
    total = page.total;
    if (!page.bookings.length) break;
    rows.push(...page.bookings);
  } while (rows.length < Math.min(total, most));
  return { total, rows };
}

export function Pilgrims() {
  const { t, lang, day, hour } = useT();
  const all = useDB((d) => d.bookings);
  const { demoMode } = useMeta();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | BookingStatus>('all');
  const [open, setOpen] = useState<Booking | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [found, setFound] = useState<{ total: number; rows: Booking[] } | null>(null);
  const q = query.trim();
  const wanted = status === 'all' ? '' : status;

  // every booking is searched on the server; what the screen already holds only carries the newest
  useEffect(() => setShown(PAGE), [q, wanted]);
  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      fetchRows(q, wanted, shown)
        .then((next) => alive && setFound(next))
        .catch(report);
    }, 250); // not on every letter typed
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [q, wanted, shown, all]);
  const rows = found?.rows ?? [];
  const total = found?.total ?? 0;

  return (
    <div className="space-y-5">
      <PageHead title={t('c_pilgrims')} sub={found ? `${t('c_match', { n: formatNumber(total) })}${demoMode ? ` ${t('c_sample')}` : ''}` : ''}>
        <button
          type="button"
          className="btn-line"
          onClick={() => {
            fetchRows(q, wanted, CSV_MOST)
              .then(({ rows: every }) => {
                download('pilgrims.csv', [['Code', 'Lead pilgrim', 'People', 'Darshan', 'Date', 'Time', 'Status'], ...every.map((b) => [b.code, b.people[0].name, b.people.length, translate('en', b.type), b.date, formatHour('en', b.hour), translate('en', STATUS[b.status].key)])]);
                toast(t('c_downloaded', { n: every.length }));
              })
              .catch(report);
          }}
        >
          <Download className="h-4 w-4" />
          {t('c_csv')}
        </button>
      </PageHead>

      <div className="flex flex-wrap gap-3">
        <input className="field max-w-sm" type="search" placeholder={t('c_search')} aria-label={t('c_search')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="field !w-auto" aria-label={t('c_filterStatus')} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="all">{t('c_everyStatus')}</option>
          {(Object.keys(STATUS) as BookingStatus[]).map((s) => (
            <option key={s} value={s}>
              {t(STATUS[s].key)}
            </option>
          ))}
        </select>
      </div>

      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              {(['c_pass', 'c_lead', 'c_darshan', 'c_when', 'c_status'] as const).map((h) => (
                <th key={h} className="px-4 py-3 font-semibold">
                  {t(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id} className="border-b border-line/50 hover:bg-raised">
                <td className="px-4 py-2.5">
                  <button type="button" className="-my-1 whitespace-nowrap py-1 font-bold text-gold underline-offset-2 hover:underline" onClick={() => setOpen(b)}>
                    {b.code}
                  </button>
                </td>
                <td className="px-4">
                  {b.people[0].name}
                  {b.people.length > 1 && <span className="text-muted"> {t('c_andMore', { n: b.people.length - 1 })}</span>}
                </td>
                <td className="px-4">{t(b.type)}</td>
                <td className="px-4 tabular-nums">
                  {day(parseKey(b.date))}, {hour(b.hour)}
                </td>
                <td className="px-4">
                  <span className={`chip !py-0.5 ${STATUS[b.status].style}`}>{t(STATUS[b.status].key)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {found && !rows.length && <p className="p-5 text-muted">{t('c_noMatch')}</p>}
      </div>
      {rows.length < total && (
        <button type="button" className="btn-line" onClick={() => setShown(rows.length + PAGE)}>
          {t('c_showMore')}
        </button>
      )}

      <Dialog open={!!open} onClose={() => setOpen(null)} title={open?.code ?? ''}>
        {open && (
          <>
            <p className="font-semibold">
              {t(open.type)}, {day(parseKey(open.date))}, {hour(open.hour)}, {t('compartment', { n: open.compartment })}
            </p>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {open.people.map((p, i) => (
                <li key={i} className="flex justify-between py-2">
                  <span>{p.name}</span>
                  <span className="text-muted">
                    {p.age}, {t(GENDER[p.gender])}
                  </span>
                </li>
              ))}
            </ul>
            {open.owner !== 'sample' && open.status === 'booked' && (
              <button
                type="button"
                className="btn-line mt-4 border-kumkum text-kumkum"
                onClick={() => {
                  cancelBooking(open.id)
                    .then(() => toast(t('c_bookingCancelled')))
                    .catch(report);
                  setOpen(null);
                }}
              >
                {t('cancelPass')}
              </button>
            )}
          </>
        )}
      </Dialog>
    </div>
  );
}

export function Reports() {
  const { t, lang } = useT();
  const feedback = useDB((d) => d.feedback);
  const bookings = useDB((d) => d.bookings);
  const { demoMode } = useMeta();
  const days = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const d = addDays(new Date(), i - 14);
        const day = `${d.getDate()}/${d.getMonth() + 1}`;
        if (!demoMode) {
          const admitted = bookings.filter((b) => b.date === dateKey(d) && (b.status === 'completed' || b.status === 'checkedIn'));
          return { day, pilgrims: admitted.reduce((a, b) => a + b.people.length, 0) };
        }
        const weekend = d.getDay() === 0 || d.getDay() === 6;
        return { day, pilgrims: Math.round((62_000 + ((d.getDate() * 977) % 9000) + (weekend ? 14_000 : 0)) / 100) * 100 };
      }),
    [bookings, demoMode],
  );
  const average = feedback.length ? feedback.reduce((a, f) => a + f.rating, 0) / feedback.length : 0;
  const spread = [1, 2, 3, 4, 5].map((n) => ({ rating: `${n}`, count: feedback.filter((f) => f.rating === n).length }));

  return (
    <div className="space-y-6">
      <PageHead title={t('c_reports')} sub={`${t(demoMode ? 'c_reportsDemo' : 'c_reportsLive')} ${t('c_feedbackNote')}`}>
        <button type="button" className="btn-line" onClick={() => download('daily-darshan.csv', [['Day', 'Pilgrims'], ...days.map((d) => [d.day, d.pilgrims])])}>
          <Download className="h-4 w-4" />
          {t('c_csv')}
        </button>
      </PageHead>

      <section className="panel p-5">
        <h2 className="font-display text-2xl">{t('c_perDay')}</h2>
        <div className="mt-3 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={days} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="rgb(var(--line))" strokeOpacity={0.45} vertical={false} />
              <XAxis dataKey="day" {...axis} />
              <YAxis {...axis} axisLine={false} allowDecimals={false} tickFormatter={(v: number) => (v >= 1000 ? `${v / 1000}k` : `${v}`)} />
              <Tooltip {...tooltip} cursor={{ fill: 'rgb(var(--raised))' }} formatter={(v: number) => [formatNumber(v), t('c_pilgrims')]} />
              <Bar dataKey="pilgrims" fill="rgb(var(--gold))" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-display text-2xl">{t('c_ratings')}</h2>
          <p className="mt-1 flex items-center gap-3">
            <Diya className="h-9 w-12" />
            <span className="font-display text-4xl">{average.toFixed(1)}</span>
            <span className="text-muted">{t('c_outOf', { n: feedback.length })}</span>
          </p>
          <div className="mt-3 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={spread} layout="vertical" margin={{ top: 0, right: 16, left: -24, bottom: 0 }}>
                <XAxis type="number" {...axis} axisLine={false} allowDecimals={false} />
                <YAxis type="category" dataKey="rating" {...axis} />
                <Tooltip {...tooltip} cursor={{ fill: 'rgb(var(--raised))' }} formatter={(v: number) => [v, t('c_replies')]} labelFormatter={(l) => t('c_lamps', { n: l })} />
                <Bar dataKey="count" fill="rgb(var(--gold))" radius={[0, 4, 4, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="font-display text-2xl">{t('c_said')}</h2>
          <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto" tabIndex={0} aria-label={t('c_said')}>
            {feedback.map((f) => (
              <li key={f.id} className="py-3">
                <p className="text-sm font-bold text-gold">
                  {t('c_ratingOf', { n: f.rating })}
                  {f.tags.length ? `: ${f.tags.map((tag) => tagText(lang, tag)).join(', ')}` : ''}
                </p>
                <p>{f.comment || t('c_noComment')}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
