/** Pilgrim records and reports. */
import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Diya } from '../../components/Art';
import { Dialog, PageHead, toast } from '../../components/ui';
import { cancelBooking } from '../../lib/actions';
import { formatDay, formatHour, formatNumber, translate } from '../../lib/i18n';
import { SLOT_HOURS, TYPES, addDays, dateKey, parseKey } from '../../lib/sim';
import { useDB } from '../../lib/store';
import type { Booking, BookingStatus } from '../../lib/types';
import { axis, tooltip } from './Forecast';

const STATUS: Record<BookingStatus, { label: string; style: string }> = {
  booked: { label: 'Booked', style: 'border-gold text-gold' },
  checkedIn: { label: 'In the queue', style: 'border-peacock text-peacock' },
  completed: { label: 'Completed', style: 'border-tulasi text-tulasi' },
  cancelled: { label: 'Cancelled', style: 'border-kumkum text-kumkum' },
};

const NAMES = ['Srinivas', 'Anjali', 'Murali', 'Kavya', 'Narayana', 'Divya', 'Prasad', 'Sravani', 'Gopal', 'Meenakshi', 'Ramesh', 'Swathi', 'Karthik', 'Lalitha', 'Venu', 'Bhavani'];

/** Made-up bookings so the table and search have something to work on. */
function samples(): Booking[] {
  return Array.from({ length: 48 }, (_, i) => {
    const date = dateKey(addDays(new Date(), (i % 7) - 2));
    const status: BookingStatus = i % 11 === 3 ? 'cancelled' : i % 7 < 2 ? 'completed' : i % 7 === 2 && i % 2 ? 'checkedIn' : 'booked';
    return {
      id: `sample-${i}`,
      code: `TTD-S${String(1000 + i * 37).slice(-4)}${'ABCDEFGH'[i % 8]}`,
      owner: 'sample',
      type: TYPES[(i * 5) % 4],
      date,
      hour: SLOT_HOURS[(i * 3) % SLOT_HOURS.length],
      people: Array.from({ length: 1 + (i % 4) }, (_, k) => ({ name: NAMES[(i + k * 5) % NAMES.length], age: 20 + ((i * 7 + k * 11) % 55), gender: k % 2 ? 'M' : 'F' })),
      amount: 0,
      status,
      createdAt: 0,
      compartment: 1 + ((i * 13) % 32),
    };
  });
}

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

export function Pilgrims() {
  const real = useDB((d) => d.bookings);
  const all = useMemo(() => [...real, ...samples()], [real]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | BookingStatus>('all');
  const [open, setOpen] = useState<Booking | null>(null);
  const q = query.trim().toLowerCase();
  const rows = all.filter((b) => (status === 'all' || b.status === status) && (!q || b.code.toLowerCase().includes(q) || b.people.some((p) => p.name.toLowerCase().includes(q))));

  return (
    <div className="space-y-5">
      <PageHead title="Pilgrims" sub={`${formatNumber(rows.length)} bookings match. Sample records are made up.`}>
        <button
          type="button"
          className="btn-line"
          onClick={() => {
            download('pilgrims.csv', [['Code', 'Lead pilgrim', 'People', 'Darshan', 'Date', 'Time', 'Status'], ...rows.map((b) => [b.code, b.people[0].name, b.people.length, translate('en', b.type), b.date, formatHour('en', b.hour), STATUS[b.status].label])]);
            toast(`Downloaded ${rows.length} rows.`);
          }}
        >
          <Download className="h-4 w-4" />
          Download CSV
        </button>
      </PageHead>

      <div className="flex flex-wrap gap-3">
        <input className="field max-w-sm" type="search" placeholder="Search by name or pass code" aria-label="Search by name or pass code" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="field !w-auto" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="all">Every status</option>
          {(Object.keys(STATUS) as BookingStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS[s].label}
            </option>
          ))}
        </select>
      </div>

      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              {['Pass', 'Lead pilgrim', 'Darshan', 'When', 'Status'].map((h) => (
                <th key={h} className="px-4 py-3 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 60).map((b) => (
              <tr key={b.id} className="border-b border-line/50 hover:bg-raised">
                <td className="px-4 py-2.5">
                  <button type="button" className="font-bold text-gold underline-offset-2 hover:underline" onClick={() => setOpen(b)}>
                    {b.code}
                  </button>
                </td>
                <td className="px-4">
                  {b.people[0].name}
                  {b.people.length > 1 && <span className="text-muted"> and {b.people.length - 1} more</span>}
                </td>
                <td className="px-4">{translate('en', b.type)}</td>
                <td className="px-4 tabular-nums">
                  {formatDay('en', parseKey(b.date))}, {formatHour('en', b.hour)}
                </td>
                <td className="px-4">
                  <span className={`chip !py-0.5 ${STATUS[b.status].style}`}>{STATUS[b.status].label}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="p-5 text-muted">No booking matches. Check the spelling or clear the filter.</p>}
      </div>

      <Dialog open={!!open} onClose={() => setOpen(null)} title={open?.code ?? ''}>
        {open && (
          <>
            <p className="font-semibold">
              {translate('en', open.type)}, {formatDay('en', parseKey(open.date))}, {formatHour('en', open.hour)}, compartment {open.compartment}
            </p>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {open.people.map((p, i) => (
                <li key={i} className="flex justify-between py-2">
                  <span>{p.name}</span>
                  <span className="text-muted">
                    {p.age}, {p.gender === 'F' ? 'female' : p.gender === 'M' ? 'male' : 'other'}
                  </span>
                </li>
              ))}
            </ul>
            {open.owner !== 'sample' && open.status === 'booked' && (
              <button
                type="button"
                className="btn-line mt-4 border-kumkum text-kumkum"
                onClick={() => {
                  cancelBooking(open.id);
                  setOpen(null);
                  toast('Booking cancelled.');
                }}
              >
                Cancel booking
              </button>
            )}
          </>
        )}
      </Dialog>
    </div>
  );
}

export function Reports() {
  const feedback = useDB((d) => d.feedback);
  const days = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const d = addDays(new Date(), i - 14);
        const weekend = d.getDay() === 0 || d.getDay() === 6;
        return { day: `${d.getDate()}/${d.getMonth() + 1}`, pilgrims: Math.round((62_000 + ((d.getDate() * 977) % 9000) + (weekend ? 14_000 : 0)) / 100) * 100 };
      }),
    [],
  );
  const average = feedback.length ? feedback.reduce((a, f) => a + f.rating, 0) / feedback.length : 0;
  const spread = [1, 2, 3, 4, 5].map((n) => ({ rating: `${n}`, count: feedback.filter((f) => f.rating === n).length }));

  return (
    <div className="space-y-6">
      <PageHead title="Reports" sub="Daily totals below are sample figures. Feedback is what pilgrims sent from this browser.">
        <button type="button" className="btn-line" onClick={() => download('daily-darshan.csv', [['Day', 'Pilgrims'], ...days.map((d) => [d.day, d.pilgrims])])}>
          <Download className="h-4 w-4" />
          Download CSV
        </button>
      </PageHead>

      <section className="panel p-5">
        <h2 className="font-display text-2xl">Darshan per day, last 14 days</h2>
        <div className="mt-3 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={days} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="rgb(var(--line))" strokeOpacity={0.45} vertical={false} />
              <XAxis dataKey="day" {...axis} />
              <YAxis {...axis} axisLine={false} tickFormatter={(v: number) => `${v / 1000}k`} />
              <Tooltip {...tooltip} cursor={{ fill: 'rgb(var(--raised))' }} formatter={(v: number) => [formatNumber(v), 'Pilgrims']} />
              <Bar dataKey="pilgrims" fill="rgb(var(--gold))" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-display text-2xl">Ratings</h2>
          <p className="mt-1 flex items-center gap-3">
            <Diya className="h-9 w-12" />
            <span className="font-display text-4xl">{average.toFixed(1)}</span>
            <span className="text-muted">out of 5, from {feedback.length} replies</span>
          </p>
          <div className="mt-3 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={spread} layout="vertical" margin={{ top: 0, right: 16, left: -24, bottom: 0 }}>
                <XAxis type="number" {...axis} axisLine={false} allowDecimals={false} />
                <YAxis type="category" dataKey="rating" {...axis} />
                <Tooltip {...tooltip} cursor={{ fill: 'rgb(var(--raised))' }} formatter={(v: number) => [v, 'Replies']} labelFormatter={(l) => `${l} lamps`} />
                <Bar dataKey="count" fill="rgb(var(--gold))" radius={[0, 4, 4, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="font-display text-2xl">What pilgrims said</h2>
          <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto">
            {feedback.map((f) => (
              <li key={f.id} className="py-3">
                <p className="text-sm font-bold text-gold">
                  {f.rating} of 5{f.tags.length ? `: ${f.tags.join(', ')}` : ''}
                </p>
                <p>{f.comment || 'No comment.'}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
