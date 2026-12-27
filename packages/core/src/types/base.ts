/** Shared primitive types used across the public API. */

/** Sort direction of a column. `null` means unsorted. */
export type SortDirection = 'asc' | 'desc' | null;
/** Edge a column is pinned to. `null` or `undefined` means unpinned. */
export type PinnedPosition = 'left' | 'right' | null | undefined;
/** Band a pinned row sits in. `null` means a body row. */
export type RowPinnedPosition = 'top' | 'bottom' | null;

/** Address of one cell. */
export interface CellPosition {
  /**
   * Displayed row index. With pagination, it counts from the top of the current page. For a pinned
   * row, it is the index within its band.
   */
  rowIndex: number;
  /** Column id. */
  colId: string;
  /** Pinned band the row belongs to, or `null` for a body row. */
  rowPinned: RowPinnedPosition;
}

/** One sorted column. Position in the sort model sets its priority. */
export interface SortModelItem {
  /** Column id. */
  colId: string;
  /** Sort direction. */
  sort: 'asc' | 'desc';
}

/** One rectangular block of selected cells. */
export interface CellRange {
  /**
   * Displayed index of the row the selection started from. It can be greater than `endRowIndex`.
   */
  startRowIndex: number;
  /** Displayed index of the row the selection ended on, inclusive. */
  endRowIndex: number;
  /** Ids of the selected columns, in display order. */
  colIds: string[];
}

/**
 * Row height callback params. Not used by any option yet: `GridOptions.getRowHeight` declares its
 * own params.
 */
export interface RowHeightParams<TData = unknown> {
  /** Row data, or `undefined` for rows without data. */
  data: TData | undefined;
  /** Row node. */
  node: unknown;
  /** Grid API. */
  api: unknown;
}

/**
 * Preset scale for row height, header height, and cell padding. `compact` is 0.8 times `normal`,
 * and `comfortable` is 1.25 times.
 */
export type Density = 'compact' | 'normal' | 'comfortable';

/**
 * Serializable state of one column, for persistence. Properties you leave out keep their value when
 * you apply the state.
 */
export interface ColumnStateItem {
  /** Column id. */
  colId: string;
  /** Width in px. */
  width?: number;
  /** Flex share of the free width, or `null` for a fixed width. */
  flex?: number | null;
  /** Whether the column is hidden. */
  hide?: boolean;
  /** Edge the column is pinned to, or `null`. */
  pinned?: PinnedPosition;
  /** Sort direction, or `null` when unsorted. */
  sort?: SortDirection;
  /** Priority among sorted columns, lowest first. */
  sortIndex?: number | null;
  /** Whether rows are grouped by this column. */
  rowGroup?: boolean;
  /** Position among the row group columns, lowest first. */
  rowGroupIndex?: number | null;
  /** Whether this is a pivot column. */
  pivot?: boolean;
  /** Position among the pivot columns, lowest first. */
  pivotIndex?: number | null;
  /**
   * Name of the aggregation function. Left out when the column definition passes a function, so that
   * applying the state keeps that function.
   */
  aggFunc?: string | null;
  /**
   * Position in the column order. Used when `applyOrder` is set. Default: the item's position in
   * the state array.
   */
  orderIndex?: number;
}

/** Whether one column group is open. */
export interface ColumnGroupStateItem {
  /** The group's `groupId`. */
  groupId: string;
  /** Whether the group is open. */
  open: boolean;
}

/**
 * Serializable grid state, as returned by `api.getState()`. `api.applyState()` and the
 * `initialState` option restore every part.
 */
export interface GridState {
  /** State of each column, in order. */
  columns?: ColumnStateItem[];
  /** Filter model by column id. */
  filter?: Record<string, unknown>;
  /** Quick filter text. */
  quickFilter?: string;
  /** Whether pivot mode is on. */
  pivotMode?: boolean;
  /**
   * Paths of the expanded groups. Treat each path as opaque. With the server-side row model, a
   * group opens when its parent's rows arrive, and a path that no longer exists has no effect. Not
   * available with the infinite row model.
   */
  expandedGroups?: string[];
  /**
   * Whether each column group that can open is open. Left out when no group can. Applying it leaves
   * groups that it doesn't list as they are.
   */
  columnGroups?: ColumnGroupStateItem[];
  /** Zero-based current page and the page size. Present only when pagination is on. */
  pagination?: { page: number; pageSize: number };
}
