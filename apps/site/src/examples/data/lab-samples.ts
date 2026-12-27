import { random } from './orders';

/** Water samples waiting in a laboratory: the same rows on every visit. */
export interface LabSample {
  id: string;
  site: { name: string; region: string };
  test: string;
  /** Measured value, or null while the test runs. */
  result: number | null;
  limit: number;
  unit: string;
  taken: Date;
  analyst: string;
}

const SITES: LabSample['site'][] = [
  { name: 'Mill Weir', region: 'Upper valley' },
  { name: 'Ash Ford', region: 'Upper valley' },
  { name: 'Long Reach', region: 'Lowlands' },
  { name: 'Sluice 4', region: 'Lowlands' },
  { name: 'Harbor Mouth', region: 'Estuary' },
];
const TESTS: [string, number, string][] = [
  ['Nitrate', 50, 'mg/L'],
  ['Lead', 10, 'µg/L'],
  ['Turbidity', 4, 'NTU'],
  ['Chloride', 250, 'mg/L'],
];
const ANALYSTS = ['Ines Okafor', 'Marek Dvořák', 'Priya Nair', 'Tomás Rivera', 'Leilani Kahale'];

export function makeLabSamples(count: number, seed = 31): LabSample[] {
  const r = random(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  return Array.from({ length: count }, (_, i) => {
    const [test, limit, unit] = pick(TESTS);
    return {
      id: `S-${501 + i}`,
      site: pick(SITES),
      test,
      result: r() < 0.15 ? null : Math.round(limit * (0.2 + r()) * 10) / 10,
      limit,
      unit,
      taken: new Date(2026, 8, 1 + Math.floor(i / 6)),
      analyst: pick(ANALYSTS),
    };
  });
}

export const labSamples = makeLabSamples(120);
