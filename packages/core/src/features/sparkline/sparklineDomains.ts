import type { GridContext } from '../../context.js';
import type { RowNode } from '../../rows/rowNode.js';
import { deltaChange, mergeExtents, seriesExtent, toSeries, type Extent } from './sparkline.js';

/**
 * Column-wide Y extents for `domain: 'shared'` — the scale that makes rows
 * comparable to each other.
 *
 * Computed lazily on first request and cached until the model changes, so a
 * column that never asks for it costs nothing. This is why 'shared' is opt-in:
 * it is one pass over every row's series per data update, which we will not
 * impose on columns that only want shape.
 */
export class SparklineDomains<TData = unknown> {
  private cache = new Map<string, Extent | null>();
  private unsubscribe: (() => void) | null = null;
  revision = 0;

  constructor(private ctx: GridContext<TData>) {
    const invalidate = (): void => {
      this.cache.clear();
      this.revision++;
    };
    ctx.events.addEventListener('modelUpdated', invalidate);
    this.unsubscribe = () => ctx.events.removeEventListener('modelUpdated', invalidate);
  }

  get(colId: string): Extent | null {
    const cached = this.cache.get(colId);
    if (cached !== undefined) return cached;
    const extent = this.compute(colId);
    this.cache.set(colId, extent);
    return extent;
  }

  /**
   * Extent shared within `node`'s row group (domain: 'group'): SKUs under one
   * style compare to each other; styles don't. Falls back to the column-wide
   * extent when the grid isn't grouped. Cached per (colId, group) until the
   * model changes.
   */
  getForGroup(colId: string, node: RowNode<TData>): Extent | null {
    // Nearest group ancestor; a group row scales with its own subtree.
    const group = node.group ? node : (node.parent as RowNode<TData> | null);
    if (!group || group.level < 0 || !group.group) return this.get(colId);
    const key = `${colId}${group.id}`;
    const cached = this.cache.get(key);
    if (cached !== undefined) return cached;

    const column = this.ctx.columnModel.getColumn(colId);
    if (!column) return null;
    const extents: Extent[] = [];
    const visit = (n: RowNode<TData>): void => {
      if (n.data !== undefined) {
        const series = toSeries(this.ctx.values.getValue(n, column));
        const extent = seriesExtent(
          series.lows || series.highs
            ? [...series.values, ...(series.lows ?? []), ...(series.highs ?? [])]
            : series.values,
        );
        if (extent) extents.push(extent);
      }
      for (const child of n.childrenAfterFilter ?? []) visit(child);
    };
    visit(group);
    const extent = mergeExtents(extents);
    this.cache.set(key, extent);
    return extent;
  }

  private compute(colId: string): Extent | null {
    const column = this.ctx.columnModel.getColumn(colId);
    if (!column) return null;
    const spark = column.getColDef().sparkline;
    const type = spark?.type ?? 'line';
    const extents: Extent[] = [];

    const visit = (node: RowNode<TData>): void => {
      const raw = this.ctx.values.getValue(node, column);

      // Scalar marks hold a single number, not a series. Their whole point is
      // cross-row comparison, so the column extent is what gives them meaning.
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        if (type === 'delta') {
          // Delta compares CHANGES, so the scale must span changes, not raw
          // values — otherwise every bar reads against the wrong magnitude.
          const baseline =
            typeof spark?.baseline === 'function'
              ? spark.baseline({ value: raw, data: node.data, colId })
              : spark?.baseline;
          const change = deltaChange(
            raw,
            typeof baseline === 'number' && Number.isFinite(baseline) ? baseline : null,
            spark?.deltaAsPercent,
          );
          if (change === null) return;
          const mag = Math.abs(change);
          extents.push({ min: -mag, max: mag });
        } else {
          // Include zero so bars share a common origin across the column.
          extents.push({ min: Math.min(0, raw), max: Math.max(0, raw) });
        }
        return;
      }

      const series = toSeries(raw);
      const extent = seriesExtent(
        series.lows || series.highs
          ? [...series.values, ...(series.lows ?? []), ...(series.highs ?? [])]
          : series.values,
      );
      if (extent) extents.push(extent);
    };
    // Prefer the filtered view: the scale should describe what is on screen,
    // not rows the user has filtered away.
    const walk = this.ctx.rowModel.forEachNodeAfterFilter ?? this.ctx.rowModel.forEachNode;
    walk.call(this.ctx.rowModel, visit);
    return mergeExtents(extents);
  }

  destroy(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.cache.clear();
  }
}
