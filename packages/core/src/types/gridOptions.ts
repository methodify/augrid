import type { Density, GridState, RowPinnedPosition } from './base.js';
import type { AggFunc, BaseParams, CellRendererDef, ColDef, ColDefOrGroup } from './colDef.js';
import type { GridOptionEventCallbacks } from './events.js';
import type { GetContextMenuItems } from './menu.js';
import type { GroupKey, ServerSideDatasource } from './serverSide.js';
import type { IRowNode } from './rowNode.js';
import type { GridApi } from './api.js';
import type { CellStateDefs } from './cellStates.js';
import type { StatusBarOptions } from './statusBar.js';

/* ----------------------------------------------------------- infinite model */

/** One request for a block of rows. Infinite row model only. */
export interface GetRowsParams<TData = unknown> {
  /** Index of the first requested row. */
  startRow: number;
  /** Index after the last requested row, exclusive. */
  endRow: number;
  /** Active sort, highest priority first. */
  sortModel: { colId: string; sort: 'asc' | 'desc' }[];
  /** Active column filters by column id. The quick filter text is not included. */
  filterModel: Record<string, unknown>;
  /**
   * Deliver the block's rows. Pass `lastRow`, the total row count, once you know it. Omit it or
   * pass `-1` until then: a block with fewer rows than requested then ends the data.
   */
  success(result: { rowData: TData[]; lastRow?: number }): void;
  /**
   * Report that the request failed. The block's rows stay blank until `api.refreshInfiniteCache()`,
   * `api.purgeInfiniteCache()`, or a new sort or filter requests them again. On a refresh, the
   * previous rows stay.
   */
  fail(): void;
}

/** Supplies rows to the infinite row model. */
export interface Datasource<TData = unknown> {
  /** Fetch one block of rows, then call `params.success()` or `params.fail()`. */
  getRows(params: GetRowsParams<TData>): void;
  /** Called when the datasource is replaced or the grid is destroyed. */
  destroy?(): void;
}

/* ---------------------------------------------------------------- selection */

/** Row selection configuration. */
export interface RowSelectionOptions<TData = unknown> {
  /** Allow one selected row or several. */
  mode: 'singleRow' | 'multiRow';
  /** Show a checkbox column. Default: `true` for `'multiRow'`, `false` for `'singleRow'`. */
  checkboxes?: boolean;
  /**
   * Show a checkbox in the header that selects all filtered rows. Rows that `isRowSelectable`
   * rejects don't count toward its state. `'multiRow'` with a checkbox column only. Client-side row
   * model only. Default: `true`.
   */
  headerCheckbox?: boolean;
  /**
   * Select a row by clicking anywhere on it. Checkboxes and the Space key work either way.
   * Default: `true`.
   */
  enableClickSelection?: boolean;
  /**
   * Deselect a selected row by clicking it again. In `'multiRow'` mode, Ctrl+click or Cmd+click
   * always toggles a row. Default: `false`.
   */
  enableDeselection?: boolean;
  /**
   * What selecting a group does: select the group row itself, or its filtered leaf rows.
   * `'descendants'` works with the client-side row model only. Default: `'self'`.
   */
  groupSelects?: 'self' | 'descendants';
  /** Return `false` to block selecting a row. Its checkbox still shows. */
  isRowSelectable?: (node: IRowNode<TData>) => boolean;
}

/** Cell range selection configuration. */
export interface CellSelectionOptions {
  /**
   * Show the fill handle on the selected range. `true` and `'fill'` are the same. Default: `false`.
   */
  handle?: boolean | 'fill';
  /** Allow only one range at a time. Default: `false`. */
  suppressMultiRanges?: boolean;
}

/* ----------------------------------------------------------------- side bar */

/** Side bar configuration. */
export interface SideBarDef {
  /** Panels to offer, in tab order. Default: `['columns', 'filters']`. */
  panels?: ('columns' | 'filters')[];
  /** Panel that is open when the grid is created. Default: `null`. */
  defaultOpen?: 'columns' | 'filters' | null;
  /** Side of the grid the bar docks on. Default: `'right'`. */
  position?: 'left' | 'right';
}

/* ------------------------------------------------------------------ theming */

/** Theme configuration. */
export interface ThemeSpec {
  /**
   * Theme variables by camel-cased name: `accentColor` sets `--au-accent-color`. `rowHeight` and
   * `headerHeight` must be numbers or px values.
   */
  params?: Record<string, string | number>;
  /** Color scheme. `'auto'` follows the operating system setting. Default: `'light'`. */
  colorScheme?: 'light' | 'dark' | 'auto';
  /** Preset scale for heights and padding. `params` take precedence. Default: `'normal'`. */
  density?: Density;
}

/* -------------------------------------------------------------- fill handle */

/** Params for `suppressKeyboardEvent`. */
export interface SuppressKeyboardEventParams<TData = unknown> extends BaseParams<TData> {
  /** The keydown event. */
  event: KeyboardEvent;
  /** Row of the focused or edited cell. `null` when no cell is focused. */
  node: IRowNode<TData> | null;
  /** Column id of the focused or edited cell. `null` when no cell is focused. */
  colId: string | null;
  /** Whether a cell editor is open. */
  editing: boolean;
}

/** Answer of `validateEdit` that keeps the editor open with a message. */
export interface EditVerdict {
  /**
   * `'stop'` refuses the value until the user changes it. `'warn'` commits it when the user presses
   * Enter or Tab again on the same value. A paste, fill, or cut has no editor to keep open: there,
   * `'stop'` rejects the value and `'warn'` applies it.
   */
  level: 'warn' | 'stop';
  /** Message to show under the editor. */
  message: string;
}

/** Params for `fillOperation`. */
export interface FillOperationParams<TData = unknown> {
  /** Grid API. */
  api: GridApi<TData>;
  /** The `context` grid option. */
  context: unknown;
  /**
   * Source values for this column, or for this row when filling sideways. For `'up'` and `'left'`,
   * the order is reversed, so the last value is always nearest the filled cells.
   */
  initialValues: unknown[];
  /** Zero-based position of the cell being filled, counted from the source range. */
  fillIndex: number;
  /** Direction of the fill. */
  direction: 'up' | 'down' | 'left' | 'right';
  /** Id of the column being filled. */
  colId: string;
  /** Row being filled. */
  node: IRowNode<TData>;
  /** Value of the cell before the fill. */
  currentValue: unknown;
}

/* ------------------------------------------------------------- grid options */

/** Grid configuration. Every event also has a callback option, such as `onCellClicked`. */
export interface GridOptions<TData = unknown> extends GridOptionEventCallbacks<TData> {
  /* columns */
  /**
   * Column and column group definitions. When you replace them, columns with the same id keep their
   * width, visibility, pinning, sort, grouping, and aggregation.
   */
  columnDefs?: ColDefOrGroup<TData>[];
  /**
   * Properties applied to every column. Column types and the column's own definition override them.
   */
  defaultColDef?: ColDef<TData>;
  /**
   * Reusable sets of column properties by name. A column uses them through `type`. They override
   * `defaultColDef`, and the column's own definition overrides them.
   */
  columnTypes?: Record<string, ColDef<TData>>;
  /**
   * Properties for the generated group columns. `cellRenderer` is not supported: use
   * `cellRendererParams.innerRenderer`. With `'multipleColumns'`, `headerName` comes from the
   * source columns. When you change it at runtime, a width, sort, or pinning the user set stays
   * unless the new definition changes that property.
   */
  autoGroupColumnDef?: ColDef<TData>;
  /**
   * Keep the current column order when `columnDefs` changes, and add new columns at the end. When
   * `false`, columns take the order of the new definitions. Default: `false`.
   */
  maintainColumnOrder?: boolean;

  /* data */
  /**
   * Rows to display. With `getRowId`, new data updates existing rows and keeps their selection and
   * expansion. To clear the grid, pass `[]`: `null` is ignored after creation. Client-side row
   * model only.
   */
  rowData?: TData[] | null;
  /**
   * Return a unique, stable id for a row. The server-side row model also passes `level` and
   * `parentKeys`. Without it, the grid generates ids, and new data replaces every row.
   * If rows share an id, the grid shows one of them, with the last data, and warns in the console.
   */
  getRowId?: (params: { data: TData; level: number; parentKeys?: string[] }) => string;
  /** Where rows come from. Read once, when the grid is created. Default: `'clientSide'`. */
  rowModelType?: 'clientSide' | 'infinite' | 'serverSide';
  /**
   * Supplies rows in blocks. Setting a new datasource reloads the grid. Infinite row model only.
   */
  datasource?: Datasource<TData>;
  /**
   * Supplies rows for each parent on demand. A new datasource serves later requests: to reload,
   * call `api.refreshServerSideStore()`. Server-side row model only.
   */
  serverSideDatasource?: ServerSideDatasource<TData>;
  /**
   * Return whether a row is an expandable group, from its data. Default: rows above the last row
   * group level are groups. Server-side row model only.
   */
  isServerSideGroup?: (data: TData) => boolean;
  /**
   * Return the group key of a row. `null` is a valid key for a blank member, distinct from `''`.
   * Default: the row's value for the grouped field at its level. Server-side row model only.
   */
  getServerSideGroupKey?: (data: TData) => GroupKey;
  /** Rows per requested block. Infinite and server-side row models. Default: `100`. */
  cacheBlockSize?: number;
  /**
   * Most loaded blocks to keep. Blocks in view are never dropped. Infinite row model only.
   * Default: `10`.
   */
  maxBlocksInCache?: number;

  /* dimensions */
  /** Row height in px. Default: `theme.params.rowHeight`, then the theme density, then `32`. */
  rowHeight?: number;
  /**
   * Return a row's height in px, or `null` for the default. Also called for detail rows, but not
   * for pinned rows. On the server-side row model, rows that haven't loaded have no `data`, and one
   * answer sets the height of all such rows under a parent. No effect on the infinite row model.
   */
  getRowHeight?: (params: { node: IRowNode<TData>; data: TData | undefined }) => number | null;
  /**
   * Height of one header level in px. Default: `theme.params.headerHeight`, then the theme density,
   * then `36`.
   */
  headerHeight?: number;
  /**
   * Height in px added to the column header row when a displayed column has a `headerOverline`.
   * Default: `12`.
   */
  headerOverlineHeight?: number;
  /** Height of the floating filter row in px. Default: `36`. */
  floatingFiltersHeight?: number;

  /* pinned rows */
  /**
   * Rows pinned above the scrolling rows. They can't be edited or selected. Client-side row model
   * only.
   */
  pinnedTopRowData?: TData[];
  /**
   * Rows pinned below the scrolling rows. They can't be edited or selected. Client-side row model
   * only.
   */
  pinnedBottomRowData?: TData[];

  /* selection */
  /** Turn on row selection. A mode name uses the default settings of that mode. Default: off. */
  rowSelection?: RowSelectionOptions<TData> | 'singleRow' | 'multiRow';
  /** Turn on cell range selection by mouse and keyboard. Default: `false`. */
  cellSelection?: boolean | CellSelectionOptions;
  /**
   * Keep the focused cell and the cell ranges on their rows when a group opens or closes, or after a
   * sort, a filter, or new data. Rows are matched by id, so set `getRowId`. If the focused row is
   * hidden, its closest displayed parent gets the focus. A range whose rows are no longer together
   * shrinks to the focused cell, or is cleared. When `false`, both stay at their row index.
   * Default: `false`.
   */
  cellSelectionFollowsRows?: boolean;
  /** Turn off cell focus and the keyboard navigation that depends on it. Default: `false`. */
  suppressCellFocus?: boolean;

  /* editing */
  /** Edit all editable cells of a row together. Default: one cell at a time. */
  editType?: 'fullRow';
  /** Dispatch `cellEditRequest` instead of changing data. Default: `false`. */
  readOnlyEdit?: boolean;
  /** Start editing on a single click instead of a double click. Default: `false`. */
  singleClickEdit?: boolean;
  /** Commit the edit when the user presses the mouse outside the grid. Default: `true`. */
  stopEditingWhenCellsLoseFocus?: boolean;
  /**
   * Move focus down when the user presses Enter on a cell that can't be edited. Shift+Enter moves
   * up. Default: `true`.
   */
  enterNavigatesVertically?: boolean;
  /**
   * Move focus down when the user commits an edit with Enter. Shift+Enter moves up.
   * Default: `true`.
   */
  enterNavigatesVerticallyAfterEdit?: boolean;
  /**
   * Record edits, pastes, fills, and cuts for undo and redo. With `'host'`, the grid records
   * nothing: the undo and redo keys and API methods dispatch `undoRequested` and `redoRequested`,
   * and your app does the work. Read once, when the grid is created. Default: `false`.
   */
  undoRedoCellEditing?: boolean | 'host';
  /** Most actions to keep for undo. A paste or fill is one action. Default: `100`. */
  undoRedoCellEditingLimit?: number;
  /**
   * Validate an edit, paste, fill, or cut before it is applied. Return `null` to accept it, or a
   * message to reject it, close the editor, and dispatch `cellEditRejected`. To keep the editor
   * open with the message, return an `EditVerdict`. `setDataValue()` skips it.
   */
  validateEdit?: (params: {
    node: IRowNode<TData>;
    colId: string;
    oldValue: unknown;
    newValue: unknown;
  }) => string | EditVerdict | null | undefined;
  /**
   * Return `true` to stop the grid from acting on a key pressed in a cell or a cell editor. The
   * browser and your own listeners still get the key: call `params.event.preventDefault()` to stop
   * the browser too. Not called for keys typed into filters, menus, or panels.
   */
  suppressKeyboardEvent?: (params: SuppressKeyboardEventParams<TData>) => boolean;

  /* grouping / pivot / tree */
  /**
   * Number of group levels expanded initially. `-1` expands all. Client-side row model only.
   * Default: `0`.
   */
  groupDefaultExpanded?: number;
  /**
   * How groups are shown: in one group column, in one column per group level, or as full-width
   * rows. Full-width group rows show the key and count, not aggregates, and their total rows have a
   * label. Tree data uses one column
   * for `'multipleColumns'`. Default: `'singleColumn'`.
   */
  groupDisplayType?: 'singleColumn' | 'multipleColumns' | 'groupRows';
  /**
   * Show a total row at the top or bottom of each expanded group. Client-side row model only.
   * Default: none.
   */
  groupTotalRow?: 'top' | 'bottom';
  /**
   * Show a total row for the whole grid. It scrolls with the other rows and needs at least one
   * column with an `aggFunc`. Client-side row model only. Default: none.
   */
  grandTotalRow?: 'top' | 'bottom';
  /**
   * Show `Amount` instead of `sum(Amount)` in the headers of aggregated columns. Default: `false`.
   */
  suppressAggFuncInHeader?: boolean;
  /**
   * Custom aggregation functions by name, for use in `ColDef.aggFunc`. A custom function replaces a
   * built-in one with the same name. Client-side row model only.
   */
  aggFuncs?: Record<string, AggFunc<TData>>;
  /**
   * Turn on pivot mode. Until a column has `pivot: true`, only the group column shows. Client-side
   * row model only. Default: `false`.
   */
  pivotMode?: boolean;
  /**
   * Build the row hierarchy from `getDataPath`. Requires `getDataPath`. The aggregate of a parent row
   * covers its own value and those of all rows below it, each counted once. Client-side row model
   * only.
   * Default: `false`.
   */
  treeData?: boolean;
  /**
   * Return a row's path from the root, ending with the row's own key. Rows with an empty path are
   * not shown. Client-side row model only.
   */
  getDataPath?: (data: TData) => string[];
  /**
   * Order group rows while no sort is active. Default: the order in which groups first appear in
   * the data. Client-side row model only.
   */
  initialGroupOrderComparator?: (params: {
    nodeA: IRowNode<TData>;
    nodeB: IRowNode<TData>;
  }) => number;

  /* filtering */
  /**
   * Show rows that contain every word in this text, in any displayed column or in one the rows are
   * grouped or pivoted by. Matching ignores case.
   * Client-side row model only.
   */
  quickFilterText?: string;
  /** Match the quick filter against formatted values instead of raw values. Default: `true`. */
  quickFilterMatchesFormatted?: boolean;
  /**
   * Return whether your own filter is active. When its result changes, call
   * `api.onFilterChanged()`. Client-side row model only.
   */
  isExternalFilterPresent?: () => boolean;
  /**
   * Return whether a row passes your own filter. Called only while `isExternalFilterPresent`
   * returns `true`. Client-side row model only.
   */
  doesExternalFilterPass?: (node: IRowNode<TData>) => boolean;
  /** Show a filter row under the headers, for every column with a `filter`. Default: `false`. */
  floatingFilter?: boolean;

  /* sorting */
  /**
   * Key to hold while clicking headers to sort by several columns. `'ctrl'` includes Cmd. The same
   * key applies when sorting a focused header with Enter. Default: `'shift'`.
   */
  multiSortKey?: 'shift' | 'ctrl';
  /**
   * Compare text by the rules of the browser's locale instead of by character code. Slower on large
   * data sets. Client-side row model only. Default: `false`.
   */
  accentedSort?: boolean;
  /**
   * Reorder the rows after sorting by changing `nodes` in place. Called for the top level only, not
   * for rows inside groups. Client-side row model only.
   */
  postSortRows?: (params: { nodes: IRowNode<TData>[] }) => void;

  /* pagination */
  /**
   * Show rows in pages with a pager. Client-side row model only: with other row models, the pager
   * appears but all rows stay in one view. Default: `false`.
   */
  pagination?: boolean;
  /** Rows per page. Default: `100`. */
  paginationPageSize?: number;
  /**
   * Page sizes to offer in the pager, or `false` to hide the selector. Read when the pager is
   * created. Default: `[20, 50, 100]`.
   */
  paginationPageSizeSelector?: number[] | boolean;
  /**
   * Fit the page size to the grid's height, based on `rowHeight`. It ignores the height of
   * individual rows. Default: `false`.
   */
  paginationAutoPageSize?: boolean;

  /* rendering */
  /** Rows to render above and below the visible area. Default: `3`. */
  rowBuffer?: number;
  /** Render all columns, not only the visible ones. Default: `false`. */
  suppressColumnVirtualisation?: boolean;
  /** Render all rows, not only the visible ones. Slow with many rows. Default: `false`. */
  suppressRowVirtualisation?: boolean;
  /**
   * Flash a cell when an edit, paste, fill, undo, `setDataValue()`, or a transaction changes its
   * value. New `rowData` and pinned rows don't flash. Default: `false`.
   */
  enableCellChangeFlash?: boolean;
  /** Length of the flash in ms. Default: `700`. */
  cellFlashDuration?: number;
  /** Class names to add to every row, except detail panels and full-width group rows. */
  rowClass?: string | string[];
  /**
   * Class names to add to a row when their callback returns `true`. Not applied to detail
   * panels and full-width group rows.
   */
  rowClassRules?: Record<string, (params: { data: TData | undefined; node: IRowNode<TData>; rowIndex: number }) => boolean>;
  /** Return class names for a row. Not called for detail panels and full-width group rows. */
  getRowClass?: (params: { data: TData | undefined; node: IRowNode<TData>; rowIndex: number }) => string | string[] | undefined;
  /**
   * Return inline styles for a row. The grid keeps control of its position and size. Not called for
   * detail panels and full-width group rows.
   */
  getRowStyle?: (params: { data: TData | undefined; node: IRowNode<TData>; rowIndex: number }) => Partial<CSSStyleDeclaration> | undefined;
  /**
   * Return whether to render a row as one cell across the full width, with `fullWidthCellRenderer`.
   */
  isFullWidthRow?: (params: { rowNode: IRowNode<TData> }) => boolean;
  /**
   * Renderer for the rows that `isFullWidthRow` selects. `params.value` is the row data, and
   * `params.column` is `null`.
   */
  fullWidthCellRenderer?: CellRendererDef<TData>;
  /** How named cell states look. Key order sets priority. See `ColDef.cellState`. */
  cellStates?: CellStateDefs;
  /** Show the loading overlay. Default: `false`. */
  loading?: boolean;
  /**
   * Text to show when there are no rows. Plain text: HTML is not interpreted.
   * Default: `'No rows to show'`.
   */
  overlayNoRowsTemplate?: string;
  /** Time in ms the pointer must rest on a cell before its tooltip shows. Default: `600`. */
  tooltipShowDelay?: number;
  /**
   * Keep a tooltip open while the pointer is over it. Turn it on for tooltips with links or
   * buttons. Default: `false`.
   */
  tooltipInteraction?: boolean;

  /* master/detail */
  /**
   * Let leaf rows expand to show a full-width detail panel under them. Client-side row model only.
   * Default: `false`.
   */
  masterDetail?: boolean;
  /**
   * Renderer for the content of the detail panel. The panel is created again only when the data of
   * its master row changes, and first through `refresh()` if the renderer has it. The grid keeps the
   * 10 panels that last scrolled out of view.
   */
  detailCellRenderer?: CellRendererDef<TData>;
  /** Value passed to the detail renderer as `params.detailParams`. */
  detailCellRendererParams?: unknown;
  /**
   * Detail panel height in px, fixed or per master row. A height from `getRowHeight` takes
   * precedence. Default: `300`.
   */
  detailRowHeight?: number | ((params: { node: IRowNode<TData>; data: TData | undefined }) => number);
  /** Return `false` for rows that have no detail panel. Default: every leaf row has one. */
  isRowMaster?: (data: TData | undefined) => boolean;

  /* row dragging */
  /**
   * Let the grid reorder rows when the user drops one. Your `rowData` array is not changed. Works
   * while no column is sorted or grouped. It also works with a filter and with pagination, but not
   * with tree data. Client-side row model only. Default: `false`.
   */
  rowDragManaged?: boolean;
  /** Return the label shown next to the pointer during a row drag. Default: `'1 row'`. */
  rowDragText?: (node: IRowNode<TData>) => string;

  /* clipboard / fill */
  /** Include column headers when copying. Default: `false`. */
  copyHeadersToClipboard?: boolean;
  /**
   * Text between cells when copying and pasting. A value that contains it or a
   * line break is quoted, as spreadsheets do, and quoted values are read back as one cell. Default: `'\t'`.
   */
  clipboardDelimiter?: string;
  /** Turn off pasting. Default: `false`. */
  suppressClipboardPaste?: boolean;
  /**
   * Return the value to copy for a cell. `value` is the raw value, which the grid copies by
   * default.
   */
  processCellForClipboard?: (params: { value: unknown; node: IRowNode<TData>; colId: string }) => unknown;
  /** Return the value to store for a pasted cell. The result skips `valueParser`. */
  processCellFromClipboard?: (params: { value: string; node: IRowNode<TData>; colId: string }) => unknown;
  /**
   * Return the value for a cell filled with the fill handle. Return `undefined` for the default: a
   * linear series for two or more numbers, else repeated source values.
   */
  fillOperation?: (params: FillOperationParams<TData>) => unknown;

  /* menus / side bar */
  /**
   * Hide the menu button in all column headers. To hide it for one column, use
   * `ColDef.suppressHeaderMenuButton`. Default: `false`.
   */
  suppressHeaderMenuButton?: boolean;
  /**
   * Show a side bar with tool panels. `true` offers the columns and filters panels, and a panel
   * name offers that one. Use an object to set the panels, the open panel, and the side.
   * Default: `false`.
   */
  sideBar?: boolean | 'columns' | 'filters' | SideBarDef;
  /**
   * Show a bar at the foot of the grid with a selection summary and your own content. The summary
   * needs `cellSelection`. Default: `false`.
   */
  statusBar?: boolean | StatusBarOptions<TData>;

  /* context menu */
  /** Turn off the grid's context menu, so that the browser menu shows. Default: `false`. */
  suppressContextMenu?: boolean;
  /**
   * Show the grid's context menu even when Ctrl or Cmd is held. When `false`, the browser menu
   * shows. Default: `false`.
   */
  allowContextMenuWithControlKey?: boolean;
  /** Return the context menu items for a cell, as built-in names and your own items. */
  getContextMenuItems?: GetContextMenuItems<TData>;

  /* keyboard */
  /**
   * Choose the next focused cell when the user moves with the arrow, Home, End, Page Up, Page Down,
   * or Enter keys. Return `null` to stay.
   */
  navigateToNextCell?: (params: {
    key: string;
    previousCellPosition: { rowIndex: number; colId: string; rowPinned: RowPinnedPosition };
    nextCellPosition: { rowIndex: number; colId: string; rowPinned: RowPinnedPosition } | null;
  }) => { rowIndex: number; colId: string; rowPinned: RowPinnedPosition } | null;
  /**
   * Choose the next focused cell when the user presses Tab. `nextCellPosition` is `null` at the
   * edge of the grid. Return `null` to let focus leave the grid.
   */
  tabToNextCell?: (params: {
    backwards: boolean;
    editing: boolean;
    previousCellPosition: { rowIndex: number; colId: string; rowPinned: RowPinnedPosition };
    nextCellPosition: { rowIndex: number; colId: string; rowPinned: RowPinnedPosition } | null;
  }) => { rowIndex: number; colId: string; rowPinned: RowPinnedPosition } | null;

  /* theming */
  /** Theme variables, color scheme, and density. */
  theme?: ThemeSpec;

  /* state */
  /**
   * State to restore when the grid is created, as returned by `api.getState()`. The expanded groups
   * and the page apply when the first rows arrive.
   */
  initialState?: GridState;

  /* misc */
  /** Any value to pass to callbacks and events as `context`. */
  context?: unknown;
}
