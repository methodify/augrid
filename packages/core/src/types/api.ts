import type {
  CellPosition,
  CellRange,
  ColumnStateItem,
  GridState,
  PinnedPosition,
  RowPinnedPosition,
  SortModelItem,
} from './base.js';
import type { CellLink } from './colDef.js';
import type { IColumn } from './column.js';
import type { IRowNode } from './rowNode.js';
import type { FilterModel, FilterModelMap } from './filter.js';
import type { GridEventListener, GridEventName } from './events.js';
import type { GridOptions } from './gridOptions.js';
import type { PivotCellContext } from './pivot.js';
import type { ServerSideRefreshResult } from './serverSide.js';
import type { PendingCellInfo, PendingSummary, PendingValue } from './cellStates.js';
import type { RangeSummary } from './statusBar.js';

/**
 * Rows to add, update, and remove in one step. Removals apply first, then updates, then additions.
 */
export interface RowDataTransaction<TData = unknown> {
  /**
   * Rows to add. With `getRowId`, a row whose id already exists updates that row in place, and is
   * listed under `update` in the result.
   */
  add?: TData[];
  /** Position for the added rows in the source data. Default: the end. */
  addIndex?: number;
  /**
   * Rows to update, matched by `getRowId`. Without `getRowId`, they are matched by object identity.
   */
  update?: TData[];
  /**
   * Rows to remove, matched by `getRowId`. Without `getRowId`, they are matched by object identity.
   */
  remove?: TData[];
}

/** Rows a transaction changed. */
export interface RowDataTransactionResult<TData = unknown> {
  /** Added rows. */
  add: IRowNode<TData>[];
  /** Updated rows. */
  update: IRowNode<TData>[];
  /** Removed rows. */
  remove: IRowNode<TData>[];
}

/** CSV export settings. */
export interface CsvExportParams {
  /** Name of the downloaded file. Default: `'export.csv'`. */
  fileName?: string;
  /** Text between values. Default: `','`. */
  columnSeparator?: string;
  /**
   * Export the source columns instead of the displayed ones, which matters when grouping or
   * pivoting. Hidden columns are never exported. Default: `false`.
   */
  allColumns?: boolean;
  /** Export only selected rows. Default: `false`. */
  onlySelected?: boolean;
  /** Leave out the header row. Default: `false`. */
  skipHeaders?: boolean;
  /**
   * Export formatted values instead of raw values. Array values without a `valueFormatter` export as
   * their numbers, separated by spaces. Default: `true`.
   */
  useFormattedValues?: boolean;
  /**
   * Turn off protection against formula injection. By default, text that starts with `=`, `+`, `-`,
   * `@`, a tab, or a carriage return gets a leading `'`. Default: `false`.
   */
  suppressFormulaEscaping?: boolean;
}

/** Excel export settings. */
export interface ExcelExportParams<TData = unknown> {
  /** Name of the downloaded file. `.xlsx` is added if missing. Default: `'export.xlsx'`. */
  fileName?: string;
  /**
   * Name of the worksheet tab. The grid shortens it to 31 characters and replaces characters Excel
   * does not allow. Default: `'Sheet1'`.
   */
  sheetName?: string;
  /**
   * Export the source columns instead of the displayed ones, which matters when grouping or
   * pivoting. Hidden columns are never exported. Default: `false`.
   */
  allColumns?: boolean;
  /** Export only selected rows. Default: `false`. */
  onlySelected?: boolean;
  /** Leave out the header row. Default: `false`. */
  skipHeaders?: boolean;
  /**
   * Export formatted text instead of typed values. Typed cells let Excel sum, sort, and format
   * them. Default: `false`.
   */
  useFormattedValues?: boolean;
  /** Header row style, merged over the default: bold, with a light fill and a bottom border. */
  headerStyle?: ExcelHeaderStyle;
  /** Don't freeze the header row and left-pinned columns. Default: `false`. */
  suppressFreeze?: boolean;
  /** Don't add an autofilter to the header row. Default: `false`. */
  suppressAutoFilter?: boolean;
  /**
   * Return the value to write for a cell. `useFormattedValues` is ignored when this is set. To also
   * set a link, return `{ value, link }`. Without `link`, the cell keeps the one from the column's
   * `link`. `null` removes it.
   */
  processCellForExcel?: (params: {
    value: unknown;
    node: IRowNode<TData>;
    colId: string;
  }) => ExcelCellValue | { value: ExcelCellValue; link?: CellLink | null };
  /**
   * Leave linked cells in their own style. By default, they are blue and underlined.
   * Default: `false`.
   */
  suppressLinkStyle?: boolean;
  /**
   * Export sparkline columns as live Excel sparklines, with their data in hidden columns. `line`,
   * `area`, and `band` become lines. `column` and `winLoss` keep their type. Scalar marks export
   * their value. When `false`, series export as text. Default: `false`.
   */
  nativeSparklines?: boolean;
}

/** A typed value in an Excel cell. */
export type ExcelCellValue = string | number | boolean | Date | null;

/** Header cell style. */
export interface ExcelHeaderStyle {
  /** Bold text. Default: `true`. */
  bold?: boolean;
  /** Fill color as ARGB. Default: `'FFEFF2F7'`. */
  fill?: string;
  /** Text color as ARGB, such as `'FF1F2937'`. */
  color?: string;
  /** Horizontal alignment. */
  align?: 'left' | 'center' | 'right';
  /** Vertical alignment. Default: `'bottom'`, as in Excel. */
  verticalAlign?: 'top' | 'middle' | 'bottom';
  /** Wrap long text. Excel makes the row tall enough when it opens the file. Default: `false`. */
  wrapText?: boolean;
  /** Underline the text. Default: `false`. */
  underline?: boolean;
  /** Draw a bottom border. Default: `true`. */
  borderBottom?: boolean;
}

/**
 * One sheet's content and the styles its cells use. `api.getSheetDataForExcel()` returns it, and
 * `api.exportMultipleSheetsAsExcel()` accepts it. Sheets from different grids can go in one
 * workbook.
 */
export interface ExcelSheetPayload {
  /** Sheet content. */
  sheet: ExcelSheetContent;
  /** Styles, referenced by the `styleId` of each cell. */
  styleSpecs: ExcelHeaderStyle_[];
}

/** Content of one sheet. */
export interface ExcelSheetContent {
  /** Name of the worksheet tab. */
  name: string;
  /**
   * Typed cells by row, then column. `link` makes the cell open an address, and the cell still shows
   * its `value`. Addresses other than `http:`, `https:`, and `mailto:` are left out.
   */
  rows: { value: ExcelCellValue; styleId?: number; link?: CellLink | null }[][];
  /** Leave linked cells in their own style. By default, they are blue and underlined. */
  suppressLinkStyle?: boolean;
  /** Column widths in Excel character units. */
  columnWidths?: (number | undefined)[];
  /** Number of rows and columns to freeze. */
  freeze?: { rows: number; cols: number };
  /** Number of header rows the autofilter covers. `0` for no autofilter. */
  autoFilterRows?: number;
}

/** Cell style: a header style plus a number format. */
export interface ExcelHeaderStyle_ extends ExcelHeaderStyle {
  /** Excel number format code. */
  numberFormat?: string;
}

/**
 * Methods for controlling a grid. `createGrid()` returns it, and every event and callback carries
 * it.
 */
export interface GridApi<TData = unknown> {
  /* lifecycle */
  /** Destroy the grid and remove it from the page. */
  destroy(): void;
  /** Return whether the grid is destroyed. */
  isDestroyed(): boolean;

  /* options */
  /** Change one option. `undefined` restores the default. */
  setGridOption<K extends keyof GridOptions<TData>>(key: K, value: GridOptions<TData>[K]): void;
  /** Change several options in one update. */
  updateGridOptions(options: Partial<GridOptions<TData>>): void;
  /** Return the value of an option, or its default. */
  getGridOption<K extends keyof GridOptions<TData>>(key: K): GridOptions<TData>[K];

  /* events */
  /** Add a listener for an event. */
  addEventListener<K extends GridEventName>(type: K, listener: GridEventListener<K, TData>): void;
  /** Remove a listener added with `addEventListener()`. */
  removeEventListener<K extends GridEventName>(
    type: K,
    listener: GridEventListener<K, TData>,
  ): void;

  /* rows / model */
  /**
   * Add, update, and remove rows in one step. Returns the changed rows, or `null` with other row
   * models. Client-side row model only.
   */
  applyTransaction(tx: RowDataTransaction<TData>): RowDataTransactionResult<TData> | null;
  /**
   * Queue a transaction. Transactions queued within about 16 ms are applied together in one
   * refresh. Client-side row model only.
   */
  applyTransactionAsync(
    tx: RowDataTransaction<TData>,
    callback?: (res: RowDataTransactionResult<TData>) => void,
  ): void;
  /** Apply queued transactions now. Client-side row model only. */
  flushAsyncTransactions(): void;
  /** Return a row by id. Finds loaded rows only, and not pinned or total rows. */
  getRowNode(id: string): IRowNode<TData> | undefined;
  /**
   * Return the number of displayed rows, on the current page when pagination is on. Other row
   * models include rows that are not loaded.
   */
  getDisplayedRowCount(): number;
  /**
   * Return the row at a displayed index. With the infinite and server-side row models, this
   * requests the block if it isn't loaded and returns a placeholder row.
   */
  getDisplayedRowAtIndex(index: number): IRowNode<TData> | undefined;
  /**
   * Call a function for every row, including groups and filtered rows. With other row models, only
   * for loaded rows.
   */
  forEachNode(fn: (node: IRowNode<TData>, index: number) => void): void;
  /**
   * Call a function for every leaf row, in source order, including filtered rows. Client-side row
   * model only.
   */
  forEachLeafNode(fn: (node: IRowNode<TData>) => void): void;
  /**
   * Call a function for every row that passes the filter, including groups. Client-side row model
   * only.
   */
  forEachNodeAfterFilter(fn: (node: IRowNode<TData>, index: number) => void): void;
  /**
   * Call a function for every row that passes the filter, including groups, in sorted order.
   * Client-side row model only.
   */
  forEachNodeAfterFilterAndSort(fn: (node: IRowNode<TData>, index: number) => void): void;
  /** Return a pinned row by its index within the band. Client-side row model only. */
  getPinnedRow(pinned: 'top' | 'bottom', index: number): IRowNode<TData> | undefined;
  /**
   * Run the row pipeline again from a stage. `step` defaults to `'group'`. Client-side row model
   * only.
   */
  refreshClientSideRowModel(step?: 'group' | 'filter' | 'aggregate' | 'sort' | 'flatten'): void;
  /**
   * Fetch loaded blocks again. Rows stay visible until they are replaced. Pass a row range to
   * refresh only the blocks it touches. Failed blocks and running requests are requested again. Infinite row model only.
   */
  refreshInfiniteCache(params?: { fromRow?: number; toRow?: number }): void;
  /** Drop all loaded rows and load again from the first row. Infinite row model only. */
  purgeInfiniteCache(): void;
  /**
   * Fetch cached blocks again. Rows stay visible until they are replaced. `groupKeys` limits the
   * refresh to one parent's children, and `fromRow` and `toRow` are offsets among them. The promise
   * never rejects: read `status`. When it settles, the new rows are in the model but might not be
   * painted yet. Server-side row model only.
   */
  refreshServerSideStore(params?: {
    groupKeys?: (string | number | null)[];
    fromRow?: number;
    toRow?: number;
  }): Promise<ServerSideRefreshResult>;

  /* columns */
  /** Return a column by id, including group and pivot result columns. */
  getColumn(colId: string): IColumn<TData> | undefined;
  /** Return all columns from `columnDefs`, in order, including hidden ones. */
  getColumns(): IColumn<TData>[];
  /** Return the displayed columns in order, including the group and checkbox columns. */
  getDisplayedColumns(): IColumn<TData>[];
  /**
   * Return the state of every column from `columnDefs`, in order. Group and pivot result columns
   * are not included.
   */
  getColumnState(): ColumnStateItem[];
  /**
   * Apply column state. `defaultState` applies to every column that `state` does not list, and
   * fills in properties a listed column leaves out. Set `applyOrder` to reorder the columns. Returns
   * `false` if a column id is unknown. Dispatches the event for each kind of change, such as
   * `columnVisible` or `sortChanged`, once with all changed columns.
   */
  applyColumnState(params: {
    state?: ColumnStateItem[];
    applyOrder?: boolean;
    defaultState?: Partial<ColumnStateItem>;
  }): boolean;
  /**
   * Restore the order, width, visibility, pinning, sort, grouping, pivot, and aggregation of all
   * columns, and which column groups are open, from `columnDefs`. `initialState` is not applied again.
   */
  resetColumnState(): void;
  /** Show or hide columns. Skips columns with `lockVisible`. */
  setColumnsVisible(colIds: string[], visible: boolean): void;
  /** Pin columns to an edge, or pass `null` to unpin them. Skips columns with `lockPinned`. */
  setColumnsPinned(colIds: string[], pinned: PinnedPosition): void;
  /**
   * Open or close a column group whose children set `columnGroupShow`. Rows are not requested or
   * computed again. No effect when no group has this id.
   */
  setColumnGroupOpened(groupId: string, open: boolean): void;
  /**
   * Move columns to an index in the order of all columns, counted without the moved ones. Skips
   * columns with `suppressMovable` or `lockPosition`, and never moves past a column locked to an
   * edge.
   */
  moveColumns(colIds: string[], toIndex: number): void;
  /**
   * Set column widths in px, within each column's limits. This clears `flex`. `finished` sets the
   * flag on the `columnResized` event and defaults to `true`.
   */
  setColumnWidths(widths: { colId: string; width: number }[], finished?: boolean): void;
  /**
   * Scale all displayed columns, including pinned ones, so that together they fill the width of the
   * grid.
   */
  sizeColumnsToFit(): void;
  /**
   * Fit column widths to the text of the header, with its sort indicator and menu button, and of the
   * rendered rows. Without `colIds`, all
   * displayed columns are sized. Custom renderers are not measured. `skipHeader` defaults to
   * `false`.
   */
  autoSizeColumns(colIds?: string[], skipHeader?: boolean): void;
  /** Fit the widths of all displayed columns to their text. `skipHeader` defaults to `false`. */
  autoSizeAllColumns(skipHeader?: boolean): void;
  /** Return the columns generated by pivoting, or an empty array. */
  getPivotResultColumns(): IColumn<TData>[];

  /* sort / filter */
  /** Return the active sort, highest priority first. */
  getSortModel(): SortModelItem[];
  /** Replace the sort. Pass `[]` to clear it. */
  setSortModel(model: SortModelItem[]): void;
  /** Return the active column filters by column id. */
  getFilterModel(): FilterModelMap;
  /** Replace all column filters. Pass `null` to clear them. */
  setFilterModel(model: FilterModelMap | null): void;
  /** Return one column's filter model, or `null`. */
  getColumnFilterModel(colId: string): FilterModel | null;
  /** Set one column's filter. Pass `null` to clear it. */
  setColumnFilterModel(colId: string, model: FilterModel | null): void;
  /** Return whether a column has an active filter. */
  isColumnFilterActive(colId: string): boolean;
  /**
   * Filter the rows again after your external filter changes. With other row models, it reloads the
   * rows. Dispatches no `filterChanged` event.
   */
  onFilterChanged(): void;
  /**
   * Return a column's distinct values as strings, sorted, with `null` for blanks last. Other
   * filters are not applied. Stops at 10,000 values. Client-side row model only.
   */
  getSetFilterValues(colId: string): (string | null)[];

  /* selection */
  /** Return the selected rows. */
  getSelectedNodes(): IRowNode<TData>[];
  /** Return the data of the selected rows. */
  getSelectedRows(): TData[];
  /**
   * Select or deselect rows. Requires `rowSelection`. In `'singleRow'` mode, it selects only the
   * first row.
   */
  setNodesSelected(params: { nodes: IRowNode<TData>[]; newValue: boolean }): void;
  /**
   * Select all leaf rows, or only the filtered ones when `justFiltered` is `true`. Requires
   * `'multiRow'` mode. Client-side row model only.
   */
  selectAll(justFiltered?: boolean): void;
  /** Clear the row selection. */
  deselectAll(): void;

  /* cell ranges */
  /** Return the selected cell ranges, or an empty array when `cellSelection` is off. */
  getCellRanges(): CellRange[];
  /**
   * Add a selected range, or replace the selection when `suppressMultiRanges` is on. Requires
   * `cellSelection`.
   */
  addCellRange(range: CellRange): void;
  /** Clear the selected cell ranges. */
  clearCellSelection(): void;
  /**
   * Aggregate the stored values in some ranges. It never loads rows. `ranges` defaults to the
   * selected ranges.
   */
  getRangeSummary(ranges?: CellRange[]): RangeSummary;

  /* focus / navigation */
  /** Return the focused cell, or `null`. */
  getFocusedCell(): CellPosition | null;
  /**
   * Focus a cell and scroll it into view. Does nothing when `suppressCellFocus` is on. `rowPinned`
   * defaults to `null`.
   */
  setFocusedCell(rowIndex: number, colId: string, rowPinned?: RowPinnedPosition): void;
  /** Clear the focused cell. */
  clearFocusedCell(): void;
  /**
   * Scroll vertically to a displayed row index. Without `position`, the grid scrolls only as far as
   * needed.
   */
  ensureIndexVisible(index: number, position?: 'top' | 'middle' | 'bottom' | null): void;
  /** Scroll horizontally until a column is in view. */
  ensureColumnVisible(colId: string): void;
  /**
   * Scroll vertically to a displayed row. Without `position`, the grid scrolls only as far as
   * needed.
   */
  ensureNodeVisible(node: IRowNode<TData>, position?: 'top' | 'middle' | 'bottom' | null): void;

  /* editing */
  /**
   * Start editing a cell if it is editable. `key` is the character that replaces the current text.
   * Pinned rows can't be edited.
   */
  startEditingCell(params: { rowIndex: number; colId: string; key?: string }): void;
  /** Stop editing and commit the value, or discard it when `cancel` is `true`. */
  stopEditing(cancel?: boolean): void;
  /** Return the cells being edited. */
  getEditingCells(): CellPosition[];
  /**
   * Undo the last recorded action. Requires `undoRedoCellEditing`. With `'host'`, dispatches
   * `undoRequested` instead.
   */
  undoCellEditing(): void;
  /**
   * Redo the last undone action. Requires `undoRedoCellEditing`. With `'host'`, dispatches
   * `redoRequested` instead.
   */
  redoCellEditing(): void;
  /** Return the number of actions that can be undone. */
  getCurrentUndoSize(): number;
  /** Return the number of actions that can be redone. */
  getCurrentRedoSize(): number;

  /**
   * Copy the first row of each selected range into the rows below it. When a range is one row high,
   * copy the row above into it. Works like the fill handle: `fillOperation`, `validateEdit`, and
   * `cellEditRequest` apply, and `fillEnd` follows. Returns `false` when there is nothing to fill.
   * Requires `cellSelection`.
   */
  fillDown(): boolean;
  /**
   * Copy the first column of each selected range into the columns to its right. When a range is one
   * column wide, copy the column to its left into it. Otherwise like `fillDown()`.
   */
  fillRight(): boolean;

  /* clipboard */
  /**
   * Copy the selected ranges, else the selected rows, else the focused cell. `includeHeaders`
   * defaults to the `copyHeadersToClipboard` option.
   */
  copyToClipboard(params?: { includeHeaders?: boolean }): void;
  /** Copy like `copyToClipboard()`, then clear the editable cells. */
  cutToClipboard(): void;
  /**
   * Paste at the top left of the latest range, or at the focused cell. A single value fills the
   * whole range.
   */
  pasteFromClipboard(): void;

  /* grouping */
  /** Expand all groups. Master rows are not affected. Client-side row model only. */
  expandAll(): void;
  /** Collapse all groups. Master rows are not affected. Client-side row model only. */
  collapseAll(): void;
  /**
   * Expand or collapse a row, and expand its parents when `expandParents` is `true`.
   * `expandParents` defaults to `false`.
   */
  setRowNodeExpanded(node: IRowNode<TData>, expanded: boolean, expandParents?: boolean): void;

  /* rendering */
  /**
   * Draw cells again. `rowNodes` and `colIds` combine as every listed row by every listed column.
   * `cells` names exact cells instead, in scrolling rows only. `force: false` redraws only
   * cells whose value changed. Default: `true`.
   */
  refreshCells(params?: {
    rowNodes?: IRowNode<TData>[];
    colIds?: string[];
    cells?: { rowId: string; colId: string }[];
    force?: boolean;
  }): void;
  /**
   * Return a cell's stored value, after `valueGetter` and aggregation. Pending previews are
   * ignored.
   */
  getCellValue(node: IRowNode<TData>, colId: string): unknown;

  /**
   * Remove and rebuild rendered rows, including their renderers. `rowNodes` limits it to those rows.
   * Default: all rows.
   */
  redrawRows(params?: { rowNodes?: IRowNode<TData>[] }): void;
  /** Rebuild the column headers. */
  refreshHeader(): void;
  /**
   * Work out every row's height again. Call it when something that `getRowHeight` reads outside the
   * row's data has changed. No effect on the infinite row model.
   */
  resetRowHeights(): void;
  /** Flash rendered cells. Without params, all of them flash. Pinned rows don't flash. */
  flashCells(params?: { rowNodes?: IRowNode<TData>[]; colIds?: string[] }): void;
  /** Return the displayed indexes of the first and last rendered rows, including the row buffer. */
  getVisibleRowRange(): { first: number; last: number };

  /* pending previews: shown in place of stored values, never written to data */
  /** Replace all pending previews. Only cells that differ are redrawn. */
  setPendingValues(entries: PendingValue[]): void;
  /** Remove all pending previews. */
  clearPendingValues(): void;
  /** Return the pending preview of a cell, or `undefined`. */
  getPendingValue(rowId: string, colId: string): PendingCellInfo | undefined;
  /** Return counts over the pending previews. */
  getPendingSummary(): PendingSummary;

  /* overlays */
  /** Show the loading overlay. */
  showLoadingOverlay(): void;
  /** Show the overlay for an empty grid. */
  showNoRowsOverlay(): void;
  /**
   * Hide the overlay and keep it hidden, even when the grid is empty, until you show one again or
   * change `loading`. The `loading` option takes precedence.
   */
  hideOverlay(): void;

  /* pagination */
  /** Go to a page. The first page is `0`. Values out of range go to the nearest page. */
  paginationGoToPage(page: number): void;
  /** Go to the next page. */
  paginationGoToNextPage(): void;
  /** Go to the previous page. */
  paginationGoToPreviousPage(): void;
  /** Return the current page, zero-based. */
  paginationGetCurrentPage(): number;
  /** Return the number of pages. `1` when pagination is off. */
  paginationGetTotalPages(): number;
  /** Return the number of rows per page. */
  paginationGetPageSize(): number;
  /** Set the number of rows per page. */
  paginationSetPageSize(size: number): void;

  /* side bar / tool panels */
  /** Show or hide the side bar. Requires the `sideBar` option. */
  setSideBarVisible(visible: boolean): void;
  /** Return whether the side bar is visible. */
  isSideBarVisible(): boolean;
  /**
   * Open a tool panel, and show the side bar if it is hidden. Does nothing if the `sideBar` option
   * doesn't offer the panel.
   */
  openToolPanel(id: 'columns' | 'filters'): void;
  /** Close the open tool panel. */
  closeToolPanel(): void;
  /** Return the open tool panel, or `null`. */
  getOpenedToolPanel(): 'columns' | 'filters' | null;

  /* find */
  /**
   * Find text in the displayed rows and highlight the matches. Matching ignores case and uses
   * formatted values. `''` clears the search. With pagination, it searches the current page only. With the infinite and server-side row models,
   * it searches loaded rows only and requests none.
   */
  setFindText(text: string): void;
  /**
   * Go to the next match, scroll to it, and focus it. Continues from the start after the last
   * match.
   */
  findNext(): void;
  /**
   * Go to the previous match, scroll to it, and focus it. Continues from the end before the first
   * match.
   */
  findPrevious(): void;
  /** Clear the find text and highlights. */
  clearFind(): void;
  /**
   * Return the find text, the number of matches, and the zero-based index of the active match, or
   * `-1` when there is none.
   */
  getFindState(): { text: string; totalMatches: number; activeIndex: number };

  /* context menu */
  /**
   * Open the context menu at a cell, by default the focused one. Like a right-click, it focuses and
   * selects the cell, unless the cell is in the selected range. Returns `false` when nothing
   * opened: no cell, a suppressed menu, or no items.
   */
  showContextMenu(params?: { rowIndex?: number; colId?: string }): boolean;
  /** Close the context menu. */
  hideContextMenu(): void;

  /* export */
  /**
   * Download the filtered and sorted rows as a CSV file. Group and pinned rows are left out. With
   * pivot result columns, it exports the displayed group rows instead, without total rows. With the
   * infinite and server-side row models, it exports loaded rows only.
   */
  exportDataAsCsv(params?: CsvExportParams): void;
  /**
   * Return the CSV text that `exportDataAsCsv()` downloads.
   */
  getDataAsCsv(params?: CsvExportParams): string;
  /**
   * Download the filtered and sorted rows as an Excel file. It exports the same rows as
   * `exportDataAsCsv()`.
   */
  exportDataAsExcel(params?: ExcelExportParams<TData>): Promise<void>;
  /** Return the Excel file as bytes, for example to upload it. */
  getDataAsExcel(params?: ExcelExportParams<TData>): Promise<Uint8Array>;
  /** Return this grid's content as a sheet for `exportMultipleSheetsAsExcel()`. */
  getSheetDataForExcel(params?: ExcelExportParams<TData>): ExcelSheetPayload;
  /**
   * Download one Excel file with several sheets, which can come from different grids. `fileName`
   * defaults to `'export.xlsx'`.
   */
  exportMultipleSheetsAsExcel(params: {
    sheets: ExcelSheetPayload[];
    fileName?: string;
  }): Promise<void>;

  /* state */
  /**
   * Return the column, filter, quick filter, pivot, expansion, and pagination state. Selection and
   * scroll position are not included.
   */
  getState(): GridState;
  /**
   * Restore state from `getState()`. Parts you leave out are not changed. Dispatches the event for
   * each change, and `stateUpdated` if anything changed.
   */
  applyState(state: GridState): void;

  /* pivot */
  /** Return whether pivot mode is on. */
  isPivotMode(): boolean;
  /**
   * Return the group and pivot coordinates of a cell, or `null` when it has none or doesn't exist.
   * `row` is a displayed row index or a row node.
   */
  getPivotCellContext(
    row: number | IRowNode<TData>,
    colId: string,
  ): PivotCellContext<TData> | null;
}
