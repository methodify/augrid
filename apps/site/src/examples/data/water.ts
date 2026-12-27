/** Nitrate results from river sampling points, one lab result a month. The limit is 10 mg/L. */
import { random } from './orders';

export const LIMIT = 10;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'] as const;
export type Month = (typeof MONTHS)[number];

export interface Result {
  /** mg/L. Null when nobody took a sample. */
  value: number | null;
  signedOff: boolean;
  corrected?: boolean;
  note?: string;
}
export type SamplingPoint = { id: string; name: string } & Record<Month, Result>;

const POINTS: [string, number][] = [
  ['Mill Bridge', 6.1],
  ['Heron Landing', 4.2],
  ['Abbey Weir', 8.6],
  ['Tanner’s Ford', 9.4],
  ['Lower Meadow', 3.5],
  ['Quarry Outfall', 11.2],
  ['Willow Reach', 5.3],
  ['Saltmarsh Gate', 7.4],
];
const NOTES: Record<string, string> = {
  'p2-Mar': 'Bottle arrived warm. Resampled the next day.',
  'p4-May': 'Heavy rain in the two days before sampling.',
  'p6-Jul': 'Site operator informed.',
  'p8-Feb': 'Sampled 200 m downstream. The gate was closed.',
};
const MISSED = new Set(['p1-Apr', 'p5-Jan', 'p5-Feb', 'p7-Jun', 'p8-Aug']);
const CORRECTED = new Set(['p1-Feb', 'p3-Apr', 'p4-May', 'p6-Mar', 'p7-Aug']);

const r = random(12);
export const points = POINTS.map(([name, base], i) => {
  const id = `p${i + 1}`;
  const results = MONTHS.map((m, c): [Month, Result] => {
    const key = `${id}-${m}`;
    const value = Math.round((base + (r() - 0.45) * 2.6) * 10) / 10;
    return [
      m,
      {
        value: MISSED.has(key) ? null : value,
        signedOff: c < 6,
        corrected: CORRECTED.has(key),
        note: NOTES[key],
      },
    ];
  });
  return { id, name, ...Object.fromEntries(results) } as SamplingPoint;
});
