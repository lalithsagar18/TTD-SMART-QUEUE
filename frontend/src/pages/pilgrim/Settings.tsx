import { useState, type FormEvent } from 'react';
import { Download } from 'lucide-react';
import { Diya } from '../../components/Art';
import { LANGS, PageHead, Segmented, Toggle, radioKeys, report } from '../../components/ui';
import { addFeedback } from '../../lib/actions';
import { chime } from '../../lib/audio';
import { useT, type Key } from '../../lib/i18n';
import { useInstall } from '../../lib/offline';
import { prefs, usePrefs, useSession } from '../../lib/store';

/** Stored in English so the control room can read every tag. */
const TAGS: [Key, string][] = [
  ['tagWait', 'Short wait'],
  ['tagSevaks', 'Kind volunteers'],
  ['tagClean', 'Clean compartments'],
  ['tagWater', 'Drinking water'],
  ['tagToilets', 'Toilets'],
  ['tagCrowd', 'Crowding'],
];

export function Settings() {
  const me = useSession()!;
  const p = usePrefs();
  const { t } = useT();
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState(false);
  const install = useInstall();

  const send = (e: FormEvent) => {
    e.preventDefault();
    addFeedback({ rating, tags, comment: comment.trim() })
      .then(() => {
        chime(true);
        setSent(true);
      })
      .catch(report);
  };

  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <section>
        <PageHead title={t('settings')} sub={me.mobile ? `${me.name}, +91 ${me.mobile}` : me.name} />
        {me.google && (
          <div className="-mt-3 mb-5 flex items-center gap-3 text-sm">
            {me.picture && <img src={me.picture} alt="" referrerPolicy="no-referrer" className="h-10 w-10 rounded-full border border-line" />}
            <p className="min-w-0">
              <span className="block font-semibold">{t('signedInGoogle')}</span>
              <span className="block break-all text-muted">{me.email}</span>
            </p>
          </div>
        )}
        <div className="panel space-y-5 p-5">
          <div>
            <p className="label">{t('language')}</p>
            <Segmented label={t('language')} value={p.lang} onChange={(lang) => prefs.set((x) => ({ ...x, lang }))} options={LANGS} />
          </div>
          <div>
            <p className="label">{t('look')}</p>
            <Segmented
              label={t('look')}
              value={p.theme}
              onChange={(theme) => prefs.set((x) => ({ ...x, theme }))}
              options={[
                { value: 'day', label: t('dawn') },
                { value: 'night', label: t('night') },
              ]}
            />
          </div>
          <div className="divide-y divide-line">
            <Toggle on={p.elder} onChange={(elder) => prefs.set((x) => ({ ...x, elder }))} label={t('elder')} help={t('elderHelp')} />
            <Toggle on={p.sound} onChange={(sound) => prefs.set((x) => ({ ...x, sound }))} label={t('sounds')} />
            <Toggle on={p.speak} onChange={(speak) => prefs.set((x) => ({ ...x, speak }))} label={t('speak')} />
          </div>
          {install && (
            <div>
              <button type="button" className="btn-line w-full" onClick={install}>
                <Download className="h-4 w-4" />
                {t('install')}
              </button>
              <p className="mt-2 text-sm text-muted">{t('installHelp')}</p>
            </div>
          )}
        </div>
      </section>

      <section>
        <PageHead title={t('fbTitle')} />
        {sent ? (
          <p className="rounded-2xl border border-tulasi bg-surface px-5 py-6 text-lg font-semibold">{t('fbThanks')}</p>
        ) : (
          <form onSubmit={send} className="panel space-y-4 p-5">
            <p className="text-center text-sm text-muted">{t('tapLamp')}</p>
            <div className="!mt-1 flex justify-center gap-0.5 sm:gap-2" role="radiogroup" aria-label={t('fbTitle')} onKeyDown={radioKeys}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} tabIndex={n === (rating || 1) ? 0 : -1} aria-label={t('c_ratingOf', { n })} onClick={() => setRating(n)} className="rounded-xl p-0.5 hover:bg-raised sm:p-1.5">
                  <Diya className={`h-10 w-10 sm:h-12 sm:w-14 ${n <= rating ? '' : 'text-muted opacity-70 grayscale'}`} lit={n <= rating} />
                </button>
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {TAGS.map(([key, value]) => {
                const on = tags.includes(value);
                return (
                  <button key={value} type="button" aria-pressed={on} onClick={() => setTags(on ? tags.filter((x) => x !== value) : [...tags, value])} className={`chip ${on ? 'border-gold bg-goldfill text-ongold' : 'hover:border-gold'}`}>
                    {t(key)}
                  </button>
                );
              })}
            </div>
            <label className="block">
              <span className="label">{t('fbComment')}</span>
              <textarea className="field py-3" rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
            </label>
            <button type="submit" className="btn-gold w-full" disabled={!rating}>
              {t('fbSend')}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
