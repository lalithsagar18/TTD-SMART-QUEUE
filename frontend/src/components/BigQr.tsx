import { useEffect } from 'react';
import { useT } from '../lib/i18n';
import type { Booking } from '../lib/types';
import { Qr } from './GoldPass';
import { Dialog } from './ui';

/** The pass QR as large as the phone allows, with the screen kept awake, so the gate reads it at once. */
export function BigQr({ booking, open, onClose }: { booking: Booking; open: boolean; onClose: () => void }) {
  const { t } = useT();

  useEffect(() => {
    if (!open || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let closed = false;
    navigator.wakeLock
      .request('screen')
      .then((granted) => (closed ? void granted.release() : void (lock = granted)))
      .catch(() => {});
    return () => {
      closed = true;
      void lock?.release().catch(() => {});
    };
  }, [open]);

  if (!booking.qr) return null;
  return (
    <Dialog open={open} onClose={onClose} title={t('bigQr')}>
      <div className="mx-auto w-full max-w-[20rem] rounded-2xl bg-white p-3">
        <Qr value={booking.qr} label={`QR code for pass ${booking.code}`} className="block h-auto w-full" />
      </div>
      <p className="mt-4 text-center font-display text-3xl tracking-wide">{booking.code}</p>
      <p className="mt-1 text-center text-sm text-muted">{t('brightness')}</p>
    </Dialog>
  );
}
