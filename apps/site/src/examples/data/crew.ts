/** Deterministic planning data for an invented theater: crew hours per department, and booked shifts. */
import { random } from './orders';

export type Week = 'w1' | 'w2' | 'w3' | 'w4' | 'w5' | 'w6' | 'w7' | 'w8';
export const WEEKS: Week[] = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8'];

/** Planned hours for one department over an eight-week build. */
export type Department = { id: string; department: string; lead: string } & Record<Week, number | null>;

const DEPARTMENTS: [string, string, number][] = [
  ['Carpentry', 'Ngozi Adeyemi', 44],
  ['Scenic art', 'Tomás Rivera', 32],
  ['Lighting', 'Priya Raman', 28],
  ['Sound', 'Lars Holmgren', 20],
  ['Video', 'Mei-Ling Tsai', 16],
  ['Costumes', 'Amara Diallo', 40],
  ['Wigs and makeup', 'Ivana Petrović', 14],
  ['Props', 'Callum Reid', 24],
  ['Rigging', 'Leilani Kahale', 18],
  ['Automation', 'Yusuf Demir', 12],
  ['Stage management', 'Hana Suzuki', 36],
  ['Front of house', 'Odile Marchand', 10],
];

export function makeDepartments(): Department[] {
  const r = random(11);
  return DEPARTMENTS.map(([department, lead, base]) => {
    const hours = Object.fromEntries(WEEKS.map((w, i) => [w, Math.round((base * (0.7 + i * 0.08) + r() * 8) / 2) * 2])) as Record<Week, number>;
    return { id: department.toLowerCase().replace(/ /g, '-'), department, lead, ...hours };
  });
}

export interface Shift {
  id: string;
  person: string;
  role: string;
  /** Midnight UTC, so the calendar day is the same in every time zone. */
  day: Date;
  hours: number;
  confirmed: boolean;
  notes: string;
}

export const ROLES = ['Carpenter', 'Electrician', 'Dresser', 'Rigger', 'Sound operator', 'Stagehand'];

const PEOPLE = [
  'Ada Okafor', 'Bruno Castellanos', 'Chidi Eze', 'Dagny Solberg', 'Emre Yılmaz', 'Farah Haddad', 'Gwen Pritchard',
  'Hiroshi Mori', 'Inés Valdés', 'Jonas Weber', 'Kavita Menon', 'Liam O’Dowd', 'Maren Tveit', 'Nikhil Bose',
  'Oksana Lysenko', 'Paulo Teixeira', 'Rosa Mamani', 'Siosaia Fifita', 'Thandi Mokoena', 'Uma Lindqvist',
];
const NOTES = ['', '', 'Needs harness check', 'Arrives after lunch', '', 'Can cover Sunday', '', 'Shares a van with Rosa'];

export function makeShifts(count = 40): Shift[] {
  const r = random(23);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  return Array.from({ length: count }, (_, i) => ({
    id: `S${101 + i}`,
    person: PEOPLE[i % PEOPLE.length]!,
    role: pick(ROLES),
    day: new Date(Date.UTC(2026, 8, 7 + Math.floor(i / 5))),
    hours: 4 + Math.floor(r() * 9) / 2,
    confirmed: r() > 0.7,
    notes: pick(NOTES),
  }));
}

/** A shift's day as text, read in UTC to match how it is stored. */
export const formatDay = (day: unknown): string =>
  day instanceof Date ? day.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
