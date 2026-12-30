import type { CellPosition, CellRange, SortModelItem } from './base.js';
import type { IRowNode } from './rowNode.js';
import type { IColumn } from './column.js';
import type { ColDef } from './colDef.js';
import type { FilterModelMap } from './filter.js';
import type { GridApi } from './api.js';
import type { PivotCellContext } from './pivot.js';
import type { PendingSummary } from './cellStates.js';

/** Properties common to every event. */
export interface AuEvent<TData = unknown> {
  /** Event name. */
  type: string;
  /** Grid API. */
  api: GridApi<TData>;
  /** The `context` grid option. */
  context: unknown;
}

/** Event on one cell. */
export interface CellEvent<TData = unknown> extends AuEvent<TData> {
  /** Row of the cell. */
  node: IRowNode<TData>;
  /** Row data. */
  data: TData | undefined;
  /** Column of the cell. */
  column: IColumn<TData>;
  /** The column's resolved definition. */
  colDef: ColDef<TData>;
  /** Column id. */
  colId: string;
  /** Stored cell value. For value change events, the new value. */
  value: unknown;
  /** Displayed row index. */
  rowIndex: number;
  /** DOM event that caused this one, when there is one. */
  event?: Event;
}

/** Event on one row. */
export interface RowEvent<TData = unknown> extends AuEvent<TData> {
  /** Row the event is about. */
  node: IRowNode<TData>;
  /** Row data. */
  data: TData | undefined;
  /** Displayed row index. */
  rowIndex: number;
  /** DOM event that caused this one, when there is one. */
  event?: Event;
}

/** A cell value changed. */
export interface CellValueChangedEvent<TData = unknown> extends CellEvent<TData> {
  /** Value before the change. */
  oldValue: unknown;
  /** Value after the change. */
  newValue: unknown;
  /**
   * What caused the change: `'edit'`, `'paste'`, `'fill'`, `'cut'`, `'undo'`, `'redo'`, `'api'`, or
   * the source passed to `setDataValue()`.
   */
  source: string;
  /** Group and pivot coordinates, when the cell has any. */
  pivot?: PivotCellContext<TData>;
  /**
   * Number shared by every change that one user action made: a paste, a fill, a cut, a delete, or a
   * committed editor. Not set for `setDataValue()`, undo, and redo.
   */
  batchId?: number;
  /** Message of the `'warn'` verdict that `validateEdit` returned for this value. */
  warning?: string;
  /** `true` when the user saw the warning in the editor and committed the value anyway. */
  confirmedWarning?: boolean;
}

/** An edit the grid did not apply. See `cellEditRequest`. */
export interface CellEditRequestEvent<TData = unknown> extends CellValueChangedEvent<TData> {}

/** An edit that `validateEdit` rejected. */
export interface CellEditRejectedEvent<TData = unknown> extends CellEvent<TData> {
  /** Value before the edit, which is unchanged. */
  oldValue: unknown;
  /** The rejected value, after parsing. */
  newValue: unknown;
  /** What caused the edit: `'edit'`, `'paste'`, `'fill'`, or `'cut'`. */
  source: string;
  /** The message `validateEdit` returned. */
  error: string;
  /** `'warn'` when an editor closed before the user confirmed the warning. Else `'stop'`. */
  level: 'warn' | 'stop';
}

/** Editing started or stopped in a cell. */
export interface CellEditingEvent<TData = unknown> extends CellEvent<TData> {}

/** The set of selected rows changed. */
export interface SelectionChangedEvent<TData = unknown> extends AuEvent<TData> {
  /** All selected rows. */
  selectedNodes: IRowNode<TData>[];
  /**
   * What caused the change: `'rowClicked'`, `'checkbox'`, `'header'`, `'selectAll'`, `'keyboard'`,
   * `'api'`, or `'modelUpdate'`.
   */
  source: string;
}

/** One row was selected or deselected. */
export interface RowSelectedEvent<TData = unknown> extends RowEvent<TData> {
  /** Whether the row is now selected. */
  selected: boolean;
}

/** The selected cell ranges changed. */
export interface CellSelectionChangedEvent<TData = unknown> extends AuEvent<TData> {
  /** All selected ranges. */
  ranges: CellRange[];
  /** `false` during a drag, `true` once the change is final. */
  finished: boolean;
}

/** A fill handle drag finished. */
export interface FillEndEvent<TData = unknown> extends AuEvent<TData> {
  /** Range before the fill. */
  initialRange: CellRange;
  /** Range after the fill, including the initial range. */
  finalRange: CellRange;
  /** The `batchId` of the changes the fill made. */
  batchId: number;
}

/** The sort changed. */
export interface SortChangedEvent<TData = unknown> extends AuEvent<TData> {
  /** New sort model, highest priority first. */
  sortModel: SortModelItem[];
  /**
   * What caused the change: `'header'`, `'columnMenu'`, `'api'`, `'state'`, or `'initialState'`.
   */
  source: string;
}

/** A column filter changed. */
export interface FilterChangedEvent<TData = unknown> extends AuEvent<TData> {
  /** New filter model by column id. */
  filterModel: FilterModelMap;
  /**
   * What caused the change: `'floatingFilter'`, `'columnFilter'`, `'toolPanel'`, `'api'`,
   * `'state'`, or `'initialState'`.
   */
  source: string;
}

/** Event on one or more columns. */
export interface ColumnEvent<TData = unknown> extends AuEvent<TData> {
  /** Columns that changed. */
  columns: IColumn<TData>[];
  /**
   * What caused the change, such as `'ui'`, `'api'`, `'columnMenu'`, `'contextMenu'`,
   * `'toolPanel'`, `'state'` for `api.applyState()`, or `'initialState'`.
   */
  source: string;
}

/**
 * Column widths changed. `source` is `'ui'` for a drag, `'autosize'`, `'sizeColumnsToFit'`, or
 * `'api'`. Applying state reports `'api'`, `'state'`, or `'initialState'`.
 */
export interface ColumnResizedEvent<TData = unknown> extends ColumnEvent<TData> {
  /** `false` during a drag, `true` once the change is final. */
  finished: boolean;
}

/** A group or master row was expanded or collapsed. */
export interface RowGroupOpenedEvent<TData = unknown> extends RowEvent<TData> {
  /** Whether the row is now expanded. */
  expanded: boolean;
}

/** The displayed rows were recomputed. Fires once for an edit of several cells, such as a paste. */
export interface ModelUpdatedEvent<TData = unknown> extends AuEvent<TData> {
  /**
   * First pipeline stage that ran again. The infinite and server-side row models always report
   * `'data'`.
   */
  step: 'group' | 'filter' | 'pivot' | 'aggregate' | 'sort' | 'flatten' | 'data';
  /** Whether new row data was loaded. */
  newData: boolean;
}

/** A paste started or ended. */
export interface PasteEvent<TData = unknown> extends AuEvent<TData> {
  /** Always `'clipboard'`. */
  source: 'clipboard';
}

/** The focused cell changed. The position is `null` when focus was cleared. */
export interface CellFocusedEvent<TData = unknown> extends AuEvent<TData> {
  /** Displayed row index, or `null`. */
  rowIndex: number | null;
  /** Column id, or `null`. */
  colId: string | null;
  /** Pinned band of the row, or `null`. */
  rowPinned: 'top' | 'bottom' | null;
}

/** The grid body scrolled. */
export interface BodyScrollEvent<TData = unknown> extends AuEvent<TData> {
  /** Horizontal scroll position in px. */
  left: number;
  /** Vertical scroll position in px. */
  top: number;
  /** Direction of the scroll. When both positions changed, `'horizontal'`. */
  direction: 'horizontal' | 'vertical';
}

/** The page or page size changed. */
export interface PaginationChangedEvent<TData = unknown> extends AuEvent<TData> {
  /** Current page, zero-based. */
  page: number;
  /** Rows per page. */
  pageSize: number;
  /** Number of pages. */
  totalPages: number;
}

/** The size of the grid's scrollable area changed. */
export interface GridSizeChangedEvent<TData = unknown> extends AuEvent<TData> {
  /** Width in px of the scrollable area between the pinned columns. */
  clientWidth: number;
  /** Height in px of the scrollable area. */
  clientHeight: number;
}

/** An undo or redo ran. */
export interface UndoRedoEvent<TData = unknown> extends AuEvent<TData> {
  /** Which operation ran, or was requested. */
  operation: 'undo' | 'redo';
}

/** Row data was set or changed by a transaction. */
export interface RowDataUpdatedEvent<TData = unknown> extends AuEvent<TData> {
  /** Rows added by a transaction. `undefined` when `rowData` was set. */
  add?: IRowNode<TData>[];
  /** Rows updated by a transaction. `undefined` when `rowData` was set. */
  update?: IRowNode<TData>[];
  /** Rows removed by a transaction. `undefined` when `rowData` was set. */
  remove?: IRowNode<TData>[];
}

/** A column group was opened or closed. */
export interface ColumnGroupOpenedEvent<TData = unknown> extends AuEvent<TData> {
  /** The group's `groupId`. */
  groupId: string;
  /** Whether the group is open now. */
  open: boolean;
  /**
   * What caused the change: `'header'`, `'api'`, `'state'` for `api.applyState()`, or
   * `'initialState'`.
   */
  source: string;
}

/** Part of the state that `api.getState()` returns changed. */
export interface StateUpdatedEvent<TData = unknown> extends AuEvent<TData> {
  /** Parts that changed. A sort change is part of `'columns'`. */
  sources: string[];
}

/** A tooltip opened. */
export interface TooltipEvent<TData = unknown> extends AuEvent<TData> {
  /** Tooltip text. `''` for a tooltip component without text. */
  value: string;
  /** Cell the tooltip belongs to. */
  cell: CellPosition | null;
}

/** The context menu opened or closed. */
export interface ContextMenuVisibleChangedEvent<TData = unknown> extends AuEvent<TData> {
  /** Whether the menu is now open. */
  visible: boolean;
  /** What caused the change: `'ui'` for the mouse or keyboard, or `'api'`. */
  source: 'ui' | 'api';
}

/** A tool panel opened or closed. */
export interface ToolPanelVisibleChangedEvent<TData = unknown> extends AuEvent<TData> {
  /** The open panel, or `null` when none is open. */
  open: 'columns' | 'filters' | null;
}

/** A point of a sparkline was clicked. */
export interface SparklinePointClickedEvent<TData = unknown> extends AuEvent<TData> {
  /** Row of the cell. */
  node: IRowNode<TData>;
  /** Row data. */
  data: TData | undefined;
  /** Column id. */
  colId: string;
  /** Displayed row index. */
  rowIndex: number;
  /** Index of the point within the series. */
  index: number;
  /** Data value of the point. */
  value: number;
  /**
   * Explicit `x` of the point, with dates as epoch milliseconds, or `null` when the series has
   * none.
   */
  x: number | null;
  /** DOM click event. */
  event?: Event;
}

/** The find text, matches, or active match changed. */
export interface FindChangedEvent<TData = unknown> extends AuEvent<TData> {
  /** Find text. */
  text: string;
  /** Number of matching cells. */
  totalMatches: number;
  /** Zero-based index of the active match, or `-1` when there is none. */
  activeIndex: number;
}

/** The pending previews changed. */
export interface PendingValuesChangedEvent<TData = unknown> extends AuEvent<TData> {
  /** Counts over the new previews. */
  summary: PendingSummary;
}

/** Copied text has blank lines for rows that haven't loaded. */
export interface CopyIncompleteEvent<TData = unknown> extends AuEvent<TData> {
  /** How many rows are blank. */
  unloadedRows: number;
}

/** A row drag is in progress or ended. */
export interface RowDragEvent<TData = unknown> extends AuEvent<TData> {
  /** Row being dragged. */
  node: IRowNode<TData>;
  /** Data of the dragged row. */
  data: TData | undefined;
  /** Displayed index of the drop slot, limited to the last row. `-1` when the drag is canceled. */
  overIndex: number;
  /** Row at `overIndex`. Undefined if a server-backed model hasn't loaded it. */
  overNode?: IRowNode<TData>;
  /**
   * Side of `overNode` the row would land on: `'after'` only below the last row, or `null` when the
   * drag is canceled.
   */
  dropPosition: 'before' | 'after' | null;
  /** Vertical pointer position in px, relative to the browser viewport. */
  y: number;
  /** Pointer position relative to where the drag started, or `null` when level with it. */
  vDirection: 'up' | 'down' | null;
  /** DOM mouse event. */
  event?: MouseEvent;
}

/**
 * All grid events by name. Listen with `api.addEventListener()`, or set the matching `on` option,
 * such as `onCellClicked`.
 */
export interface GridEventMap<TData = unknown> {
  /**
   * The grid is created and its API is ready. It fires during creation, so use `onGridReady`: a
   * listener added afterward misses it. In React, the event holds only `api`.
   */
  gridReady: AuEvent<TData>;
  /** The grid is about to be destroyed. */
  gridPreDestroyed: AuEvent<TData>;
  /** The first render after row data arrived. Fires once, also when the data is empty. */
  firstDataRendered: AuEvent<TData>;
  /** The grid's scrollable area changed size. */
  gridSizeChanged: GridSizeChangedEvent<TData>;

  /**
   * Rows were loaded, grouped, filtered, aggregated, sorted, expanded, or collapsed. Expanding and
   * collapsing client-side rows reports the step `'flatten'`.
   */
  modelUpdated: ModelUpdatedEvent<TData>;
  /** Row data was set or a transaction was applied. Client-side row model only. */
  rowDataUpdated: RowDataUpdatedEvent<TData>;

  /** A cell was clicked. Clicks on expand controls and row checkboxes don't count. */
  cellClicked: CellEvent<TData>;
  /** A cell was double-clicked. */
  cellDoubleClicked: CellEvent<TData>;
  /**
   * A cell was right-clicked. Fires before the context menu opens, even when the menu is
   * suppressed.
   */
  cellContextMenu: CellEvent<TData>;
  /** The pointer entered a cell. Fires once per cell. */
  cellMouseOver: CellEvent<TData>;
  /** The pointer left a cell or the grid. Fires once per cell. */
  cellMouseOut: CellEvent<TData>;
  /** The focused cell changed or was cleared. */
  cellFocused: CellFocusedEvent<TData>;
  /**
   * A row was clicked, including full-width rows. Clicks on expand controls and row checkboxes
   * don't count.
   */
  rowClicked: RowEvent<TData>;
  /** A row was double-clicked, including full-width rows. */
  rowDoubleClicked: RowEvent<TData>;
  /** A row drag started. Fires once per drag. */
  rowDragEnter: RowDragEvent<TData>;
  /** The pointer moved during a row drag. */
  rowDragMove: RowDragEvent<TData>;
  /** A row drag was canceled with Escape. Leaving the grid does not dispatch it. */
  rowDragLeave: RowDragEvent<TData>;
  /**
   * The dragged row was dropped. With `rowDragManaged`, the grid has already reordered the rows.
   */
  rowDragEnd: RowDragEvent<TData>;

  /** A row was selected or deselected. Fires once per row, before `selectionChanged`. */
  rowSelected: RowSelectedEvent<TData>;
  /** The set of selected rows changed. Fires once per change. */
  selectionChanged: SelectionChangedEvent<TData>;
  /** The selected cell ranges changed. */
  cellSelectionChanged: CellSelectionChangedEvent<TData>;
  /** A fill finished: a fill handle drag, `api.fillDown()`, or `api.fillRight()`. */
  fillEnd: FillEndEvent<TData>;

  /** Editing started in a cell. */
  cellEditingStarted: CellEditingEvent<TData>;
  /** Editing stopped in a cell, committed or canceled. */
  cellEditingStopped: CellEditingEvent<TData>;
  /** Full-row editing started. Requires `editType: 'fullRow'`. */
  rowEditingStarted: RowEvent<TData>;
  /** Full-row editing stopped, committed or canceled. Requires `editType: 'fullRow'`. */
  rowEditingStopped: RowEvent<TData>;
  /**
   * A cell value changed through an edit, paste, fill, cut, undo, redo, or `setDataValue()`. New
   * `rowData` and transactions don't dispatch it.
   */
  cellValueChanged: CellValueChangedEvent<TData>;
  /**
   * An edit was requested but not applied, because `readOnlyEdit` is on or the cell is an
   * aggregate. Apply the change to your data yourself. It also fires when the new value equals the
   * old one.
   */
  cellEditRequest: CellEditRequestEvent<TData>;
  /** `validateEdit` rejected an edit. The value did not change. */
  cellEditRejected: CellEditRejectedEvent<TData>;
  /** `api.setPendingValues()` or `api.clearPendingValues()` changed a preview. */
  pendingValuesChanged: PendingValuesChangedEvent<TData>;
  /** Full-row editing stopped and at least one value changed. Requires `editType: 'fullRow'`. */
  rowValueChanged: RowEvent<TData>;
  /**
   * A copy or cut included rows that a server-backed model hasn't loaded. Their lines are blank in
   * the copied text. Tell the person, or load the rows and copy again.
   */
  copyIncomplete: CopyIncompleteEvent<TData>;
  /** A paste started, before any cell changes. */
  pasteStart: PasteEvent<TData>;
  /** A paste finished. Follows every `pasteStart`, also when nothing was pasted. */
  pasteEnd: PasteEvent<TData>;
  /** An undo ran. */
  undoPerformed: UndoRedoEvent<TData>;
  /** A redo ran. */
  redoPerformed: UndoRedoEvent<TData>;
  /** The user asked for an undo. Requires `undoRedoCellEditing: 'host'`. */
  undoRequested: UndoRedoEvent<TData>;
  /** The user asked for a redo. Requires `undoRedoCellEditing: 'host'`. */
  redoRequested: UndoRedoEvent<TData>;

  /**
   * The sort changed: from the header, a menu, `api.setSortModel()`, or column state that was
   * applied or reset.
   */
  sortChanged: SortChangedEvent<TData>;
  /**
   * A column filter changed. Quick filter changes and `api.onFilterChanged()` don't dispatch it.
   */
  filterChanged: FilterChangedEvent<TData>;

  /** Columns were moved. */
  columnMoved: ColumnEvent<TData>;
  /** Column widths changed. */
  columnResized: ColumnResizedEvent<TData>;
  /** Columns were pinned or unpinned. */
  columnPinned: ColumnEvent<TData>;
  /** Columns were shown or hidden. */
  columnVisible: ColumnEvent<TData>;
  /** A column group was opened or closed. */
  columnGroupOpened: ColumnGroupOpenedEvent<TData>;
  /** The row group columns changed. */
  columnRowGroupChanged: ColumnEvent<TData>;
  /** The pivot columns changed. */
  columnPivotChanged: ColumnEvent<TData>;
  /** The aggregation of one or more columns changed. For cell values, see `cellValueChanged`. */
  columnValueChanged: ColumnEvent<TData>;
  /** The `pivotMode` option changed. */
  pivotModeChanged: AuEvent<TData>;
  /** The displayed columns, or their order or widths, changed. */
  displayedColumnsChanged: AuEvent<TData>;
  /** Column definitions were set. */
  newColumnsLoaded: AuEvent<TData>;

  /** A single group or master row was expanded or collapsed. */
  rowGroupOpened: RowGroupOpenedEvent<TData>;
  /** `api.expandAll()` or `api.collapseAll()` ran. Client-side row model only. */
  expandOrCollapseAll: AuEvent<TData>;

  /**
   * The user or the API changed the page or page size. A change in the number of rows, or in the
   * automatic page size, does not dispatch it.
   */
  paginationChanged: PaginationChangedEvent<TData>;
  /** The grid body scrolled. Fires on every scroll event. */
  bodyScroll: BodyScrollEvent<TData>;
  /** Scrolling stopped for 150 ms. */
  bodyScrollEnd: BodyScrollEvent<TData>;
  /** The range of rendered rows changed. */
  viewportChanged: AuEvent<TData>;

  /** Part of the state that `api.getState()` returns changed. Fires once per burst of changes. */
  stateUpdated: StateUpdatedEvent<TData>;
  /** A cell tooltip opened. */
  tooltipShow: TooltipEvent<TData>;
  /** A cell tooltip closed. */
  tooltipHide: AuEvent<TData>;
  /** The context menu opened or closed. */
  contextMenuVisibleChanged: ContextMenuVisibleChangedEvent<TData>;
  /** A tool panel opened or closed. */
  toolPanelVisibleChanged: ToolPanelVisibleChangedEvent<TData>;
  /** The find text, matches, or active match changed. */
  findChanged: FindChangedEvent<TData>;
  /** A point of a sparkline was clicked. Series marks only. */
  sparklinePointClicked: SparklinePointClickedEvent<TData>;
}

/** Name of a grid event. */
export type GridEventName = keyof GridEventMap;

/** Listener for one grid event. */
export type GridEventListener<
  K extends GridEventName = GridEventName,
  TData = unknown,
> = (event: GridEventMap<TData>[K]) => void;

/**
 * Callback options derived from the event map: `on` followed by the event name, such as
 * `onCellClicked`.
 */
export type GridOptionEventCallbacks<TData = unknown> = {
  [K in GridEventName as `on${Capitalize<K>}`]?: (event: GridEventMap<TData>[K]) => void;
};
