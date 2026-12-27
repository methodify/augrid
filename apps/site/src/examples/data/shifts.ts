import { random } from './orders';

/** Hours planned for one person in one week. */
export interface Shift {
  id: string;
  ward: string;
  role: string;
  person: string;
  week: string;
  hours: number;
  /** Pay for those hours. */
  cost: number;
}

const STAFF: [string, string, string[]][] = [
  ['Cardiology', 'Nurse', ['Beatriz Lobo', 'Declan Roche', 'Yuki Arai']],
  ['Cardiology', 'Doctor', ['Samira Aziz', 'Viktor Hales']],
  ['Children', 'Nurse', ['Chidi Eze', 'Lotte Visser', 'Ruth Tamm']],
  ['Children', 'Doctor', ['Nadia Petrova']],
  ['Emergency', 'Nurse', ['Hugo Marchetti', 'Leila Nazari', 'Owen Pritchard', 'Zanele Dube']],
  ['Emergency', 'Doctor', ['Arjun Mehta', 'Freya Holm']],
];
const RATE: Record<string, number> = { Nurse: 34, Doctor: 72 };

const r = random(12);
export const shifts: Shift[] = STAFF.flatMap(([ward, role, people]) =>
  people.flatMap((person) =>
    ['Week 40', 'Week 41', 'Week 42'].map((week) => {
      const hours = 24 + 4 * Math.floor(r() * 5);
      return { id: `${person} ${week}`, ward, role, person, week, hours, cost: hours * RATE[role]! };
    }),
  ),
);

/** Pretend server: divides the new total in proportion to the old hours, and returns the changed rows. */
export async function savePlan(rows: Shift[], total: number): Promise<Shift[]> {
  await new Promise((done) => setTimeout(done, 700));
  const before = rows.reduce((n, s) => n + s.hours, 0);
  let left = total;
  return rows.map((s, i) => {
    const share = before ? s.hours / before : 1 / rows.length;
    const hours = i === rows.length - 1 ? left : Math.round(total * share);
    left -= hours;
    return { ...s, hours, cost: hours * RATE[s.role]! };
  });
}
