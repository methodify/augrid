import type { BaseParams, ColDef } from './colDef.js';
import type { IColumn } from './column.js';

/** Underline of a cell state, when a color alone is not enough. */
export interface CellStateUnderline {
  /** Line color. Default: `--au-cell-underline-color`, then the text color. */
  color?: string;
  /** Line style. Default: `'solid'`. */
  style?: 'solid' | 'dotted' | 'dashed';
  /** Thickness in pixels. Default: `--au-cell-underline-width`. */
  width?: number;
}

/**
 * How one named cell state looks. Colors are any CSS color, including `var(...)`. Set a decoration
 * to `true` to use the theme variable.
 */
export interface CellStateDef {
  /**
   * Mark drawn in the cell's mark gutter: SVG path data on a 16×16 grid, a full `<svg>` string, or
   * a CSS image such as `url(...)`. It is drawn as a mask, so `markColor` paints it. The gutter
   * width is `--au-cell-mark-gutter`, which defaults to 0.
   */
  mark?: string;
  /** Color of the mark. Default: `var(--au-cell-mark-color)`, then the text color. */
  markColor?: string;
  /** Accessible name for the mark. Without one, assistive technology skips the mark. */
  label?: string;
  /** Text color. */
  foreground?: string;
  /** Text weight: a number such as `600`, or a CSS value such as `'bold'`. */
  fontWeight?: number | string;
  /** Cell background, painted over the column ground and under the row and range tints. */
  ground?: string;
  /**
   * Diagonal hatch over the ground. `true` uses `--au-cell-hatch-color`. `--au-cell-hatch-width`
   * sets the width of a line and `--au-cell-hatch-pitch` the distance from one line to the next.
   */
  hatch?: boolean | string;
  /**
   * Rule along the foot of the cell. `true` uses `--au-cell-underline-color`. Pass an object to set
   * the line style and width of this state. `--au-cell-underline-width` sets the width of the
   * others.
   */
  underline?: boolean | string | CellStateUnderline;
  /**
   * Triangle in the top-right corner. `true` uses `--au-cell-flag-color`. `--au-cell-flag-size`
   * sets the size.
   */
  flag?: boolean | string;
}

/**
 * Cell states by name. Key order is priority: when a cell has several states, the first listed
 * state that defines a property supplies it. Every state stays on the element in `data-au-state`,
 * including names not listed here. The built-in looks of the `pending` states rank after every state
 * you list.
 */
export type CellStateDefs = Record<string, CellStateDef>;

/**
 * How a pending value compares with its `from` value. `unknown` means there is no `from`, or the
 * two values differ and aren't both numbers or dates.
 */
export type PendingDirection = 'up' | 'down' | 'same' | 'unknown';

/** One previewed cell. See `api.setPendingValues()`. */
export interface PendingValue {
  /** Row id, as returned by `getRowId`. The row does not have to be loaded. */
  rowId: string;
  /** Column id. */
  colId: string;
  /** Value to show. */
  value: unknown;
  /** Stored value the preview changes. If you omit it, the direction is `unknown`. */
  from?: unknown;
}

/** Preview shown in one cell. */
export interface PendingCellInfo {
  /** Previewed value. */
  value: unknown;
  /** The `from` value supplied with the entry. */
  from: unknown;
  /** How `value` compares with `from`. */
  direction: PendingDirection;
}

/** Counts over the pending previews. Entries whose value equals `from` are not counted. */
export interface PendingSummary {
  /** Entries whose preview differs from `from`, or that have no `from`. */
  count: number;
  /** Entries whose preview is greater than `from`. */
  up: number;
  /** Entries whose preview is less than `from`. */
  down: number;
  /** Entries whose direction can't be determined. */
  unknown: number;
}

/** One column group around a displayed column. */
export interface ColumnGroupPlace {
  /** The group's `groupId`, or the one the grid gave it. */
  groupId: string;
  /** Whether the group is open. `true` for a group that has nothing to open. */
  open: boolean;
  /** The column is the first one showing under the group's heading. */
  first: boolean;
  /** The column is the last one showing under the group's heading. */
  last: boolean;
}

/** Params for column-level callbacks. */
export interface ColumnParams<TData = unknown> extends BaseParams<TData> {
  /** The column. */
  column: IColumn<TData>;
  /** The column's resolved definition. */
  colDef: ColDef<TData>;
  /** The column groups around the column, outermost first. Empty if it has none. */
  columnGroups: readonly ColumnGroupPlace[];
}

/** Vertical rule along one edge of a column, from its header to the last row. */
export interface ColumnRule {
  /** Edge of the column to draw on. Default: `'left'`. */
  side?: 'left' | 'right';
  /** Line style. Default: `'solid'`. */
  style?: 'solid' | 'double' | 'dashed' | 'dotted';
  /** Width in px. Default: `2`, or `3` for `'double'`. */
  width?: number;
  /** Rule color. Default: `var(--au-column-rule-color)`, then the text color. */
  color?: string;
}
