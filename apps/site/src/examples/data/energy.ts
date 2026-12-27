/** Small renewable energy sites: 30 days of output each. Deterministic, so text can refer to the rows. */
import { random } from './orders';

export interface Site {
  id: string;
  name: string;
  kind: 'Wind' | 'Solar' | 'Hydro';
  /** MWh generated on each of the last 30 days. */
  daily: number[];
  /** Forecast for the next 14 days, with the range it is expected to stay in. */
  forecast: { y: number; low: number; high: number }[];
  /** Actual minus forecast, MWh, on each of the last 14 days. */
  miss: number[];
  /** Totals for the 30 days, in MWh. */
  total: number;
  plan: number;
  lastYear: number;
}

// name, kind, typical MWh a day, change over the month, day-to-day swing, share of plan met, change on last year
const SITES: [string, Site['kind'], number, number, number, number, number][] = [
  ['Hollow Ridge', 'Wind', 412, 0.35, 0.22, 1.08, 0.12],
  ['Anvil Point', 'Wind', 365, -0.3, 0.2, 0.83, -0.16],
  ['Thistle Moor', 'Wind', 228, 0.05, 0.28, 0.97, 0.03],
  ['Saffron Plain', 'Solar', 96, 0.4, 0.1, 1.14, 0.24],
  ['Cinder Flats', 'Solar', 74, -0.25, 0.12, 0.71, -0.09],
  ['Quill Mesa', 'Solar', 41, 0.3, 0.14, 1.02, 0.06],
  ['Otter Weir', 'Hydro', 58, -0.45, 0.05, 0.78, -0.21],
  ['Lantern Falls', 'Hydro', 33, 0.1, 0.05, 1.0, 0.01],
];

const r = random(41);
export const sites: Site[] = SITES.map(([name, kind, base, trend, swing, met, yoy], i) => {
  const daily = Array.from({ length: 30 }, (_, d) =>
    Math.round(base * (1 + trend * (d / 29 - 0.5) + swing * (r() + r() - 1))),
  );
  const total = daily.reduce((sum, v) => sum + v, 0);
  const last = daily[29]!;
  return {
    id: `site-${i + 1}`,
    name,
    kind,
    daily,
    forecast: Array.from({ length: 14 }, (_, d) => {
      const y = last * (1 + (trend / 29) * d + swing * 0.4 * (r() - 0.5));
      const spread = last * swing * 0.25 * Math.sqrt(d + 1);
      return { y: Math.round(y), low: Math.round(y - spread), high: Math.round(y + spread) };
    }),
    miss: Array.from({ length: 14 }, () => Math.round(base * swing * (r() - 0.5 + (met - 0.95) * 0.9))),
    total,
    plan: Math.round(total / met),
    lastYear: Math.round(total / (1 + yoy)),
  };
});
