/**
 * "Time to leave" reminders. While the app is open it tells the pilgrim itself; for a closed app the
 * calendar file carries an alarm, which every phone's calendar rings without any server.
 */
import { useEffect } from 'react';
import { toast } from '../components/ui';
import { nextBooking } from './assistant';
import { chime } from './audio';
import { formatTime, translate } from './i18n';
import { reportTime, slotTime } from './sim';
import { prefs, useDB, useNow, useSession } from './store';
import type { Booking } from './types';

const DONE = 'ttdsq.reminded';

/** Half an hour before the time to reach the gate. */
export const leaveTime = (b: Booking) => new Date(reportTime(b).getTime() - 30 * 60_000);

function reminded(): string[] {
  try {
    return JSON.parse(localStorage.getItem(DONE) ?? '[]');
  } catch {
    return [];
  }
}

/** A phone notification, when the pilgrim has allowed them. */
function notify(text: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  void (async () => {
    try {
      const worker = await navigator.serviceWorker?.getRegistration();
      if (worker) await worker.showNotification('TTD Smart Queue', { body: text, tag: 'leave', icon: '/icons/icon-192.png' });
      else new Notification('TTD Smart Queue', { body: text, tag: 'leave' });
    } catch {
      /* the message on screen is enough */
    }
  })();
}

/** Mounted once on the pilgrim screens: speaks up when it is time to set off. */
export function useLeaveReminder() {
  const me = useSession();
  useDB((d) => d.bookings);
  const now = useNow(15_000);
  const booking = me ? nextBooking(me.id) : undefined;
  useEffect(() => {
    if (!booking || booking.status !== 'booked') return;
    // a slot lasts two hours, so a late opening of the app still says to go
    if (now < leaveTime(booking).getTime() || now > slotTime(booking).getTime() + 2 * 3600_000) return;
    const done = reminded();
    if (done.includes(booking.id)) return;
    try {
      localStorage.setItem(DONE, JSON.stringify([...done.slice(-20), booking.id]));
    } catch {
      /* private mode: it may be said again after a reload */
    }
    const lang = prefs.get().lang;
    const text = now < reportTime(booking).getTime() ? translate(lang, 'timeToLeave', { t: formatTime(lang, reportTime(booking)) }) : translate(lang, 'goNow');
    toast(text, 'info');
    chime(true);
    notify(text);
  }, [booking?.id, booking?.status, now]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Temple time is Indian Standard Time, whatever the phone is set to. */
function utcStamp(local: Date, hour: number, minute: number) {
  const ist = Date.UTC(local.getFullYear(), local.getMonth(), local.getDate(), hour, minute) - 330 * 60_000;
  return new Date(ist).toISOString().replace(/[-:]|\.\d{3}/g, '');
}

const escape = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

/** Saves a calendar event that rings half an hour before the pilgrim has to reach the gate. */
export function addToCalendar(booking: Booking, title: string, body: string, alarm: string) {
  const [y, m, d] = booking.date.split('-').map(Number);
  const day = new Date(y, m - 1, d);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TTD Smart Queue//Concept demo//EN',
    'BEGIN:VEVENT',
    `UID:${booking.id}@ttd-smart-queue`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${utcStamp(day, booking.hour, -30)}`,
    `DTEND:${utcStamp(day, booking.hour, 0)}`,
    `SUMMARY:${escape(title)}`,
    `DESCRIPTION:${escape(body)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escape(alarm)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `darshan-${booking.code}.ics`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
