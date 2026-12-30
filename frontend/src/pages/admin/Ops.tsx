/** Alerts, team and settings for the control room. */
import { useState, type FormEvent } from 'react';
import { HillMap } from '../../components/HillMap';
import { Dialog, PageHead, Segmented, Toggle, report, toast } from '../../components/ui';
import { addAlert, patchStaff, resetDemo, resetSettings, setAlert, updateSettings } from '../../lib/actions';
import { LOCALE, alertText, auditText, dutyText, translate, useT } from '../../lib/i18n';
import { ZONES } from '../../lib/sim';
import { useDB, useMeta, useNow } from '../../lib/store';
import type { Alert, Lang, ZoneId } from '../../lib/types';
import { LEVEL, zoneName } from './Command';

const ZONE_IDS = Object.keys(ZONES) as ZoneId[];
const ago = (lang: Lang, now: number, at: number) => {
  const min = Math.max(0, Math.round((now - at) / 60_000));
  if (min < 1) return translate(lang, 'c_justNow');
  return min < 60 ? translate(lang, 'c_minAgo', { n: min }) : translate(lang, 'c_hAgo', { n: Math.round(min / 60) });
};
const FROM = { system: 'c_fromSystem', staff: 'c_fromStaff', pilgrim: 'c_fromPilgrim' } as const;

export function Alerts() {
  const { t, lang } = useT();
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
    addAlert({ level, title: title.trim(), zone })
      .then(() => {
        setTitle('');
        toast(t('c_raised'));
      })
      .catch(report);
  };

  return (
    <div className="space-y-6">
      <PageHead title={t('c_alerts')} sub={t('c_alertsSub')}>
        <Segmented
          label={t('c_filterAlerts')}
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'open', label: t('c_open') },
            { value: 'resolved', label: t('c_resolved') },
            { value: 'all', label: t('c_all') },
          ]}
        />
      </PageHead>

      {!shown.length && <p className="text-muted">{t('c_noneShow')}</p>}
      <ul className="space-y-3">
        {shown.map((a) => (
          <li key={a.id} className={`panel flex flex-wrap items-center gap-4 p-4 ${a.status === 'resolved' ? 'opacity-70' : ''}`}>
            <span className={`chip ${LEVEL[a.level].style}`}>{t(LEVEL[a.level].key)}</span>
            <div className="min-w-[14rem] flex-1">
              <p className="font-bold">{alertText(lang, a)}</p>
              <p className="text-sm text-muted">
                {zoneName(lang, a.zone)}, {t(FROM[a.source])}, {ago(lang, now, a.createdAt)}
              </p>
            </div>
            {a.status === 'resolved' ? (
              <span className="chip border-tulasi text-tulasi">{t('c_resolved')}</span>
            ) : (
              <>
                <select
                  className="field !min-h-[2.5rem] !w-52 text-sm"
                  aria-label={t('c_whoHandles', { what: alertText(lang, a) })}
                  value={a.assignee ?? ''}
                  onChange={(e) => setAlert(a.id, { assignee: e.target.value || null, status: e.target.value ? 'handling' : 'open' }).catch(report)}
                >
                  <option value="">{t('c_sendSomeone')}</option>
                  {staff
                    .filter((s) => s.onDuty)
                    .map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}, {dutyText(lang, s.duty)}
                      </option>
                    ))}
                </select>
                <button type="button" className="btn-gold !min-h-[2.5rem]" onClick={() => setAlert(a.id, { status: 'resolved' }).catch(report)}>
                  {t('c_resolve')}
                </button>
              </>
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={raise} className="panel grid gap-3 p-4 md:grid-cols-[1fr_13rem_9rem_auto] md:items-end">
        <label>
          <span className="label">{t('c_what')}</span>
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        </label>
        <label>
          <span className="label">{t('c_where')}</span>
          <select className="field" value={zone} onChange={(e) => setZone(e.target.value as ZoneId)}>
            {ZONE_IDS.map((z) => (
              <option key={z} value={z}>
                {zoneName(lang, z)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">{t('c_serious')}</span>
          <select className="field" value={level} onChange={(e) => setLevel(e.target.value as Alert['level'])}>
            <option value="info">{t('c_note')}</option>
            <option value="warning">{t('c_warning')}</option>
            <option value="critical">{t('c_critical')}</option>
          </select>
        </label>
        <button type="submit" className="btn-gold">
          {t('c_raise')}
        </button>
      </form>
    </div>
  );
}

export function Team() {
  const { t, lang } = useT();
  const staff = useDB((d) => d.staff);
  return (
    <div className="space-y-6">
      <PageHead title={t('c_team')} sub={t('c_teamSub', { on: staff.filter((s) => s.onDuty).length, total: staff.length })} />
      <div className="panel p-2 sm:p-3">
        <HillMap markers={staff.filter((s) => s.onDuty).map((s) => ({ zone: s.zone, label: s.name }))} className="max-w-[max(34rem,calc((100vh_-_12rem)*1.5625))]" />
      </div>
      <ul className="divide-y divide-line border-y border-line">
        {staff.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-[12rem] flex-1">
              <p className="font-bold">{s.name}</p>
              <p className="text-sm text-muted">{dutyText(lang, s.duty)}</p>
            </div>
            <select className="field !min-h-[2.5rem] !w-52 text-sm" aria-label={t('c_whereWorks', { name: s.name })} value={s.zone} onChange={(e) => patchStaff(s.id, { zone: e.target.value as ZoneId }).catch(report)}>
              {ZONE_IDS.map((z) => (
                <option key={z} value={z}>
                  {zoneName(lang, z)}
                </option>
              ))}
            </select>
            <button type="button" aria-pressed={s.onDuty} className={`btn-line !min-h-[2.5rem] w-28 ${s.onDuty ? 'border-tulasi text-tulasi' : 'text-muted'}`} onClick={() => patchStaff(s.id, { onDuty: !s.onDuty }).catch(report)}>
              {t(s.onDuty ? 'c_onDuty' : 'c_offDuty')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AdminSettings() {
  const { t, lang } = useT();
  const s = useDB((d) => d.settings);
  const audit = useDB((d) => d.audit);
  const { demoMode } = useMeta();
  const [confirming, setConfirming] = useState(false);
  const number = (label: string, value: number, min: number, max: number, step: number, save: (v: number) => Promise<unknown>) => (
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
            save(v)
              .then(() => toast(t('c_saved')))
              .catch((error) => {
                e.target.value = String(value);
                report(error);
              });
          }
        }}
      />
    </label>
  );
  return (
    <div className="max-w-xl space-y-6">
      <PageHead title={t('settings')} sub={t('c_settingsSub')} />
      <div className="panel space-y-4 p-5">
        {number(t('c_gatesRange'), s.gatesOpen, 1, 6, 1, (gatesOpen) => updateSettings({ gatesOpen }))}
        {number(t('c_capacity'), s.throughput, 2000, 6000, 100, (throughput) => updateSettings({ throughput }))}
        {number(t('c_arrivals'), s.arrivals, 1500, 7000, 100, (arrivals) => updateSettings({ arrivals }))}
        <Toggle on={s.festival} onChange={(festival) => updateSettings({ festival }).catch(report)} label={t('c_festival')} help={t('c_longerWaits')} />
        {demoMode && (
          <Toggle
            on={s.demoCrowd}
            onChange={(demoCrowd) => updateSettings({ demoCrowd }).catch(report)}
            label={t('c_demoCrowd')}
            help={t('c_demoCrowdHelp')}
          />
        )}
        <button
          type="button"
          className="btn-line"
          onClick={() => {
            resetSettings()
              .then(() => toast(t('c_restored')))
              .catch(report);
          }}
        >
          {t('c_restore')}
        </button>
      </div>
      {demoMode && (
        <div className="panel p-5">
          <h2 className="font-display text-2xl">{t('c_demoData')}</h2>
          <p className="mt-1 text-muted">{t('c_demoDataHelp')}</p>
          <button type="button" className="btn-line mt-3 border-kumkum text-kumkum" onClick={() => setConfirming(true)}>
            {t('c_resetDemo')}
          </button>
        </div>
      )}
      <div className="panel p-5">
        <h2 className="font-display text-2xl">{t('c_changes')}</h2>
        {!audit.length && <p className="mt-1 text-muted">{t('c_noChanges')}</p>}
        <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto" tabIndex={0} aria-label={t('c_changes')}>
          {audit.map((a) => (
            <li key={a.id} className="py-2 text-sm">
              <p className="font-semibold">{auditText(lang, a.action)}</p>
              {a.detail && <p className="break-words text-muted">{a.detail}</p>}
              <p className="text-xs text-muted">
                {a.actor}, {new Date(a.at).toLocaleString(LOCALE[lang], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
              </p>
            </li>
          ))}
        </ul>
      </div>
      <Dialog open={confirming} onClose={() => setConfirming(false)} title={t('c_resetDemo')}>
        <p>{t('c_resetWarn')}</p>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" className="btn-line" onClick={() => setConfirming(false)}>
            {t('c_keepIt')}
          </button>
          <button
            type="button"
            className="btn bg-kumkumfill text-white"
            onClick={() => {
              setConfirming(false);
              resetDemo()
                .then(() => toast(t('c_resetDone')))
                .catch(report);
            }}
          >
            {t('c_reset')}
          </button>
        </div>
      </Dialog>
    </div>
  );
}
