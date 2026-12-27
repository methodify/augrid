import type { GridContext } from '../context.js';
import type { CellRange } from '../types/base.js';
import type { RangeSummary, StatusBarRule } from '../types/statusBar.js';
import type { Column } from '../columns/column.js';
import type { RowNode } from '../rows/rowNode.js';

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

interface Bands<TData> {
  bands: NormRange<TData>[];
  cellCount: number;
}

/**
 * Rows between consecutive boundaries are covered by the same ranges, so the
 * de-duplicated column list is computed once per band, not once per row.
 */
function toBands<TData>(ctx: GridContext<TData>, ranges: readonly CellRange[]): Bands<TData> {
  const norm = normalize(ctx, ranges);
  const cuts = [...new Set(norm.flatMap((r) => [r.min, r.max + 1]))].sort((a, b) => a - b);
  const bands: NormRange<TData>[] = [];
  let cellCount = 0;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const min = cuts[i]!;
    const max = cuts[i + 1]! - 1;
    const cols = [...new Set(norm.filter((r) => r.min <= min && r.max >= max).flatMap((r) => r.cols))];
    if (cols.length === 0) continue;
    bands.push({ min, max, cols });
    cellCount += (max - min + 1) * cols.length;
  }
  return { bands, cellCount };
}

/** Visit the loaded cells that hold a finite number. Returns how many rows aren't loaded. */
function walkNumbers<TData>(
  ctx: GridContext<TData>,
  bands: readonly NormRange<TData>[],
  visit: (value: number, node: RowNode<TData>, col: Column<TData>) => void,
): number {
  let unloaded = 0;
  for (const b of bands) {
    for (let i = b.min; i <= b.max; i++) {
      const node = loadedRow(ctx, i);
      if (!node) {
        unloaded++;
        continue;
      }
      for (const col of b.cols) {
        const v = ctx.values.getValue(node, col);
        if (typeof v === 'number' && Number.isFinite(v)) visit(v, node, col);
      }
    }
  }
  return unloaded;
}

/** The loaded rows the ranges cover, each once, in display order. */
export function rowsInRanges<TData>(ctx: GridContext<TData>, ranges: readonly CellRange[]): RowNode<TData>[] {
  const { bands, cellCount } = toBands(ctx, ranges);
  const out: RowNode<TData>[] = [];
  if (cellCount > RANGE_CELL_LIMIT) return out;
  for (const b of bands) {
    for (let i = b.min; i <= b.max; i++) {
      const node = loadedRow(ctx, i);
      if (node) out.push(node);
    }
  }
  return out;
}

export function summarizeRanges<TData>(ctx: GridContext<TData>, ranges: readonly CellRange[]): RangeSummary {
  const { bands, cellCount } = toBands(ctx, ranges);
  const s: RangeSummary = {
    cellCount, numericCount: 0, sum: null, avg: null, min: null, max: null, unloadedRows: 0, partial: false,
  };
  if (s.cellCount > RANGE_CELL_LIMIT) {
    s.partial = true;
    return s;
  }
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  s.unloadedRows = walkNumbers(ctx, bands, (v) => {
    s.numericCount++;
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  });
  s.partial = s.unloadedRows > 0;
  if (s.numericCount > 0) {
    s.sum = sum;
    s.avg = sum / s.numericCount;
    s.min = min;
    s.max = max;
  }
  return s;
}

/** What one `aggregateFor` rule makes of the cells that follow it. */
export interface RuleFigure<TData> {
  rule: StatusBarRule<TData>;
  value: number | null;
  /** Rows with a cell under this rule. */
  nodes: Set<RowNode<TData>>;
  /** First cell under this rule: its column formats the figure. */
  first: { node: RowNode<TData>; col: Column<TData> };
}

/** Aggregate each cell under the rule the host gives it, in the order the rules first appear. */
export function summarizeByRule<TData>(
  ctx: GridContext<TData>,
  ranges: readonly CellRange[],
  ruleFor: (node: RowNode<TData>, col: Column<TData>) => StatusBarRule<TData>,
): RuleFigure<TData>[] {
  const { bands, cellCount } = toBands(ctx, ranges);
  if (cellCount > RANGE_CELL_LIMIT) return [];
  interface Running extends RuleFigure<TData> {
    n: number;
    cells: { node: RowNode<TData>; colId: string; value: number }[];
  }
  const byRule = new Map<StatusBarRule<TData>, Running>();
  walkNumbers(ctx, bands, (v, node, col) => {
    const rule = ruleFor(node, col);
    let f = byRule.get(rule);
    if (!f) byRule.set(rule, (f = { rule, value: null, nodes: new Set(), first: { node, col }, n: 0, cells: [] }));
    f.nodes.add(node);
    f.n++;
    if (typeof rule === 'object') {
      f.cells.push({ node, colId: col.colId, value: v });
      return;
    }
    const so = f.value;
    if (rule === 'none') return;
    if (so === null || rule === 'last') f.value = v;
    else if (rule === 'sum' || rule === 'avg') f.value = so + v;
    else if (rule === 'min') f.value = Math.min(so, v);
    else if (rule === 'max') f.value = Math.max(so, v);
  });
  for (const f of byRule.values()) {
    if (typeof f.rule === 'object') f.value = f.rule.compute(f.cells);
    else if (f.rule === 'avg' && f.value !== null) f.value /= f.n;
  }
  return [...byRule.values()];
}
