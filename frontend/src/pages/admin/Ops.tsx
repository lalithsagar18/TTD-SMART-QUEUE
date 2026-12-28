/** Alerts, team and settings for the control room. */
import { useState, type FormEvent } from 'react';
import { HillMap } from '../../components/HillMap';
import { Dialog, PageHead, Segmented, Toggle, toast } from '../../components/ui';
import { addAlert, patchStaff, resetDemo, resetSettings, setAlert, updateSettings } from '../../lib/actions';
import { ZONES } from '../../lib/sim';
import { useDB, useNow } from '../../lib/store';
import type { Alert, ZoneId } from '../../lib/types';
import { LEVEL, zoneName } from './Command';

const ZONE_IDS = Object.keys(ZONES) as ZoneId[];
const ago = (now: number, at: number) => {
  const min = Math.max(0, Math.round((now - at) / 60_000));
  return min < 1 ? 'just now' : min < 60 ? `${min} min ago` : `${Math.round(min / 60)} h ago`;
};

export function Alerts() {
  const alerts = useDB((d) => d.alerts);
  const staff = useDB((d) => d.staff);
  const now = useNow(15_000);
  const [filter, setFilter] = useState<'open' | 'all' | 'resolved'>('open');
  const [title, setTitle] = useState('');
  const [zone, setZone] = useState<ZoneId>('complex');
  const [level, setLevel] = useState<Alert['level']>('warning');
  const shown = alerts.filter((a) => (filter === 'all' ? true : filter === 'open' ? a.status !== 'resolved' : a.status === 'resolved'));

  const raise = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addAlert({ level, title: title.trim(), zone, source: 'staff' });
    setTitle('');
    toast('Alert raised.');
  };

  return (
    <div className="space-y-6">
      <PageHead title="Alerts" sub="Emergency calls from pilgrims land here the moment they are sent.">
        <Segmented
          label="Filter alerts"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'open', label: 'Open' },
            { value: 'resolved', label: 'Resolved' },
            { value: 'all', label: 'All' },
          ]}
        />
      </PageHead>

      {!shown.length && <p className="text-muted">No alerts to show.</p>}
      <ul className="space-y-3">
        {shown.map((a) => (
          <li key={a.id} className={`panel flex flex-wrap items-center gap-4 p-4 ${a.status === 'resolved' ? 'opacity-70' : ''}`}>
            <span className={`chip ${LEVEL[a.level].style}`}>{LEVEL[a.level].label}</span>
            <div className="min-w-[14rem] flex-1">
              <p className="font-bold">{a.title}</p>
              <p className="text-sm text-muted">
                {zoneName(a.zone)}, from {a.source === 'system' ? 'the system' : a.source === 'staff' ? 'staff' : 'a pilgrim'}, {ago(now, a.createdAt)}
              </p>
            </div>
            {a.status === 'resolved' ? (
              <span className="chip border-tulasi text-tulasi">Resolved</span>
            ) : (
              <>
                <select
                  className="field !min-h-[2.5rem] !w-52 text-sm"
                  aria-label={`Who handles: ${a.title}`}
                  value={a.assignee ?? ''}
                  onChange={(e) => setAlert(a.id, { assignee: e.target.value || undefined, status: e.target.value ? 'handling' : 'open' })}
                >
                  <option value="">Send someone</option>
                  {staff
                    .filter((s) => s.onDuty)
                    .map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}, {s.duty}
                      </option>
                    ))}
                </select>
                <button type="button" className="btn-gold !min-h-[2.5rem]" onClick={() => setAlert(a.id, { status: 'resolved' })}>
                  Resolve
                </button>
              </>
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={raise} className="panel grid gap-3 p-4 md:grid-cols-[1fr_13rem_9rem_auto] md:items-end">
        <label>
          <span className="label">What is happening</span>
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        </label>
        <label>
          <span className="label">Where</span>
          <select className="field" value={zone} onChange={(e) => setZone(e.target.value as ZoneId)}>
            {ZONE_IDS.map((z) => (
              <option key={z} value={z}>
                {zoneName(z)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">How serious</span>
          <select className="field" value={level} onChange={(e) => setLevel(e.target.value as Alert['level'])}>
            <option value="info">Note</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>
        </label>
        <button type="submit" className="btn-gold">
          Raise alert
        </button>
      </form>
    </div>
  );
}

export function Team() {
  const staff = useDB((d) => d.staff);
  return (
    <div className="space-y-6">
      <PageHead title="Team" sub={`${staff.filter((s) => s.onDuty).length} of ${staff.length} on duty. Move someone and the map follows.`} />
      <div className="panel p-2 sm:p-3">
        <HillMap markers={staff.filter((s) => s.onDuty).map((s) => ({ zone: s.zone, label: s.name }))} className="max-w-[max(34rem,calc((100vh_-_12rem)*1.5625))]" />
      </div>
      <ul className="divide-y divide-line border-y border-line">
        {staff.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-[12rem] flex-1">
              <p className="font-bold">{s.name}</p>
              <p className="text-sm text-muted">{s.duty}</p>
            </div>
            <select className="field !min-h-[2.5rem] !w-52 text-sm" aria-label={`Where ${s.name} works`} value={s.zone} onChange={(e) => patchStaff(s.id, { zone: e.target.value as ZoneId })}>
              {ZONE_IDS.map((z) => (
                <option key={z} value={z}>
                  {zoneName(z)}
                </option>
              ))}
            </select>
            <button type="button" aria-pressed={s.onDuty} className={`btn-line !min-h-[2.5rem] w-28 ${s.onDuty ? 'border-tulasi text-tulasi' : 'text-muted'}`} onClick={() => patchStaff(s.id, { onDuty: !s.onDuty })}>
              {s.onDuty ? 'On duty' : 'Off duty'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AdminSettings() {
  const s = useDB((d) => d.settings);
  const [confirming, setConfirming] = useState(false);
  const number = (label: string, value: number, min: number, max: number, step: number, save: (v: number) => void) => (
    <label className="block">
      <span className="label">{label}</span>
      <input
        type="number"
        className="field"
        key={value}
        defaultValue={value}
        min={min}
        max={max}
        step={step}
        onBlur={(e) => {
          const v = Math.min(max, Math.max(min, Number(e.target.value) || value));
          e.target.value = String(v);
          if (v !== value) {
            save(v);
            toast('Saved.');
          }
        }}
      />
    </label>
  );
  return (
    <div className="max-w-xl space-y-6">
      <PageHead title="Settings" sub="Changes apply to every screen right away." />
      <div className="panel space-y-4 p-5">
        {number('Gates open (1 to 6)', s.gatesOpen, 1, 6, 1, (gatesOpen) => updateSettings({ gatesOpen }))}
        {number('Darshan capacity, pilgrims an hour', s.throughput, 2000, 6000, 100, (throughput) => updateSettings({ throughput }))}
        {number('Expected arrivals, pilgrims an hour', s.arrivals, 1500, 7000, 100, (arrivals) => updateSettings({ arrivals }))}
        <Toggle on={s.festival} onChange={(festival) => updateSettings({ festival })} label="Festival mode" help="Longer waits are expected and shown to pilgrims" />
        <button
          type="button"
          className="btn-line"
          onClick={() => {
            resetSettings();
            toast('Queue settings are back to normal.');
          }}
        >
          Restore normal settings
        </button>
      </div>
      <div className="panel p-5">
        <h2 className="font-display text-2xl">Demo data</h2>
        <p className="mt-1 text-muted">Start again with the original made-up bookings, alerts and staff.</p>
        <button type="button" className="btn-line mt-3 border-kumkum text-kumkum" onClick={() => setConfirming(true)}>
          Reset demo data
        </button>
      </div>
      <Dialog open={confirming} onClose={() => setConfirming(false)} title="Reset demo data">
        <p>Every booking, alert and feedback entry made in this browser will be removed.</p>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" className="btn-line" onClick={() => setConfirming(false)}>
            Keep it
          </button>
          <button
            type="button"
            className="btn bg-kumkum text-white"
            onClick={() => {
              resetDemo();
              setConfirming(false);
              toast('Demo data reset.');
            }}
          >
            Reset
          </button>
        </div>
      </Dialog>
    </div>
  );
}
