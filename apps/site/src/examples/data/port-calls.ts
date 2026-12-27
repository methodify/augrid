import { random } from './orders';

/** Ships calling at a harbor: the same rows on every visit. */
export interface PortCall {
  id: string;
  vessel: string;
  terminal: string;
  cargo: string;
  tonnes: number;
  /** Tonnes moved in each of the last ten shifts. */
  shifts: number[];
  arrives: Date;
  /** Hours behind the plan. 0 is on time. */
  delay: number;
  status: 'Due' | 'Alongside' | 'Working' | 'Sailed';
}

const FIRST = ['Astrid', 'Bela', 'Corvo', 'Djembe', 'Estrela', 'Fenja', 'Gannet', 'Halcyon', 'Isla', 'Jade', 'Kestrel', 'Lumen'];
const SECOND = ['Dawn', 'Maris', 'Pioneer', 'Reyes', 'Tide', 'Venture', 'Strand', 'Okoro'];
const TERMINALS: [string, string[]][] = [
  ['North Quay', ['Containers', 'Vehicles']],
  ['Grain Dock', ['Wheat', 'Barley', 'Soy']],
  ['River Berths', ['Timber', 'Steel coil', 'Paper']],
  ['Outer Mole', ['Aggregate', 'Salt']],
];
const STATUS: PortCall['status'][] = ['Due', 'Alongside', 'Working', 'Sailed'];

export function makePortCalls(count: number, seed = 12): PortCall[] {
  const r = random(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  return Array.from({ length: count }, (_, i) => {
    const [terminal, cargoes] = pick(TERMINALS);
    const base = 200 + r() * 700;
    const trend = (r() - 0.45) * 70;
    const shifts = Array.from({ length: 10 }, (_, s) => Math.max(40, Math.round(base + trend * s + (r() - 0.5) * 240)));
    return {
      id: `PC-${1001 + i}`,
      vessel: `${pick(FIRST)} ${pick(SECOND)}`,
      terminal,
      cargo: pick(cargoes),
      tonnes: shifts.reduce((sum, t) => sum + t, 0),
      shifts,
      arrives: new Date(2026, 4, 1 + Math.floor(i / 9), Math.floor(r() * 24)),
      delay: r() < 0.6 ? 0 : 1 + Math.floor(r() * 14),
      status: pick(STATUS),
    };
  });
}

export const portCalls = makePortCalls(240);
