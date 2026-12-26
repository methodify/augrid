import type { GridContext } from '../context.js';
import type { CellRange } from '../types/base.js';
import type { RangeSummary } from '../types/statusBar.js';
import type { Column } from '../columns/column.js';

/** Above this many cells the values are not walked (the UI must stay live). */
export const RANGE_CELL_LIMIT = 2_000_000;

interface NormRange<TData> {
  min: number;
  max: number;
  cols: Column<TData>[];
}

function normalize<TData>(ctx: GridContext<TData>, ranges: readonly CellRange[]): NormRange<TData>[] {
  const last = ctx.rowModel.getRowCount() - 1;
  const out: NormRange<TData>[] = [];
  for (const r of ranges) {
    const min = Math.max(0, Math.min(r.startRowIndex, r.endRowIndex));
    const max = Math.min(last, Math.max(r.startRowIndex, r.endRowIndex));
    const cols = r.colIds.map((id) => ctx.columnModel.getColumn(id)).filter((c): c is Column<TData> => !!c);
    if (max >= min && cols.length > 0) out.push({ min, max, cols });
  }
  return out;
}

/** Row at `index` if its data is here; never triggers a load. */
export function loadedRow<TData>(ctx: GridContext<TData>, index: number) {
  const m = ctx.rowModel;
  const node = m.peekRow ? m.peekRow(index) : m.getRow(index);
  return node && !node.__loading ? node : undefined;
}

export function summarizeRanges<TData>(ctx: GridContext<TData>, ranges: readonly CellRange[]): RangeSummary {
  const norm = normalize(ctx, ranges);
  const s: RangeSummary = {
    cellCount: 0, numericCount: 0, sum: null, avg: null, min: null, max: null, unloadedRows: 0, partial: false,
  };
  // Rows between consecutive boundaries are covered by the same ranges, so the
  // de-duplicated column list is computed once per band, not once per row.
  const cuts = [...new Set(norm.flatMap((r) => [r.min, r.max + 1]))].sort((a, b) => a - b);
  const bands: NormRange<TData>[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const min = cuts[i]!;
    const max = cuts[i + 1]! - 1;
    const cols = [...new Set(norm.filter((r) => r.min <= min && r.max >= max).flatMap((r) => r.cols))];
    if (cols.length === 0) continue;
    bands.push({ min, max, cols });
    s.cellCount += (max - min + 1) * cols.length;
  }
  if (s.cellCount > RANGE_CELL_LIMIT) {
    s.partial = true;
    return s;
  }
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const b of bands) {
    for (let i = b.min; i <= b.max; i++) {
      const node = loadedRow(ctx, i);
      if (!node) {
        s.unloadedRows++;
        continue;
      }
      for (const col of b.cols) {
        const v = ctx.values.getValue(node, col);
        if (typeof v !== 'number' || !Number.isFinite(v)) continue;
        s.numericCount++;
        sum += v;
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
  }
  s.partial = s.unloadedRows > 0;
  if (s.numericCount > 0) {
    s.sum = sum;
    s.avg = sum / s.numericCount;
    s.min = min;
    s.max = max;
  }
  return s;
}
