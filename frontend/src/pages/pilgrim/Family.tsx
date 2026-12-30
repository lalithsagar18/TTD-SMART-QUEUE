import { useState, type FormEvent } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { HillMap } from '../../components/HillMap';
import { ShareLink } from '../../components/ShareLink';
import { PageHead, report } from '../../components/ui';
import { addMember, moveMember, removeMember, setMissing } from '../../lib/actions';
import { chime } from '../../lib/audio';
import { useT, type Key } from '../../lib/i18n';
import { ZONES } from '../../lib/sim';
import { useDB, useSession } from '../../lib/store';
import type { ZoneId } from '../../lib/types';

export function Family() {
  const me = useSession()!;
  const { t, time } = useT();
  const family = useDB((d) => d.family).filter((m) => m.owner === me.id);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addMember({ name: name.trim(), relation: relation.trim(), zone: 'gate' })
      .then(() => {
        setName('');
        setRelation('');
      })
      .catch(report);
  };

  return (
    <div>
      <PageHead title={t('familyTitle')} sub={t('familySub')} />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="panel min-w-0 p-2 sm:p-3 lg:sticky lg:top-32">
          <HillMap markers={family.map((m) => ({ zone: m.zone, label: m.name, alert: m.missing }))} />
        </div>
        <div className="min-w-0">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        {family.map((m) => (
          <li key={m.id} className={`rounded-2xl border-2 bg-surface p-4 ${m.missing ? 'border-kumkum' : 'border-line'}`}>
            <div className="flex items-center gap-3">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-display text-xl ${m.missing ? 'bg-kumkumfill text-white' : 'bg-goldfill text-ongold'}`}>{m.name[0]}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{m.name}</p>
                <p className="text-sm text-muted">
                  {m.relation && `${m.relation}, `}
                  {m.seenAt ? t('seenAt', { t: time(m.seenAt) }) : t(`z_${m.zone}` as Key)}
                </p>
              </div>
              <button type="button" className="btn-quiet !min-h-0 !p-2" onClick={() => removeMember(m.id).catch(report)} aria-label={`${t('remove')} ${m.name}`}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <select
              className="field mt-3 !min-h-[2.75rem] text-sm"
              aria-label={t('whereIs', { name: m.name })}
              value={m.zone}
              onChange={(e) => moveMember(m.id, e.target.value as ZoneId).catch(report)}
            >
              {(Object.keys(ZONES) as ZoneId[]).map((z) => (
                <option key={z} value={z}>
                  {t(`z_${z}` as Key)}
                </option>
              ))}
            </select>
            <ShareLink member={m} />
            {m.missing && <p className="mt-3 text-sm font-semibold text-kumkum">{t('missingNote', { zone: t(`z_${m.zone}` as Key) })}</p>}
            <button
              type="button"
              className={`btn mt-3 w-full ${m.missing ? 'bg-tulasi text-bg' : 'border border-kumkum text-kumkum hover:bg-kumkum/10'}`}
              onClick={() => {
                setMissing(m.id, !m.missing)
                  .then(() => chime(m.missing))
                  .catch(report);
              }}
            >
              {m.missing ? t('found') : t('separated')}
            </button>
          </li>
        ))}
      </ul>
      {family.some((m) => m.missing) && <p className="mt-3 text-sm text-muted">{t('sosDemo')}</p>}

      <form onSubmit={add} className="panel mt-4 grid gap-3 p-4 sm:grid-cols-2 sm:items-end [&>button]:sm:col-span-2">
        <label>
          <span className="label">{t('name')}</span>
          <input className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          <span className="label">{t('relation')}</span>
          <input className="field" maxLength={30} value={relation} onChange={(e) => setRelation(e.target.value)} />
        </label>
        <button type="submit" className="btn-gold">
          <UserPlus className="h-4 w-4" />
          {t('addMember')}
        </button>
      </form>
        </div>
      </div>
    </div>
  );
}
