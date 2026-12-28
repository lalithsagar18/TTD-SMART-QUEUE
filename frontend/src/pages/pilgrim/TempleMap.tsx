import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Footprints } from 'lucide-react';
import { HillMap, route } from '../../components/HillMap';
import { BAND_STYLE, PageHead } from '../../components/ui';
import { nextBooking } from '../../lib/assistant';
import { useT, type Key } from '../../lib/i18n';
import { ZONES, stations } from '../../lib/sim';
import { useDB, useNow, useSession } from '../../lib/store';
import type { ZoneId } from '../../lib/types';

export function TempleMap() {
  const me = useSession()!;
  const { t } = useT();
  const settings = useDB((d) => d.settings);
  useDB((d) => d.bookings);
  const now = useNow(4000);
  const [params] = useSearchParams();
  const [selected, setSelected] = useState<ZoneId | undefined>();

  useEffect(() => {
    const to = params.get('to') as ZoneId | null;
    if (to && to in ZONES) setSelected(to);
  }, [params]);

  const here: ZoneId = nextBooking(me.id)?.status === 'checkedIn' ? 'complex' : 'busstand';
  const path = selected && selected !== here ? route(here, selected) : undefined;
  const stress = selected ? stations(now, settings).find((s) => s.zone === selected)?.stress : undefined;
  const band = stress === undefined ? undefined : stress > 0.85 ? 'busy' : stress > 0.6 ? 'moderate' : 'calm';

  return (
    <div>
      <PageHead title={t('mapTitle')} sub={t('mapSub')} />
      <div className="panel p-2 sm:p-3">
        {/* sized so the whole hill fits on one screen */}
        <HillMap selected={selected} here={here} way={path?.way} onPick={setSelected} className="max-w-[max(34rem,calc((100vh_-_19rem)*1.5625))]" />
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 px-2 pb-1 pt-2 text-xs font-semibold text-muted">
          <span className="flex items-center gap-2">
            <span className="w-6 border-t-[3px] border-dashed border-ink" />
            {t('yourWalk')}
          </span>
          <span className="flex items-center gap-2">
            <span className="w-6 border-t-[3px] border-dotted border-goldfill" />
            {t('queueRoute')}
          </span>
          {(['calm', 'moderate', 'busy'] as const).map((b) => (
            <span key={b} className="flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-full ${BAND_STYLE[b].dot}`} />
              {t(b)}
            </span>
          ))}
        </div>
      </div>

      {selected && (
        <div className="rise mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/50 bg-surface px-5 py-4" aria-live="polite">
          <h2 className="font-display text-2xl">{t(`z_${selected}` as Key)}</h2>
          {band && <span className={`font-bold ${BAND_STYLE[band].text}`}>{t(band)}</span>}
          <p className="flex items-center gap-2 text-muted">
            <Footprints className="h-5 w-5 text-gold" />
            {path ? t('walkMins', { n: path.minutes }) : t('youAreHere')}
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {(Object.keys(ZONES) as ZoneId[]).map((z) => (
          <button key={z} type="button" aria-pressed={selected === z} onClick={() => setSelected(z)} className={`chip ${selected === z ? 'border-gold bg-goldfill text-ongold' : 'hover:border-gold'}`}>
            {t(`z_${z}` as Key)}
          </button>
        ))}
      </div>
    </div>
  );
}
