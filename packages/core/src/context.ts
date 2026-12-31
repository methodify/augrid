import type { PendingService } from './features/pendingService.js';
import type { CellStates } from './features/cellStates.js';
import type { StatusBar } from './features/statusBar.js';
import type { CellPosition, CellRange, RowPinnedPosition, SortModelItem } from './types/base.js';
import type { FilterModel, FilterModelMap } from './types/filter.js';
import type { GridApi } from './types/api.js';
import type { OptionsService } from './options.js';
import type { EventService } from './events/eventService.js';
import type { ColumnModel } from './columns/columnModel.js';
import type { Column } from './columns/column.js';
import type { RowNode } from './rows/rowNode.js';
import type { IRowModel } from './rows/rowModel.js';
import type { GridRenderer } from './render/renderer.js';
import type { ValueService } from './values/valueService.js';
import type { RowLookup } from './interaction/followRows.js';

/* ----- interaction service contracts (implemented in interaction/, features/) ----- */

export interface IFocusService<TData = unknown> {
  getFocusedCell(): CellPosition | null;
  setFocusedCell(rowIndex: number, colId: string, rowPinned?: RowPinnedPosition): void;
  clearFocusedCell(): void;
  /** For `cellSelectionFollowsRows`: note which row has the focus, find it again, and tell the application. */
  rememberRow(): void;
  followRow(rows: RowLookup<TData>): 'same' | 'moved' | 'parent' | 'lost';
  announceMove(): void;
  /** All grid keydowns enter here; service routes to edit/nav/selection/clipboard. */
  onKeyDown(e: KeyboardEvent): void;
  /** Move focus by delta with clamping; returns new position or null. */
  navigateBy(dRow: number, dCol: number, extendRange?: boolean): CellPosition | null;
  destroy(): void;
}

export interface ISelectionService<TData = unknown> {
  isSelected(node: RowNode<TData>): boolean | undefined;
  setSelected(nodes: RowNode<TData>[], value: boolean, source?: string, clearOthers?: boolean): void;
  /** Handle row-area click (with modifier semantics). */
  handleRowClick(node: RowNode<TData>, e: MouseEvent): void;
  handleHeaderCheckbox(checked: boolean): void;
  getSelectedNodes(): RowNode<TData>[];
  selectAll(justFiltered?: boolean): void;
  deselectAll(source?: string): void;
  /** Header checkbox state: true/false/'indeterminate'. */
  getHeaderState(): boolean | 'indeterminate';
  /** Re-sync after model updates (nodes removed etc.). */
  refresh(): void;
  /** Newly loaded nodes take over the selection and shift anchor of nodes with the same id. */
  adoptNodes(nodes: Iterable<RowNode<TData> | undefined>): void;
  destroy(): void;
}

export interface RangeFrame {
  minRow: number;
  maxRow: number;
  colSet: ReadonlySet<string>;
}

export interface IRangeService<TData = unknown> {
  getCellRanges(): CellRange[];
  addCellRange(range: CellRange): void;
  setRangeToCell(pos: CellPosition, clearOthers?: boolean): void;
  extendLatestRangeToCell(pos: CellPosition): void;
  /**
   * Current extension end of the latest range — the corner opposite the
   * anchor. Keyboard shift+arrow steps FROM this cell (not from the focused
   * cell, which stays on the anchor while extending). Null when no range.
   */
  getLatestRangeEnd(): CellPosition | null;
  clearCellSelection(): void;
  /** For `cellSelectionFollowsRows`, as on the focus service. `focusNow` is null if the focused row is gone. */
  rememberRows(): void;
  followRows(rows: RowLookup<TData>, focusBefore: CellPosition | null, focusNow: CellPosition | null, focusedRowHidden: boolean): boolean;
  announceMove(): void;
  /** Ranges as normalized rectangles, for drawing frames. The last one owns the fill handle. */
  getFrames(): readonly RangeFrame[];
  isFillHandleVisible(): boolean;
  /** Cell paint flags for the renderer. Bit flags: 1 in-range, 2 top, 4 right, 8 bottom, 16 left, 32 fill-handle-cell. */
  getCellFlags(rowIndex: number, colId: string): number;
  onCellMouseDown(pos: CellPosition, e: MouseEvent): void;
  /** Fill handle drag started from range corner. */
  onFillHandleMouseDown(e: MouseEvent): void;
  /** Copy the first row or column of each range over the rest. False when nothing can be filled. */
  fill(direction: 'down' | 'right'): boolean;
  destroy(): void;
}

export interface StartEditParams {
  rowIndex: number;
  colId: string;
  rowPinned?: RowPinnedPosition;
  /** Printable key that triggered edit-by-typing. */
  key?: string | null;
  /** Event source for cellEditingStarted. */
  event?: Event;
}

export interface IEditingService<TData = unknown> {
  isEditing(): boolean;
  isEditingCell(rowIndex: number, colId: string): boolean;
  getEditingCells(): CellPosition[];
  /** Is this element part of an open cell editor? */
  ownsElement(target: Node): boolean;
  startEditing(params: StartEditParams): boolean;
  /**
   * Commit (or cancel) current edit(s). Returns true if an edit was open and closed: a
   * `validateEdit` verdict can keep it open. `via: 'pointer'` never confirms a warning.
   */
  stopEditing(cancel?: boolean, via?: 'key' | 'pointer'): boolean;
  /** Renderer calls this when it renders a cell under edit, to (re)mount editor GUI. */
  mountEditorInto(cellEl: HTMLElement, rowIndex: number, colId: string): void;
  /**
   * The single value-commit funnel used by editors, paste, and fill:
   * parse (optional) → validate → setDataValue / cellEditRequest. Changes
   * made in one `batch()` share a batch id.
   */
  commitValue(
    node: RowNode<TData>,
    colId: string,
    newValue: unknown,
    source: string,
    parse?: boolean,
  ): boolean;
  /** Run `fn`, which commits values, as one user action. Returns its batch id. */
  batch(fn: () => void): number;
  destroy(): void;
}

export interface IClipboardService<TData = unknown> {
  copy(includeHeaders?: boolean): void;
  cut(): void;
  paste(): void;
  /** Serialize current ranges/selection/focused cell to TSV (used by copy + tests). */
  getCopyText(includeHeaders?: boolean): string;
  destroy(): void;
}

export interface IContextMenuService<TData = unknown> {
  /**
   * Open from a native contextmenu event. Returns false when the grid menu
   * should not show (suppressed, Ctrl held without allowContextMenuWithControlKey,
   * or the resolved item list is empty) — the browser menu falls through.
   */
  showMenuForEvent(pos: CellPosition, e: MouseEvent): boolean;
  /** Open anchored to a cell rect (keyboard Shift+F10 / ContextMenu key, API). */
  showMenuAtCell(pos: CellPosition, source?: 'ui' | 'api'): boolean;
  hideMenu(): void;
  isOpen(): boolean;
  destroy(): void;
}

export interface IColumnMenuService<TData = unknown> {
  /** Open the column menu anchored to a header element (the ⋮ button). */
  showForColumn(colId: string, anchorEl: HTMLElement): boolean;
  hideMenu(): void;
  isOpen(): boolean;
  destroy(): void;
}

export type ToolPanelId = 'columns' | 'filters';

export interface ISideBarService<TData = unknown> {
  setVisible(visible: boolean): void;
  isVisible(): boolean;
  openPanel(id: ToolPanelId): void;
  closePanel(): void;
  getOpenedPanel(): ToolPanelId | null;
  destroy(): void;
}

export interface IFindService<TData = unknown> {
  setText(text: string): void;
  getText(): string;
  /** Move the active match by ±1 (wrapping) and scroll/focus it. */
  next(): void;
  previous(): void;
  clear(): void;
  /** Search the displayed rows again. */
  refresh(): void;
  isActive(): boolean;
  getMatchCount(): number;
  /** 0-based index of the active match, -1 when none. */
  getActiveIndex(): number;
  /** Render flag for a body cell: 0 none, 1 match, 2 active match. */
  getCellState(rowIndex: number, colId: string): 0 | 1 | 2;
  destroy(): void;
}

export interface IFilterManager<TData = unknown> {
  getModel(): FilterModelMap;
  setModel(model: FilterModelMap | null, source?: string): void;
  getColumnModel_(colId: string): FilterModel | null;
  setColumnModel_(colId: string, model: FilterModel | null, source?: string): void;
  isColumnActive(colId: string): boolean;
  isAnyFilterActive(): boolean;
  /**
   * Compiled predicate over leaf nodes for the filter stage (column filters +
   * quick filter + external). Null when no filter is active.
   */
  createPredicate(): ((node: RowNode<TData>) => boolean) | null;
  /** Distinct set-filter values for a column. */
  getSetValues(colId: string): (string | null)[];
  /**
   * Mount a column's floating filter UI. Returns a cleanup function that
   * unsubscribes event listeners, closes any open popup, and removes document
   * listeners; the header renderer must invoke it before discarding the
   * container (i.e. on every header refresh/destroy).
   */
  mountFloatingFilter(container: HTMLElement, column: Column<TData>): () => void;
  /** Column definitions were replaced. */
  onColumnDefsChanged(): void;
  destroy(): void;
}

export interface ISortController<TData = unknown> {
  getSortModel(): SortModelItem[];
  setSortModel(model: SortModelItem[], source?: string): void;
  /** Header click behavior: cycle asc→desc→none; multi adds to model. */
  progressSort(column: Column<TData>, multi: boolean, source?: string): void;
  destroy(): void;
}

export interface IUndoRedoService<TData = unknown> {
  undo(): void;
  redo(): void;
  undoSize(): number;
  redoSize(): number;
  destroy(): void;
}

export interface IPaginationService<TData = unknown> {
  isActive(): boolean;
  getCurrentPage(): number;
  getTotalPages(): number;
  getPageSize(): number;
  goToPage(page: number): void;
  setPageSize(size: number): void;
  /** Restore a saved position. Without rows yet, the page applies once they arrive. */
  restore(page: number, pageSize: number): void;
  /** Base row height changed; re-derives the page size under paginationAutoPageSize. */
  onRowHeightChanged(): void;
  /** Mount the pager panel UI. */
  mountPanel(container: HTMLElement): void;
  destroy(): void;
}

export interface IColumnDragService {
  /** Wire drag-to-reorder on a header cell element. */
  attachHeaderDrag(headerEl: HTMLElement, colId: string): void;
  /**
   * True exactly once after a reorder drag ends (past the 4px threshold):
   * the browser synthesizes a click from the drag's mousedown/mouseup pair,
   * and that click must not reach header actions (sort). Consuming resets it.
   */
  shouldSwallowClick(): boolean;
  destroy(): void;
}

export interface IColumnResizeService {
  /** Wire the resize grip on a header cell element. */
  attachResizeGrip(headerEl: HTMLElement, colId: string): void;
  /**
   * True exactly once after a resize gesture ends: the browser synthesizes a
   * click from the drag's mousedown/mouseup pair, and that click must not
   * reach header actions (sort). Consuming resets the flag.
   */
  shouldSwallowClick(): boolean;
  destroy(): void;
}

export interface ITooltipService {
  /** Delegated mouseover entry from renderer. */
  onCellMouseOver(cellEl: HTMLElement, rowIndex: number, colId: string, rowPinned?: RowPinnedPosition): void;
  onLeaveGrid(): void;
  /** Close at once. The same cell shows its tooltip again only after the pointer has left it. */
  dismiss(): void;
  /** After a render: follow the open tooltip's cell, or close with it. */
  onRender(): void;
  destroy(): void;
}

/**
 * Adapter registered by framework wrappers (React etc.) to render framework
 * components into grid-owned elements.
 */
export interface FrameworkAdapter {
  /** Returns a cleanup function. */
  render(component: unknown, props: Record<string, unknown>, container: HTMLElement): () => void;
  /** Optional editor bridging: adapter provides value access for framework editors. */
  getEditorValue?(container: HTMLElement): unknown;
}

/* --------------------------------------------------------------- the context */

/**
 * Composition-root wiring shared by every module. Constructed by Grid; fields
 * assigned during boot in dependency order (kernel first, then interaction).
 */
export interface GridContext<TData = unknown> {
  readonly gridId: string;
  readonly rootEl: HTMLElement;
  destroyed: boolean;
  /** What `api.destroy()` runs. */
  destroyGrid: () => void;

  options: OptionsService<TData>;
  events: EventService<TData>;
  api: GridApi<TData>;
  values: ValueService<TData>;
  columnModel: ColumnModel<TData>;
  rowModel: IRowModel<TData>;
  renderer: GridRenderer<TData>;

  focus: IFocusService<TData>;
  selection: ISelectionService<TData>;
  editing: IEditingService<TData>;
  filters: IFilterManager<TData>;
  sort: ISortController<TData>;
  /** Null when cellSelection is off. */
  range: IRangeService<TData> | null;
  clipboard: IClipboardService<TData>;
  contextMenu: IContextMenuService<TData> | null;
  columnMenu: IColumnMenuService<TData> | null;
  sideBar: ISideBarService<TData> | null;
  find: IFindService<TData> | null;
  undoRedo: IUndoRedoService<TData> | null;
  pagination: IPaginationService<TData> | null;
  columnDrag: IColumnDragService | null;
  /** Row drag-to-reorder (optional service; boot wires it). */
  rowDragService?: {
    beginDrag(node: unknown, e: MouseEvent): void;
    shouldSwallowClick(): boolean;
    canManageReorder(): boolean;
    destroy(): void;
  } | null;
  columnResize: IColumnResizeService | null;
  tooltips: ITooltipService | null;
  /** Absent only in partial test contexts. */
  pending?: PendingService<TData>;
  cellStates?: CellStates<TData>;
  statusBar?: StatusBar<TData>;
  frameworkAdapter: FrameworkAdapter | null;

  /** Schedule a render pass on the next animation frame (idempotent). */
  scheduleRender(): void;
  /** Immediate synchronous render (tests, teardown-sensitive paths). */
  renderNow(): void;
}

/** Range cell paint flags. */
export const RANGE_IN = 1;
export const RANGE_TOP = 2;
export const RANGE_RIGHT = 4;
export const RANGE_BOTTOM = 8;
export const RANGE_LEFT = 16;
export const RANGE_HANDLE = 32;
