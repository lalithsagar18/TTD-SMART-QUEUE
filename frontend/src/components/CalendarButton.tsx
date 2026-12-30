import { CalendarPlus } from 'lucide-react';
import { useT } from '../lib/i18n';
import { addToCalendar } from '../lib/reminders';
import { reportTime } from '../lib/sim';
import type { Booking } from '../lib/types';

export function CalendarButton({ booking, className = 'btn-line' }: { booking: Booking; className?: string }) {
  const { t, time } = useT();
  return (
    <button
      type="button"
      className={className}
      onClick={() =>
        addToCalendar(booking, t('icsTitle', { code: booking.code }), t('icsBody'), t('timeToLeave', { t: time(reportTime(booking)) }))
      }
    >
      <CalendarPlus className="h-4 w-4" />
      {t('addCalendar')}
    </button>
  );
}
