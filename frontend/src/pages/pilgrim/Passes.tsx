import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { CalendarButton } from '../../components/CalendarButton';
import { GoldPass } from '../../components/GoldPass';
import { Dialog, PageHead, report } from '../../components/ui';
import { cancelBooking } from '../../lib/actions';
import { useT, type Key } from '../../lib/i18n';
import { keptPasses, useShellReady } from '../../lib/offline';
import { parseKey, slotTime } from '../../lib/sim';
import { useDB, useSession } from '../../lib/store';

export function Passes() {
  const me = useSession()!;
  const { t, day, hour } = useT();
  const all = useDB((d) => d.bookings);
  const mine = all.filter((b) => b.owner === me.id);
  const upcoming = mine.filter((b) => b.status === 'booked' || b.status === 'checkedIn').sort((a, b) => +slotTime(a) - +slotTime(b));
  const past = mine.filter((b) => b.status === 'completed' || b.status === 'cancelled' || b.status === 'expired');
  const [chosen, setChosen] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const current = upcoming.find((b) => b.id === chosen) ?? upcoming[0];
  // say so only when both the app and this pass really are on the phone
  const shellReady = useShellReady();
  const onPhone = shellReady && keptPasses().some((b) => b.id === current?.id);

  return (
    <div>
      <PageHead title={t('passes')}>
        <Link to="/pilgrim/book" className="btn-gold">
          {t('book')}
        </Link>
      </PageHead>

      {!mine.length && <p className="text-muted">{t('noPasses')}</p>}

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[24rem_1fr]">
        {current && (
          <div>
            <GoldPass booking={current} />
            {onPhone && <p className="mt-3 text-center text-sm text-muted print:hidden">{t('keptNote')}</p>}
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button type="button" className="btn-line" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                {t('print')}
              </button>
              {current.status === 'booked' && <CalendarButton booking={current} />}
              {current.status === 'booked' && (
                <button type="button" className="btn-quiet text-kumkum" onClick={() => setConfirming(true)}>
                  {t('cancelPass')}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="space-y-6">
          {[
            ['upcoming', upcoming],
            ['past', past],
          ].map(([label, list]) => {
            const rows = list as typeof mine;
            if (!rows.length) return null;
            return (
              <section key={label as string}>
                <h2 className="mb-2 font-display text-2xl">{t(label as Key)}</h2>
                <ul className="divide-y divide-line border-y border-line">
                  {rows.map((b) => {
                    const active = b.status === 'booked' || b.status === 'checkedIn';
                    return (
                      <li key={b.id}>
                        <button
                          type="button"
                          disabled={!active}
                          onClick={() => setChosen(b.id)}
                          className={`flex w-full flex-wrap items-center justify-between gap-2 px-2 py-3 text-left ${current?.id === b.id ? 'bg-surface' : ''}`}
                        >
                          <span>
                            <span className="block font-semibold">{t(b.type)}</span>
                            <span className="block text-sm text-muted">
                              {day(parseKey(b.date))}, {hour(b.hour)}, {b.code}
                            </span>
                          </span>
                          <span
                            className={`chip ${b.status === 'cancelled' ? 'border-kumkum text-kumkum' : b.status === 'completed' ? 'border-tulasi text-tulasi' : b.status === 'expired' ? 'border-line text-muted' : 'border-gold text-gold'}`}
                          >
                            {t(`${b.status}_s` as Key)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </div>

      <Dialog open={confirming} onClose={() => setConfirming(false)} title={t('cancelPass')}>
        <p>{t('confirmCancel')}</p>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" className="btn-line" onClick={() => setConfirming(false)}>
            {t('keep')}
          </button>
          <button
            type="button"
            className="btn bg-kumkumfill text-white"
            onClick={() => {
              if (current) cancelBooking(current.id).catch(report);
              setChosen(null);
              setConfirming(false);
            }}
          >
            {t('cancelPass')}
          </button>
        </div>
      </Dialog>
    </div>
  );
}
