import type { PinnedPosition, SortDirection } from './base.js';
import type { AggFunc, ColDef } from './colDef.js';

/** Public view of a live column. */
export interface IColumn<TData = unknown> {
  /** Return the column id. */
  getColId(): string;
  /** Return the resolved definition, with `defaultColDef` and column types merged in. */
  getColDef(): ColDef<TData>;
  /** Return the rendered width in px, after flex resolution. */
  getActualWidth(): number;
  /**
   * Return whether the column is set to visible. A visible column that rows are grouped by is still
   * not displayed.
   */
  isVisible(): boolean;
  /** Return the edge the column is pinned to, or `null`. */
  getPinned(): PinnedPosition;
  /** Return the sort direction, or `null` when unsorted. */
  getSort(): SortDirection;
  /** Return the priority among sorted columns, or `null`. */
  getSortIndex(): number | null;
  /** Return whether rows are grouped by this column. */
  isRowGroupActive(): boolean;
  /** Return whether this is a pivot column. */
  isPivotActive(): boolean;
  /** Return the aggregation function or its name, or `null` when there is none. */
  getAggFunc(): string | AggFunc<TData> | null | undefined;
  /**
   * Return the left offset in px within the column's region: left-pinned, center, or right-pinned.
   */
  getLeft(): number;
  /** Return whether pivoting generated this column. */
  isSecondary(): boolean;
  /** Return `headerName`, or a label derived from `field`, or the column id. */
  getHeaderName(): string;
}
