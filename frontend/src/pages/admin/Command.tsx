import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Megaphone, Sparkles, Volume2 } from 'lucide-react';
import { LiveRiver, stressColour } from '../../components/LiveRiver';
import { QueueCards } from '../../components/QueueCards';
import { Spark } from '../../components/Spark';
import { PageHead, Toggle, report, toast } from '../../components/ui';
import { broadcast, setAlert, updateSettings } from '../../lib/actions';
import { speak } from '../../lib/audio';
import { LOCALE, PRESETS, alertText, announcementText, formatNumber, translate, useT, type Key } from '../../lib/i18n';
import { suggestion } from '../../lib/outlook';
import { COMPARTMENT_CAP, compartments, liveStats, stations } from '../../lib/sim';
import { useDB, useNow } from '../../lib/store';
import type { Alert, Lang, ZoneId } from '../../lib/types';

export const zoneName = (lang: Lang, z: ZoneId) => translate(lang, `z_${z}` as Key);

export const LEVEL: Record<Alert['level'], { key: Key; style: string }> = {
  critical: { key: 'c_critical', style: 'border-kumkum text-kumkum' },
  warning: { key: 'c_warning', style: 'border-gold text-gold' },
  info: { key: 'c_note', style: 'border-peacock text-peacock' },
};

export function Command() {
  const { t, lang, duration } = useT();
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
  const found = suggestion(settings, now);
  const tip = found && { ...found, title: t(found.key, found.vars) };
  // the last six hours as the model had them; without the demo crowd there is no history to draw
  const past = settings.demoCrowd ? [6, 5, 4, 3, 2, 1, 0].map((h) => liveStats(now - h * 3_600_000, settings)) : [];
  const open = alerts.filter((a) => a.status !== 'resolved');
  const here = open.filter((a) => a.zone === picked);

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    // a ready-made message travels as its name, so every pilgrim reads it in their own language
    const preset = PRESETS.find((id) => t(`pre_${id}`) === message.trim());
    broadcast(preset ? { preset } : { text: message })
      .then(() => {
        if (aloud) speak(message, lang);
        toast(t('c_sentAll'));
        setMessage('');
      })
      .catch(report);
  };

  return (
    <div className="space-y-6">
      <PageHead title={t('c_command')} sub={new Date(now).toLocaleString(LOCALE[lang], { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', second: '2-digit' })}>
        <div className="w-60">
          <Toggle on={settings.festival} onChange={(festival) => updateSettings({ festival }).catch(report)} label={t('c_festival')} help={t('c_festivalHelp')} />
        </div>
      </PageHead>

      <dl className="grid grid-cols-2 border-y border-line lg:grid-cols-4">
        {(
          [
            [t('c_inQueue'), formatNumber(stats.inQueue), 'inQueue', formatNumber],
            // without the demo crowd these are counts from the gate, not estimates
            [t(settings.demoCrowd ? 'c_doneToday' : 'c_admittedToday'), formatNumber(stats.darshanToday), 'darshanToday', formatNumber],
            [t(settings.demoCrowd ? 'c_perHour' : 'c_admittedHour'), formatNumber(stats.perHour), 'perHour', formatNumber],
            [t('c_ssdWait'), duration(stats.avgWait), 'avgWait', duration],
          ] as const
        ).map(([label, value, field, write]) => {
          const trend = past.map((p) => p[field]);
          const change = trend.length ? trend[trend.length - 1] - trend[trend.length - 2] : 0;
          return (
            <div key={field} className="py-4 pr-4">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="whitespace-nowrap font-display text-2xl tabular-nums sm:text-3xl xl:text-4xl">{value}</dd>
              {trend.length > 0 && (
                <dd className="mt-1 flex flex-wrap items-center gap-x-3">
                  <Spark values={trend} label={`${label}: ${t('s_trend')}`} />
                  <span className="text-xs text-muted">{t('s_change', { n: change ? `${change < 0 ? '−' : '+'}${write(Math.abs(change))}` : '0' })}</span>
                </dd>
              )}
            </div>
          );
        })}
      </dl>
      {settings.demoCrowd && <p className="!mt-2 text-sm text-muted">{t('c_crowdHint')}</p>}

      <QueueCards settings={settings} now={now} />

      <section className="panel p-4">
        <h2 className="mb-1 font-display text-2xl">{t('c_flow')}</h2>
        <p className="mb-3 text-sm text-muted">{t('c_flowHelp')}</p>
        <LiveRiver picked={picked} onPick={setPicked} />
        <p className="mt-3 rounded-xl bg-raised px-4 py-3 text-sm" aria-live="polite">
          <strong className={stressColour(stress)}>{t('c_stationAt', { zone: zoneName(lang, picked), n: Math.round(stress * 100) })}</strong>{' '}
          {here.length ? here.map((a) => alertText(lang, a)).join('. ') + '.' : t('c_noAlertsHere')}
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="space-y-4">
          <div className="rounded-2xl border border-gold/60 bg-surface p-5">
            <h2 className="flex items-center gap-2 font-display text-2xl">
              <Sparkles className="h-5 w-5 text-gold" />
              {t('c_suggest')}
            </h2>
            {tip ? (
              <>
                <p className="mt-2 text-lg font-bold">{tip.title}</p>
                <p className="text-muted">{t('c_wouldFall', { from: duration(tip.base), to: duration(tip.wait) })}</p>
                <button
                  type="button"
                  className="btn-gold mt-3"
                  onClick={() => {
                    updateSettings(tip.patch)
                      .then(() => toast(t('c_applied', { what: tip.title })))
                      .catch(report);
                  }}
                >
                  {t('c_apply')}
                </button>
              </>
            ) : (
              <p className="mt-2 text-muted">{t('c_nothing')}</p>
            )}
          </div>

          <div className="panel p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-2xl">{t('c_openAlerts')}</h2>
              <Link to="/admin/alerts" className="py-1 text-sm font-semibold text-gold">
                {t('c_viewAll')}
              </Link>
            </div>
            {!open.length && <p className="mt-2 text-muted">{t('c_noAlerts')}</p>}
            <ul className="mt-2 divide-y divide-line">
              {open.slice(0, 4).map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className={`chip ${LEVEL[a.level].style}`}>{t(LEVEL[a.level].key)}</span>
                  <span className="min-w-0 flex-1 text-sm font-semibold">
                    {alertText(lang, a)}
                    <span className="block font-normal text-muted">
                      {zoneName(lang, a.zone)}
                      {a.assignee ? `, ${t('c_onIt', { name: a.assignee })}` : ''}
                    </span>
                  </span>
                  <button type="button" className="btn-line !min-h-[2rem] !px-3 text-xs" onClick={() => setAlert(a.id, { status: 'resolved' }).catch(report)}>
                    {t('c_resolve')}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="font-display text-2xl">{t('c_comps')}</h2>
          <p className="text-sm text-muted">{t('c_compsHelp', { n: COMPARTMENT_CAP })}</p>
          <ul className="mt-3 grid grid-cols-8 gap-0.5">
            {comps.map((c) => (
              <li
                key={c.id}
                title={t('c_compTitle', { n: c.id, count: c.count, pct: Math.round(c.fill * 100) })}
                aria-label={t('c_compFull', { n: c.id, pct: Math.round(c.fill * 100) })}
                className="relative flex aspect-square items-center justify-center overflow-hidden rounded-md bg-raised"
              >
                {/* the steps skip the middle shades, where neither light nor dark numbers can be read */}
                <span className="absolute inset-0 bg-goldfill transition-opacity duration-1000" style={{ opacity: c.fill > 0.5 ? 0.6 + (c.fill - 0.5) * 0.8 : 0.08 + c.fill * 0.78 }} />
                <span className={`relative text-xs font-bold ${c.fill > 0.5 ? 'text-ongold' : 'text-ink'}`}>{c.id}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center gap-2 text-xs text-muted">
            {t('c_empty')}
            <span className="h-2.5 flex-1 rounded-full" style={{ background: 'linear-gradient(90deg, rgb(var(--gold-fill) / 0.08), rgb(var(--gold-fill)))' }} />
            {t('c_full')}
          </div>
        </section>
      </div>

      <section className="panel p-5">
        <h2 className="flex items-center gap-2 font-display text-2xl">
          <Megaphone className="h-5 w-5 text-gold" />
          {t('c_announce')}
        </h2>
        <form onSubmit={send} className="mt-3 flex flex-wrap gap-2">
          <input className="field min-w-[16rem] flex-1" aria-label={t('c_annText')} placeholder={t('c_annHint')} maxLength={160} value={message} onChange={(e) => setMessage(e.target.value)} />
          <button type="button" aria-pressed={aloud} onClick={() => setAloud(!aloud)} className={`btn-line ${aloud ? 'border-gold text-gold' : ''}`}>
            <Volume2 className="h-4 w-4" />
            {t(aloud ? 'c_readsAloud' : 'c_silent')}
          </button>
          <button type="submit" className="btn-gold" disabled={!message.trim()}>
            {t('send')}
          </button>
        </form>
        <div className="mt-2 flex flex-wrap gap-2">
          {PRESETS.map((id) => t(`pre_${id}`)).map((x) => (
            <button key={x} type="button" className="chip hover:border-gold" onClick={() => setMessage(x)}>
              {x}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">{t('c_lastSent', { text: announcements[0] ? announcementText(lang, announcements[0]) : t('c_nothingYet') })}</p>
      </section>
    </div>
  );
}
