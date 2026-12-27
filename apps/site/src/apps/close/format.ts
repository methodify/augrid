import type { Line } from './ledger';

const whole = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
const negative = (v: number, text: string) => (v < 0 ? `(${text})` : text);

/** Accounting style: parentheses for negative amounts, a dash for nothing. */
export const money = (v: number | null): string => (v == null ? '' : Math.round(v) === 0 ? '–' : negative(v, whole.format(Math.abs(v))));
export const percent = (v: number | null): string => (v == null ? '' : Math.abs(v) < 0.0005 ? '–' : negative(v, `${(Math.abs(v) * 100).toFixed(1)}%`));
const points = (v: number): string => (Math.abs(v) < 0.0005 ? '–' : negative(v, `${(Math.abs(v) * 100).toFixed(1)} pt`));

export const amountFor = (row: Line | undefined, v: unknown): string =>
  typeof v !== 'number' ? '' : row?.kind === 'ratio' ? `${(v * 100).toFixed(1)}%` : money(v);
export const varianceFor = (row: Line | undefined, v: unknown): string =>
  typeof v !== 'number' ? '' : row?.kind === 'ratio' ? points(v) : money(v);

/** Reads 25, -25, (25), and 1,250. Returns NaN for text that is not an amount. */
export function parseAmount(text: string): number {
  const s = text.trim().replace(/[\s,€]/g, '').replace(/−/g, '-');
  if (s === '' || s === '-' || s === '–') return 0;
  const m = /^\((\d+(?:\.\d+)?)\)$/.exec(s);
  const n = m ? -Number(m[1]) : Number(s);
  return Number.isFinite(n) ? Math.round(n) + 0 : NaN;
}
