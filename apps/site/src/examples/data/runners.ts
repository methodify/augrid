import { random } from './orders';

export interface Runner {
  bib: number;
  name: string;
  club: string;
  age: number;
  /** Finish time. */
  seconds: number;
}

const FIRST = ['Abena', 'Bjarne', 'Camila', 'Dmitri', 'Eilidh', 'Farid', 'Greta', 'Hiroshi', 'Isla', 'Joaquín', 'Keiko', 'Leandro', 'Maren', 'Nikhil', 'Orla', 'Paweł'];
const LAST = ['Achterberg', 'Boateng', 'Castellanos', 'Dahl', 'Eriksen', 'Farouk', 'Galloway', 'Hayashi', 'Iyer', 'Jankowska', 'Kariuki', 'Lefèvre', 'Moreno', 'Novak'];
const CLUBS = ['Canal Runners', 'Hillside Harriers', 'Lakeside AC', 'Night Owls', 'Unattached'];

const r = random(26);
const pick = <T>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
export const runners: Runner[] = Array.from({ length: 184 }, (_, i) => ({
  bib: 101 + i,
  name: `${pick(FIRST)} ${pick(LAST)}`,
  club: pick(CLUBS),
  age: 18 + Math.floor(r() * 52),
  seconds: Math.round(8700 + (r() + r() + r()) * 3400),
}));
