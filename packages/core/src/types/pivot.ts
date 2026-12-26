/**
 * Coordinates of aggregate cells: pivot result cells, value columns on group rows, and group
 * cells. `cellEditRequest` and `cellValueChanged` events and `editable` callbacks carry them, so an
 * app can write a value back with its row path, column path, and field.
 */

/** One step along an axis: the source column and its key at this intersection. */
export interface PivotKeyPart {
  /** Id of the source column. `'au-group-col'` for tree data. */
  colId: string;
  /**
   * Key value. Client-side groups produce strings. The server-side row model keeps the server's
   * member values: numbers stay numbers, and a blank member is `null`.
   */
  key: string | number | null;
}

/** Coordinates of a cell in a grouped or pivoted grid. */
export interface PivotCellContext<TData = unknown> {
  /** Row-axis path, outermost group first. */
  rowKeys: PivotKeyPart[];
  /** Column-axis path, outermost pivot key first. Empty for cells outside pivot result columns. */
  pivotKeys: PivotKeyPart[];
  /**
   * Id of the source column the cell aggregates, not the generated pivot column id. For group
   * cells, the id of the grouped source column.
   */
  valueColId: string;
  /** Depth of the row, `0` for the outermost level. */
  level: number;
  /**
   * Collect the source rows behind the cell: the filtered leaf rows of the group, narrowed to the
   * pivot keys. Each call walks the subtree. With the server-side row model, it returns only leaf
   * rows already loaded.
   */
  getLeafRows(): TData[];
}
