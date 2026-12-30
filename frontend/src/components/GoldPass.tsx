import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { Maximize2 } from 'lucide-react';
import { useT } from '../lib/i18n';
import { qrMatrix } from '../lib/qr';
import { parseKey } from '../lib/sim';
import type { Booking } from '../lib/types';
import { Namam } from './Art';
import { BigQr } from './BigQr';

export function Qr({ value, className, label }: { value: string; className?: string; label?: string }) {
  const { path, size } = useMemo(() => {
    const m = qrMatrix(value);
    let d = '';
    m.forEach((row, r) => row.forEach((on, c) => on && (d += `M${c + 2} ${r + 2}h1v1h-1z`)));
    return { path: d, size: m.length + 4 };
  }, [value]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} shapeRendering="crispEdges" role="img" aria-label={label ?? `QR code for ${value}`}>
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#120F36" />
    </svg>
  );
}

/** The golden darshan pass. Tilts towards the pointer like foil catching light. */
export function GoldPass({ booking }: { booking: Booking }) {
  const { t, day, hour } = useT();
  const card = useRef<HTMLDivElement>(null);
  const [big, setBig] = useState(false);

  const tilt = (e: PointerEvent) => {
    const el = card.current;
    if (!el || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(900px) rotateY(${x * 9}deg) rotateX(${-y * 9}deg)`;
    el.style.setProperty('--glare', `${(x + 0.5) * 100}%`);
  };
  const rest = () => {
    if (card.current) card.current.style.transform = '';
  };

  return (
    <>
    <div
      ref={card}
      onPointerMove={tilt}
      onPointerLeave={rest}
      className="print-area relative mx-auto w-full max-w-sm overflow-hidden rounded-t-[7rem] rounded-b-3xl text-[#2a1a04] shadow-2xl transition-transform duration-150"
      style={{ background: 'linear-gradient(160deg,#fff0bd 0%,#f4c04f 38%,#d99a24 68%,#f7d27a 100%)' }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(105deg, transparent calc(var(--glare, 30%) - 18%), rgb(255 255 255 / 0.55) var(--glare, 30%), transparent calc(var(--glare, 30%) + 18%))' }}
      />
      <div className="relative px-6 pb-5 pt-8 text-center">
        <Namam className="mx-auto h-10 w-10" />
        <p className="mt-2 font-display text-2xl leading-tight">{t(booking.type)}</p>
        <p className="mt-1 text-base font-semibold">
          {day(parseKey(booking.date))}, {hour(booking.hour)}
        </p>
      </div>

      <div className="relative flex items-center">
        <span className="h-8 w-4 rounded-r-full bg-bg" />
        <span className="flex-1 border-t-2 border-dashed border-[#2a1a04]/40" />
        <span className="h-8 w-4 rounded-l-full bg-bg" />
      </div>

      <div className="relative flex items-center gap-4 px-6 py-5">
        {booking.qr && (
          <button type="button" className="relative shrink-0 rounded-lg" onClick={() => setBig(true)} aria-label={t('bigQr')} title={t('bigQr')}>
            <Qr value={booking.qr} label={`QR code for pass ${booking.code}`} className="h-32 w-32 rounded-lg" />
            <span aria-hidden="true" className="absolute -bottom-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#2a1a04] text-[#ffe9ad] print:hidden">
              <Maximize2 className="h-4 w-4" />
            </span>
          </button>
        )}
        <div className="min-w-0 text-left">
          <p className="font-display text-xl tracking-wide">{booking.code}</p>
          <p className="mt-1 text-sm font-semibold">{t('pilgrimsCount', { n: booking.people.length })}</p>
          <p className="truncate text-sm">{booking.people.map((p) => p.name).join(', ')}</p>
          <p className="mt-1 text-sm font-semibold">{t('compartment', { n: booking.compartment })}</p>
          <p className="text-sm">{booking.amount ? `₹${booking.amount}` : t('free')}</p>
        </div>
      </div>
      <p className="relative bg-[#2a1a04] px-4 py-2 text-center text-xs font-medium text-[#ffe9ad]">{t('notOfficial')}</p>
    </div>
    <BigQr booking={booking} open={big} onClose={() => setBig(false)} />
    </>
  );
}
