import { random } from './orders';

/** Deterministic sample data: the docking stations of an invented bike-share scheme. */
export interface Station {
  id: string;
  name: string;
  district: string;
  power: 'Solar' | 'Grid';
  steward: string;
  docks: number;
  trips: number;
  fees: number;
  /** Share of the month the station was working, 0 to 1. */
  uptime: number;
  opened: Date;
  status: 'Open' | 'Repair' | 'Closed';
  note: string;
  /** Trips in each of the last ten weeks. Null where the station was offline. */
  weekly: (number | null)[];
}

const PLACES: [string, string][] = [
  ['Quay Steps', 'Harbor'],
  ['Lantern Pier', 'Harbor'],
  ['Ropewalk', 'Harbor'],
  ['Orchard Gate', 'Northfield'],
  ['Mill Bridge', 'Northfield'],
  ['Clay Pits', 'Northfield'],
  ['Observatory', 'Hilltop'],
  ['Upper Terrace', 'Hilltop'],
  ['Almond Row', 'Hilltop'],
  ['Station Square', 'Center'],
  ['Old Mint', 'Center'],
  ['Theater Lane', 'Center'],
];
const STEWARDS = ['Amara Osei', 'Ines Carvalho', 'Jun Takeda', 'Leila Haddad', 'Mateo Quispe', 'Sigrid Nyholm', 'Tomasz Wrona', 'Zoë Lambert'];
const NOTES = ['', '', '', '+2 docks requested', '-1 dock out of order', '=A1 on the paper map', 'Repaint, then reopen', '"Quiet hours" after 22:00'];

export function makeStations(count: number, seed = 12): Station[] {
  const r = random(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  return Array.from({ length: count }, (_, i) => {
    const [place, district] = PLACES[i % PLACES.length]!;
    const lap = Math.floor(i / PLACES.length);
    const base = 60 + r() * 240;
    const drift = (r() - 0.4) * 18;
    const weekly = Array.from({ length: 10 }, (_, w) => (r() < 0.03 ? null : Math.max(0, Math.round(base + drift * w + (r() - 0.5) * 50))));
    const trips = weekly.reduce<number>((sum, v) => sum + (v ?? 0), 0);
    return {
      id: `ST-${101 + i}`,
      name: lap ? `${place} ${lap + 1}` : place,
      district,
      power: r() < 0.6 ? 'Solar' : 'Grid',
      steward: pick(STEWARDS),
      docks: 8 + 2 * Math.floor(r() * 13),
      trips,
      fees: Math.round(trips * (1.6 + r()) * 100) / 100,
      uptime: Math.round((0.86 + r() * 0.14) * 1000) / 1000,
      opened: new Date(2019 + Math.floor(r() * 7), Math.floor(r() * 12), 1 + Math.floor(r() * 28)),
      status: r() < 0.75 ? 'Open' : r() < 0.7 ? 'Repair' : 'Closed',
      note: pick(NOTES),
      weekly,
    };
  });
}

export const stations = makeStations(48);
