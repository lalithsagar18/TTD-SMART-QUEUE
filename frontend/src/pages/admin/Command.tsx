import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Megaphone, Sparkles, Volume2 } from 'lucide-react';
import { LiveRiver, stressColour } from '../../components/LiveRiver';
import { PageHead, Toggle, reportEn, toast } from '../../components/ui';
import { broadcast, setAlert, updateSettings } from '../../lib/actions';
import { speak } from '../../lib/audio';
import { PRESETS, formatDuration, formatNumber, translate, type Key } from '../../lib/i18n';
import { COMPARTMENT_CAP, compartments, liveStats, stations, waitNow } from '../../lib/sim';
import { useDB, useNow } from '../../lib/store';
import type { Alert, Settings, Tunable, ZoneId } from '../../lib/types';

export const zoneName = (z: ZoneId) => translate('en', `z_${z}` as Key);

export const LEVEL: Record<Alert['level'], { label: string; style: string }> = {
  critical: { label: 'Critical', style: 'border-kumkum text-kumkum' },
  warning: { label: 'Warning', style: 'border-gold text-gold' },
  info: { label: 'Note', style: 'border-peacock text-peacock' },
};

/** The one change that would shorten the wait the most right now. */
function suggestion(s: Settings, now: number) {
  const base = waitNow('ssd', now, s);
  const options: { title: string; patch: Partial<Tunable> }[] = [];
  if (s.gatesOpen < 6) options.push({ title: `Open gate ${s.gatesOpen + 1}`, patch: { gatesOpen: s.gatesOpen + 1 } });
  if (s.arrivals > s.throughput * 0.85) options.push({ title: 'Release tokens more slowly', patch: { arrivals: Math.round((s.arrivals * 0.88) / 100) * 100 } });
  const scored = options.map((o) => ({ ...o, wait: waitNow('ssd', now, { ...s, ...o.patch }) })).sort((a, b) => a.wait - b.wait);
  return scored[0] && base - scored[0].wait >= 5 ? { ...scored[0], base } : null;
}

export function Command() {
  const settings = useDB((d) => d.settings);
  const alerts = useDB((d) => d.alerts);
  const announcements = useDB((d) => d.announcements);
  const now = useNow(2000);
  const [picked, setPicked] = useState<ZoneId>('complex');
  const [message, setMessage] = useState('');
  const [aloud, setAloud] = useState(true);

  const stats = liveStats(now, settings);
  const stress = stations(now, settings).find((s) => s.zone === picked)!.stress;
  const comps = compartments(now, settings);
  const tip = suggestion(settings, now);
  const open = alerts.filter((a) => a.status !== 'resolved');
  const here = open.filter((a) => a.zone === picked);

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    // a ready-made message travels as its name, so every pilgrim reads it in their own language
    const preset = PRESETS.find((id) => translate('en', `pre_${id}`) === message.trim());
    broadcast(preset ? { preset } : { text: message })
      .then(() => {
        if (aloud) speak(message, 'en');
        toast('Announcement sent to every pilgrim screen.');
        setMessage('');
      })
      .catch(reportEn);
  };

  return (
    <div className="space-y-6">
      <PageHead title="Command centre" sub={new Date(now).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', second: '2-digit' })}>
        <div className="w-60">
          <Toggle on={settings.festival} onChange={(festival) => updateSettings({ festival }).catch(reportEn)} label="Festival mode" help="Plan for Brahmotsavam crowds" />
        </div>
      </PageHead>

      <dl className="grid grid-cols-2 border-y border-line lg:grid-cols-4">
        {[
          ['Pilgrims in the queue', formatNumber(stats.inQueue)],
          // without the demo crowd these are counts from the gate, not estimates
          [settings.demoCrowd ? 'Darshan completed today' : 'Admitted at the gate today', formatNumber(stats.darshanToday)],
          [settings.demoCrowd ? 'Reaching darshan per hour' : 'Admitted in the last hour', formatNumber(stats.perHour)],
          ['Sarva Darshan wait', formatDuration('en', stats.avgWait)],
        ].map(([label, value]) => (
          <div key={label} className="py-4 pr-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-display text-3xl tabular-nums sm:text-4xl">{value}</dd>
          </div>
        ))}
      </dl>
      {settings.demoCrowd && <p className="!mt-2 text-sm text-muted">Queue figures include a made-up demo crowd. Turn it off under Settings.</p>}

      <section className="panel p-4">
        <h2 className="mb-1 font-display text-2xl">Live flow</h2>
        <p className="mb-3 text-sm text-muted">From the reporting gate to the laddu counters. A wider, redder river means a crowded station. Pick a station for details.</p>
        <LiveRiver picked={picked} onPick={setPicked} />
        <p className="mt-3 rounded-xl bg-raised px-4 py-3 text-sm" aria-live="polite">
          <strong className={stressColour(stress)}>
            {zoneName(picked)} is at {Math.round(stress * 100)}% of comfortable capacity.
          </strong>{' '}
          {here.length ? here.map((a) => a.title).join('. ') + '.' : 'No open alerts here.'}
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="space-y-4">
          <div className="rounded-2xl border border-gold/60 bg-surface p-5">
            <h2 className="flex items-center gap-2 font-display text-2xl">
              <Sparkles className="h-5 w-5 text-gold" />
              Suggested now
            </h2>
            {tip ? (
              <>
                <p className="mt-2 text-lg font-bold">{tip.title}</p>
                <p className="text-muted">
                  At today's rates, the Sarva Darshan wait would fall from {formatDuration('en', tip.base)} to {formatDuration('en', tip.wait)}.
                </p>
                <button
                  type="button"
                  className="btn-gold mt-3"
                  onClick={() => {
                    updateSettings(tip.patch)
                      .then(() => toast(`Applied: ${tip.title}.`))
                      .catch(reportEn);
                  }}
                >
                  Apply change
                </button>
              </>
            ) : (
              <p className="mt-2 text-muted">Nothing to change. The queue is moving as well as the model can make it.</p>
            )}
          </div>

          <div className="panel p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-2xl">Open alerts</h2>
              <Link to="/admin/alerts" className="text-sm font-semibold text-gold">
                View all
              </Link>
            </div>
            {!open.length && <p className="mt-2 text-muted">No open alerts.</p>}
            <ul className="mt-2 divide-y divide-line">
              {open.slice(0, 4).map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className={`chip ${LEVEL[a.level].style}`}>{LEVEL[a.level].label}</span>
                  <span className="min-w-0 flex-1 text-sm font-semibold">
                    {a.title}
                    <span className="block font-normal text-muted">
                      {zoneName(a.zone)}
                      {a.assignee ? `, ${a.assignee} is on it` : ''}
                    </span>
                  </span>
                  <button type="button" className="btn-line !min-h-[2rem] !px-3 text-xs" onClick={() => setAlert(a.id, { status: 'resolved' }).catch(reportEn)}>
                    Resolve
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="font-display text-2xl">Queue compartments</h2>
          <p className="text-sm text-muted">Brighter is fuller. Each holds {COMPARTMENT_CAP} pilgrims.</p>
          <ul className="mt-3 grid grid-cols-8 gap-0.5">
            {comps.map((c) => (
              <li
                key={c.id}
                title={`Compartment ${c.id}: ${c.count} pilgrims (${Math.round(c.fill * 100)}%)`}
                aria-label={`Compartment ${c.id}: ${Math.round(c.fill * 100)}% full`}
                className="relative flex aspect-square items-center justify-center overflow-hidden rounded-md bg-raised"
              >
                {/* the steps skip the middle shades, where neither light nor dark numbers can be read */}
                <span className="absolute inset-0 bg-goldfill transition-opacity duration-1000" style={{ opacity: c.fill > 0.5 ? 0.6 + (c.fill - 0.5) * 0.8 : 0.08 + c.fill * 0.78 }} />
                <span className={`relative text-xs font-bold ${c.fill > 0.5 ? 'text-ongold' : 'text-ink'}`}>{c.id}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center gap-2 text-xs text-muted">
            Empty
            <span className="h-2.5 flex-1 rounded-full" style={{ background: 'linear-gradient(90deg, rgb(var(--gold-fill) / 0.08), rgb(var(--gold-fill)))' }} />
            Full
          </div>
        </section>
      </div>

      <section className="panel p-5">
        <h2 className="flex items-center gap-2 font-display text-2xl">
          <Megaphone className="h-5 w-5 text-gold" />
          Announce to pilgrims
        </h2>
        <form onSubmit={send} className="mt-3 flex flex-wrap gap-2">
          <input className="field min-w-[16rem] flex-1" aria-label="Announcement text" placeholder="Type a short announcement" maxLength={160} value={message} onChange={(e) => setMessage(e.target.value)} />
          <button type="button" aria-pressed={aloud} onClick={() => setAloud(!aloud)} className={`btn-line ${aloud ? 'border-gold text-gold' : ''}`}>
            <Volume2 className="h-4 w-4" />
            {aloud ? 'Reads aloud' : 'Silent'}
          </button>
          <button type="submit" className="btn-gold" disabled={!message.trim()}>
            Send
          </button>
        </form>
        <div className="mt-2 flex flex-wrap gap-2">
          {PRESETS.map((id) => translate('en', `pre_${id}`)).map((x) => (
            <button key={x} type="button" className="chip hover:border-gold" onClick={() => setMessage(x)}>
              {x}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">Last sent: {announcements[0]?.text ?? 'nothing yet'}</p>
      </section>
    </div>
  );
}
