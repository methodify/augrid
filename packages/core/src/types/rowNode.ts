import type { RowPinnedPosition } from './base.js';

/**
 * Public view of a row. Leaf rows wrap one item of row data. Group rows, from row grouping or tree
 * data, aggregate their children.
 */
export interface IRowNode<TData = unknown> {
  /** Stable row id: the `getRowId` result, or a generated id. */
  readonly id: string;
  /**
   * Row data. `undefined` for client-side group rows, except tree data rows that have their own
   * data. A detail row carries its master row's data.
   */
  data: TData | undefined;
  /**
   * Displayed row index, within the current page when pagination is on. `-1` until the row is first
   * displayed. A row that is later filtered out or collapsed keeps its last index.
   */
  rowIndex: number;
  /** Depth in the hierarchy, `0` for top-level rows. */
  readonly level: number;
  /** Whether this row is a group: a row group, or a tree data row with children. */
  readonly group: boolean;
  /** Whether this row expands to a detail panel. Client-side row model only. */
  master: boolean;
  /** Whether this is the full-width detail row under a master row. Client-side row model only. */
  detail: boolean;
  /**
   * Group key as text. A blank server-side key reads as `''`. For tree data, it is the last segment
   * of the row's path. `null` for other leaf rows.
   */
  readonly key: string | null;
  /** Id of the column this group was grouped by. `null` for leaf rows and tree data. */
  readonly field: string | null;
  /**
   * Parent row. With the client-side row model, top-level rows have a hidden root node at level
   * `-1`.
   */
  readonly parent: IRowNode<TData> | null;
  /**
   * All direct children, before filtering. `undefined` for leaf rows. Client-side row model only.
   */
  readonly childrenAfterGroup: IRowNode<TData>[] | undefined;
  /** Direct children that pass the filter. Client-side row model only. */
  readonly childrenAfterFilter: IRowNode<TData>[] | undefined;
  /** Direct children that pass the filter, in sorted order. Client-side row model only. */
  readonly childrenAfterSort: IRowNode<TData>[] | undefined;
  /**
   * Number of data-carrying descendants that pass the filter. With the server-side row model, it is
   * the number of direct children once known. `0` for leaf rows.
   */
  readonly allChildrenCount: number;
  /** Aggregated values by column id, including pivot result columns. Client-side row model only. */
  readonly aggData: Record<string, unknown> | undefined;
  /** Whether the group or master row is expanded. To change it, call `setExpanded()`. */
  expanded: boolean;
  /** Pinned band the row sits in, or `null` for a body row. */
  readonly rowPinned: RowPinnedPosition;
  /** Whether this is a total row for a group or for the grid. */
  readonly footer: boolean;
  /** The group a total row belongs to. On a group, the total row created for it, if any. */
  readonly sibling: IRowNode<TData> | null;
  /** Top position in px within the scrollable body. Valid for displayed rows only. */
  readonly rowTop: number;
  /** Row height in px. */
  readonly rowHeight: number;

  /**
   * Return whether the row is selected. With `groupSelects: 'descendants'`, a group with only some
   * descendants selected returns `undefined`.
   */
  isSelected(): boolean | undefined;
  /** Select or deselect the row. Requires the `rowSelection` option. */
  setSelected(selected: boolean): void;
  /** Expand or collapse a group or master row. Does nothing on other rows. */
  setExpanded(expanded: boolean): void;
  /**
   * Set a cell value and dispatch `cellValueChanged`. Pass a parsed value: `valueParser`,
   * `editable`, and `validateEdit` are not applied. With `readOnlyEdit`, and for aggregate cells,
   * it dispatches `cellEditRequest` instead. Returns `true` if the value changed or a request was
   * dispatched. `source` defaults to `'api'`.
   */
  setDataValue(colId: string, newValue: unknown, source?: string): boolean;
  /**
   * Replace the row's data and refresh the row. Dispatches no data event. Rows are not regrouped.
   */
  setData(data: TData): void;
}
