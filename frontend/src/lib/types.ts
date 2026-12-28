export type Role = 'pilgrim' | 'staff' | 'admin';
export type Lang = 'en' | 'te' | 'hi';
export type DarshanType = 'ssd' | 'special' | 'divya' | 'priority';
export type BookingStatus = 'booked' | 'checkedIn' | 'completed' | 'cancelled' | 'expired';

export interface Session {
  role: Role;
  name: string;
  /** mobile number for pilgrims, staff id otherwise */
  id: string;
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
  /** what the QR code holds: the pass code and the server's signature */
  qr: string;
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
}

export interface Announcement {
  id: string;
  text: string;
  createdAt: number;
}

export interface ScanLog {
  id: string;
  code: string;
  at: number;
  ok: boolean;
  note: string;
  gate: string;
}

export interface Member {
  id: string;
  owner: string;
  name: string;
  relation: string;
  zone: ZoneId;
  missing: boolean;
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
}

export interface Prefs {
  lang: Lang;
  theme: 'night' | 'day';
  elder: boolean;
  sound: boolean;
  speak: boolean;
}
