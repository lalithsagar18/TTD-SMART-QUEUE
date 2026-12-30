/** One card for each darshan queue: how long, how many, and the one change that would help it. */
import { report, toast } from './ui';
import { updateSettings } from '../lib/actions';
import { formatNumber, useT } from '../lib/i18n';
import { DARSHAN, TYPES, liveStats, waitNow } from '../lib/sim';
import type { DarshanType, Settings } from '../lib/types';

const STATE = {
  q_short: 'border-tulasi text-tulasi',
  q_usual: 'border-line text-muted',
  q_long: 'border-kumkum text-kumkum',
} as const;

/** Moves 5% of darshan places to this queue from whichever would mind it least, if it is worth doing. */
function shift(type: DarshanType, now: number, s: Settings) {
  const base = waitNow(type, now, s);
  if (s.shares[type] > 65) return null;
  const donors = TYPES.filter((x) => x !== type && s.shares[x] >= 10);
  const options = donors.map((from) => {
    const shares = { ...s.shares, [type]: s.shares[type] + 5, [from]: s.shares[from] - 5 };
    const after = { ...s, shares };
    return { from, shares, mine: waitNow(type, now, after), theirs: waitNow(from, now, after), before: waitNow(from, now, s) };
  });
  // the trade is offered only when this queue gains more than the other one loses
  const best = options.sort((a, b) => a.theirs - a.before - (b.theirs - b.before))[0];
  return best && base - best.mine >= 10 && base - best.mine > best.theirs - best.before ? best : null;
}

export function QueueCards({ settings, now }: { settings: Settings; now: number }) {
  const { t, duration } = useT();
  const { inQueue } = liveStats(now, settings);

  return (
    <section>
      <h2 className="mb-3 font-display text-2xl">{t('q_cards')}</h2>
      <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {TYPES.map((type) => {
          const wait = waitNow(type, now, settings);
          const state = wait > DARSHAN[type].base * 1.15 ? 'q_long' : wait < DARSHAN[type].base * 0.85 ? 'q_short' : 'q_usual';
          const help = state === 'q_long' ? shift(type, now, settings) : null;
          return (
            <li key={type} className="panel flex flex-col p-4">
              <h3 className="font-semibold">{t(type)}</h3>
              <p className="mt-2 font-display text-3xl tabular-nums">{duration(wait)}</p>
              <span className={`chip mt-1 self-start ${STATE[state]}`}>{t(state)}</span>
              {/* people per queue only exist as an estimate in the demo crowd */}
              {settings.demoCrowd && <p className="mt-2 text-sm text-muted">{t('q_waiting', { n: formatNumber((inQueue * settings.shares[type]) / 100) })}</p>}
              <div className="mt-auto border-t border-line pt-3 text-sm">
                {help ? (
                  <>
                    <p className="font-semibold">{t('q_more')}</p>
                    <p className="mt-1 text-muted">{t('q_effect', { a: duration(help.mine), other: t(help.from), b: duration(help.theirs) })}</p>
                    <button
                      type="button"
                      className="btn-gold mt-2 !min-h-[2.5rem]"
                      onClick={() => {
                        updateSettings({ shares: help.shares })
                          .then(() => toast(t('c_applied', { what: t(type) })))
                          .catch(report);
                      }}
                    >
                      {t('c_apply')}
                    </button>
                  </>
                ) : (
                  <p className="text-muted">{t('q_steady')}</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
