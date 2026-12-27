const price2 = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
const sign = (v: number, text: string, plus: boolean) => (v < 0 ? `−${text}` : v > 0 && plus ? `+${text}` : text);

export const price = (v: unknown): string => (typeof v === 'number' ? sign(v, price2.format(Math.abs(v)), false) : '');
export const change = (v: unknown): string => (typeof v === 'number' ? sign(v, price2.format(Math.abs(v)), true) : '');
export const megawatts = (v: unknown): string => (typeof v !== 'number' ? '' : v === 0 ? '0' : sign(v, whole.format(Math.abs(v)), true));
export const count = (v: unknown): string => (typeof v === 'number' ? whole.format(v) : '');
export const euros = (v: unknown): string => (typeof v !== 'number' ? '' : Math.round(v) === 0 ? '0' : sign(v, whole.format(Math.abs(v)), true));

/** Reads 12, -12.5, and −12.5. Blank text is null and anything else is NaN. */
export function parseNumber(text: unknown): number | null {
  const s = String(text ?? '').trim().replace(/−/g, '-').replace(/[\s,]/g, '');
  return s === '' ? null : /^[+-]?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
