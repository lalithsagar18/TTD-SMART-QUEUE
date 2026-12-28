import type { DB } from './types';
import { DEFAULT_SETTINGS, SLOT_HOURS, addDays, dateKey } from './sim';

export const DEMO_PILGRIM = { id: '9000000001', name: 'Lakshmi' };

/** Made-up starting data so every screen has something to show. */
export function seed(): DB {
  const now = Date.now();
  const today = new Date();
  const nextSlot = SLOT_HOURS.find((h) => h > today.getHours() + 1);
  const date = dateKey(nextSlot ? today : addDays(today, 1));
  const hour = nextSlot ?? 6;
  const min = 60_000;

  return {
    users: [DEMO_PILGRIM],
    bookings: [
      {
        id: 'b-demo',
        code: 'TTD-7QK4MD',
        owner: DEMO_PILGRIM.id,
        type: 'ssd',
        date,
        hour,
        people: [
          { name: 'Lakshmi', age: 46, gender: 'F' },
          { name: 'Venkatesh', age: 49, gender: 'M' },
          { name: 'Anika', age: 12, gender: 'F' },
        ],
        amount: 0,
        status: 'booked',
        createdAt: now - 3 * 24 * 60 * min,
        compartment: 14,
      },
    ],
    alerts: [
      { id: 'a1', level: 'warning', title: 'Compartment 7 is close to full', zone: 'complex', createdAt: now - 6 * min, status: 'open', source: 'system' },
      { id: 'a2', level: 'critical', title: 'Wheelchair needed for an elderly pilgrim', zone: 'lines', createdAt: now - 2 * min, status: 'open', source: 'staff' },
      { id: 'a3', level: 'info', title: 'Drinking water point needs a refill', zone: 'gate', createdAt: now - 21 * min, status: 'handling', source: 'staff', assignee: 'Suresh' },
    ],
    announcements: [
      { id: 'n1', text: 'Free water and buttermilk are available in every compartment.', createdAt: now - 12 * min },
      { id: 'n2', text: 'Please wear traditional dress for Special Entry Darshan.', createdAt: now - 58 * min },
    ],
    scans: [],
    family: [
      { id: 'm1', owner: DEMO_PILGRIM.id, name: 'Venkatesh', relation: 'Husband', zone: 'complex', missing: false },
      { id: 'm2', owner: DEMO_PILGRIM.id, name: 'Anika', relation: 'Daughter', zone: 'complex', missing: false },
      { id: 'm3', owner: DEMO_PILGRIM.id, name: 'Sarojamma', relation: 'Grandmother', zone: 'annaprasadam', missing: false },
    ],
    staff: [
      { id: 's1', name: 'Ravi', duty: 'Gate verification', zone: 'gate', onDuty: true },
      { id: 's2', name: 'Padma', duty: 'Compartment care', zone: 'complex', onDuty: true },
      { id: 's3', name: 'Suresh', duty: 'Water and food', zone: 'gate', onDuty: true },
      { id: 's4', name: 'Dr. Meena', duty: 'Medical', zone: 'medical', onDuty: true },
      { id: 's5', name: 'Imran', duty: 'Queue lines', zone: 'lines', onDuty: true },
      { id: 's6', name: 'Gowri', duty: 'Help desk', zone: 'busstand', onDuty: true },
      { id: 's7', name: 'Harish', duty: 'Security', zone: 'security', onDuty: true },
      { id: 's8', name: 'Kavitha', duty: 'Laddu counters', zone: 'laddu', onDuty: false },
    ],
    feedback: [
      { id: 'f1', owner: 'x', rating: 5, tags: ['Short wait'], comment: 'Darshan was smooth and the volunteers were kind.', createdAt: now - 26 * 60 * min },
      { id: 'f2', owner: 'y', rating: 3, tags: ['Drinking water'], comment: 'Waiting was fine but the water point was crowded.', createdAt: now - 50 * 60 * min },
      { id: 'f3', owner: 'z', rating: 4, tags: ['Clean compartments'], comment: 'Compartments were clean.', createdAt: now - 74 * 60 * min },
    ],
    settings: DEFAULT_SETTINGS,
  };
}
