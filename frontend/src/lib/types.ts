export type Role = 'pilgrim' | 'staff' | 'admin';
export type Lang = 'en' | 'te' | 'hi';
export type DarshanType = 'ssd' | 'special' | 'divya' | 'priority';
export type BookingStatus = 'booked' | 'checkedIn' | 'completed' | 'cancelled' | 'expired';

export interface Session {
  role: Role;
  name: string;
  /** an opaque id for pilgrims, the staff id otherwise */
  id: string;
  /** a pilgrim's own number; never sent to anyone else */
  mobile?: string;
  /** set for pilgrims who continued with Google; their address is sent to no one else */
  google?: boolean;
  email?: string;
  /** Google's photo of them, kept in this browser only */
  picture?: string;
  token: string;
}

export interface Person {
  name: string;
  age: number;
  gender: 'F' | 'M' | 'O';
}

export interface Booking {
  id: string;
  code: string;
  owner: string;
  type: DarshanType;
  date: string; // YYYY-MM-DD, India time
  hour: number; // 0-23
  people: Person[];
  amount: number;
  status: BookingStatus;
  createdAt: number;
  compartment: number;
  /** what the QR code holds, signed by the server. Only sent to whoever may show the pass */
  qr?: string;
  journeyStart?: number;
  journeySpeed?: number; // 1 = real time, 90 = demo
}

export type ZoneId =
  | 'gate'
  | 'security'
  | 'complex'
  | 'lines'
  | 'mahadwaram'
  | 'temple'
  | 'laddu'
  | 'annaprasadam'
  | 'medical'
  | 'tonsure'
  | 'pushkarini'
  | 'footpath'
  | 'busstand';

export interface Alert {
  id: string;
  level: 'info' | 'warning' | 'critical';
  title: string;
  zone: ZoneId;
  createdAt: number;
  status: 'open' | 'handling' | 'resolved';
  source: 'system' | 'pilgrim' | 'staff';
  assignee?: string;
  /** set on alerts the system words, so they can be shown in the reader's language */
  code?: string;
  subject?: string;
}

export interface Announcement {
  id: string;
  text: string;
  createdAt: number;
  preset?: string;
  te?: string;
  hi?: string;
}

export interface ScanLog {
  id: string;
  code: string;
  at: number;
  ok: boolean;
  note: string;
  gate: string;
  reason?: string | null;
  params?: Record<string, string | number | boolean>;
}

export interface Member {
  id: string;
  owner: string;
  name: string;
  relation: string;
  zone: ZoneId;
  missing: boolean;
  /** the private part of this person's check-in link */
  link: string;
  seenAt?: number;
}

export interface StaffMember {
  id: string;
  name: string;
  duty: string;
  zone: ZoneId;
  onDuty: boolean;
}

export interface Feedback {
  id: string;
  owner: string;
  rating: number;
  tags: string[];
  comment: string;
  createdAt: number;
}

export interface AuditEntry {
  id: string;
  at: number;
  actor: string;
  action: string;
  detail: string;
}

/** What the control room can set. */
export interface Tunable {
  gatesOpen: number;
  throughput: number; // pilgrims through darshan per hour
  arrivals: number; // pilgrims arriving per hour
  festival: boolean;
  shares: Record<DarshanType, number>; // percent of darshan capacity
}

export interface Settings extends Tunable {
  /** add a made-up crowd on top of the pilgrims actually counted */
  demoCrowd: boolean;
  /** counted by the server from bookings and gate scans */
  real: { compartments: number[]; admittedToday: number; completedToday: number; admittedLastHour: number };
}

export interface DB {
  bookings: Booking[];
  alerts: Alert[];
  announcements: Announcement[];
  scans: ScanLog[];
  family: Member[];
  staff: StaffMember[];
  feedback: Feedback[];
  audit: AuditEntry[];
  settings: Settings;
  /** how many bookings there are in all; the control room only holds the newest */
  bookingsTotal?: number;
}

export interface Prefs {
  lang: Lang;
  theme: 'night' | 'day';
  elder: boolean;
  sound: boolean;
  speak: boolean;
}
