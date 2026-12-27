import { random } from './orders';

/** Invented reservoirs: the same rows on every visit. Volumes are in gigaliters. */
export interface Reservoir {
  id: string;
  name: string;
  region: string;
  river: string;
  dam: { type: string; height: number };
  capacity: number;
  stored: number;
  commissioned: Date;
  /** Volume at the end of each month, January to December. */
  months: number[];
}

const SITES: [name: string, region: string, river: string, dam: string, height: number, capacity: number, year: number][] = [
  ['Aldermoor', 'Northern Hills', 'Tarn', 'Earthfill', 41, 182, 1964],
  ['Bakoye', 'Northern Hills', 'Sefa', 'Concrete arch', 96, 640, 1978],
  ['Cairn Loch', 'Northern Hills', 'Tarn', 'Rockfill', 58, 275, 1959],
  ['Dhunapur', 'Northern Hills', 'Ilsa', 'Gravity', 72, 410, 1986],
  ['Esperanza', 'Coast', 'Río Claro', 'Earthfill', 33, 96, 1971],
  ['Fjellvatn', 'Coast', 'Skarn', 'Concrete arch', 121, 830, 1982],
  ['Granja Alta', 'Coast', 'Río Claro', 'Rockfill', 47, 148, 1993],
  ['Hinemoa', 'Coast', 'Waitoa', 'Gravity', 64, 322, 1968],
  ['Ibarra', 'Eastern Plains', 'Moro', 'Earthfill', 28, 74, 1955],
  ['Jade Valley', 'Eastern Plains', 'Moro', 'Rockfill', 52, 236, 2001],
  ['Kowhai', 'Eastern Plains', 'Lind', 'Earthfill', 36, 118, 1974],
  ['Lindqvist', 'Eastern Plains', 'Lind', 'Gravity', 81, 505, 1990],
];

const r = random(41);
export const reservoirs: Reservoir[] = SITES.map(([name, region, river, type, height, capacity, year], i) => {
  const fill = 0.55 + r() * 0.35;
  const months = Array.from({ length: 12 }, (_, m) => {
    const season = Math.cos(((m - 3) / 12) * 2 * Math.PI) * 0.14;
    return Math.round(capacity * Math.min(1, fill + season + (r() - 0.5) * 0.05));
  });
  return {
    id: `R${String(i + 1).padStart(2, '0')}`,
    name,
    region,
    river,
    dam: { type, height },
    capacity,
    stored: months[7]!,
    commissioned: new Date(year, Math.floor(r() * 12), 1 + Math.floor(r() * 28)),
    months,
  };
});
