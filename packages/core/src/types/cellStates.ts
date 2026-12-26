import type { BaseParams, ColDef } from './colDef.js';
import type { IColumn } from './column.js';

/**
 * How one named cell state looks. Colors are any CSS color, including
 * `var(...)`. `true` for a decoration means "use the theme variable".
 */
export interface CellStateDef {
  /**
   * Mark drawn in the cell's mark gutter (`--au-cell-mark-gutter`, default 0):
   * SVG path data on a 16×16 grid, a full `<svg>` string, or a CSS image
   * (`url(...)`). Drawn as a mask, so `markColor` paints it.
   */
  mark?: string;
  /** Default `var(--au-cell-mark-color)`, then the text color. */
  markColor?: string;
  /** Accessible name for the mark. */
  label?: string;
  /** Text color. */
  foreground?: string;
  /** Cell ground, painted over the column ground and under row/range tints. */
  ground?: string;
  /** Diagonal hatch over the ground (`--au-cell-hatch-color`). */
  hatch?: boolean | string;
  /** Rule along the foot, inside the cell (`--au-cell-underline-color` / `-width`). */
  underline?: boolean | string;
  /** Triangle in the top-right corner (`--au-cell-flag-color` / `-size`). */
  flag?: boolean | string;
}

/**
 * Cell states by name. KEY ORDER IS PRIORITY: when a cell has several states,
 * the first listed state that defines a property wins it. Every state stays
 * on the element in `data-au-state`, including names not listed here.
 */
export type CellStateDefs = Record<string, CellStateDef>;

export type PendingDirection = 'up' | 'down' | 'same' | 'unknown';

/** One previewed cell (see `api.setPendingValues`). */
export interface PendingValue {
  /** Row id, as returned by `getRowId`. The row does not have to be loaded. */
  rowId: string;
  colId: string;
  /** Value to show. */
  value: unknown;
  /** Stored value the preview changes. Omitted: direction is 'unknown'. */
  from?: unknown;
}

export interface PendingCellInfo {
  value: unknown;
  /** The `from` supplied with the entry. */
  from: unknown;
  direction: PendingDirection;
}

export interface PendingSummary {
  /** Entries whose preview differs from `from` (or that have no `from`). */
  count: number;
  up: number;
  down: number;
  unknown: number;
}

export interface ColumnParams<TData = unknown> extends BaseParams<TData> {
  column: IColumn<TData>;
  colDef: ColDef<TData>;
}

/** Vertical rule along one edge of a column, from its header to the last row. */
export interface ColumnRule {
  /** Default 'left'. */
  side?: 'left' | 'right';
  /** Default 'solid'. */
  style?: 'solid' | 'double' | 'dashed' | 'dotted';
  /** Px. Default 2, or 3 for 'double'. */
  width?: number;
  /** Default `var(--au-column-rule-color)`, then the text color. */
  color?: string;
}
