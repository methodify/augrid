import type { PinnedPosition, SortDirection } from './base.js';
import type { IRowNode } from './rowNode.js';
import type { IColumn } from './column.js';
import type { GridApi } from './api.js';
import type { PivotCellContext } from './pivot.js';
import type { SparklineOptions } from './sparkline.js';
import type { ColumnParams, ColumnRule, PendingCellInfo } from './cellStates.js';

/* ------------------------------------------------------------------ params */

/** Params common to every callback. */
export interface BaseParams<TData = unknown> {
  /** Grid API. */
  api: GridApi<TData>;
  /** The `context` grid option. */
  context: unknown;
}

/** Params for row-level callbacks. */
export interface RowParams<TData = unknown> extends BaseParams<TData> {
  /** Row data. `undefined` for rows without data, such as client-side group rows. */
  data: TData | undefined;
  /** Row node. */
  node: IRowNode<TData>;
}

/** Params for cell-level callbacks. */
export interface CellParams<TData = unknown> extends RowParams<TData> {
  /** Column of the cell. */
  column: IColumn<TData>;
  /** The column's resolved definition. */
  colDef: ColDef<TData>;
}

/** Params for `valueGetter`. */
export interface ValueGetterParams<TData = unknown> extends CellParams<TData> {
  /** Return another column's value on the same row, through its own `valueGetter`. */
  getValue(colId: string): unknown;
}

/** Params for `valueFormatter`. */
export interface ValueFormatterParams<TData = unknown> extends CellParams<TData> {
  /** Value to format: the pending preview when there is one, else the cell value. */
  value: unknown;
  /** Set when formatting a cell that shows a pending preview. */
  pending?: PendingCellInfo;
}

/** Params for `valueSetter`. */
export interface ValueSetterParams<TData = unknown> extends CellParams<TData> {
  /** Value before the edit. */
  oldValue: unknown;
  /** Parsed value to store. */
  newValue: unknown;
}

/** Params for `valueParser`. */
export interface ValueParserParams<TData = unknown> extends CellParams<TData> {
  /** Value before the edit. */
  oldValue: unknown;
  /** Raw value from the editor or the clipboard, usually a string. */
  newValue: unknown;
}

/** Params for the `editable` callback. */
export interface EditableCallbackParams<TData = unknown> extends CellParams<TData> {
  /**
   * Group and pivot coordinates. Set only for aggregate cells: pivot results, value columns on
   * group rows, group cells, and every cell on a server-side group row.
   */
  pivot?: PivotCellContext<TData>;
}

/** Params for callbacks that style a cell. */
export interface CellClassParams<TData = unknown> extends CellParams<TData> {
  /** The value the cell shows: the pending preview when there is one. */
  value: unknown;
  /** Set when the cell shows a pending preview. */
  pending?: PendingCellInfo;
  /** Displayed row index. */
  rowIndex: number;
}

/**
 * Params for cell renderers. In a full-width or detail row, `column` and `colDef` are `null` and
 * `value` is the row data.
 */
export interface CellRendererParams<TData = unknown> extends CellParams<TData> {
  /** Cell value, or the pending preview when there is one. */
  value: unknown;
  /** Set when the cell shows a pending preview. */
  pending?: PendingCellInfo;
  /** Value after `valueFormatter`, or the value as text. */
  valueFormatted: string;
  /** Displayed row index. */
  rowIndex: number;
  /**
   * Draw this cell again. A class renderer with `refresh()` gets that call; any other renderer is
   * created again.
   */
  refreshCell(): void;
}

/** Address that a cell opens. */
export interface CellLink {
  /**
   * An `http:`, `https:`, or `mailto:` address. A relative one starts from the page's own address.
   * Any other address is ignored, so that data can't run a script or open a local file.
   */
  url: string;
  /** Text to show when the pointer is over the link. */
  tooltip?: string;
  /** Where the grid opens the link. Excel ignores it. Default: `'_self'`. */
  target?: '_self' | '_blank';
}

/** Params for `link`. */
export interface CellLinkParams<TData = unknown> extends CellParams<TData> {
  /** Row data. The callback runs only for rows that have it. */
  data: TData;
  /** Value the cell shows: the pending preview when there is one. */
  value: unknown;
}

/** Params for `tooltipValueGetter`. */
export interface TooltipParams<TData = unknown> extends CellParams<TData> {
  /** Value the cell shows: the pending preview when there is one. */
  value: unknown;
  /** Set when the cell shows a pending preview. `pending.from` is the stored value. */
  pending?: PendingCellInfo;
}

/** Params for header components. */
export interface HeaderParams<TData = unknown> extends BaseParams<TData> {
  /** Column of the header. */
  column: IColumn<TData>;
  /** The column's resolved definition. */
  colDef: ColDef<TData>;
  /** Header label, including the aggregation function when it is shown. */
  displayName: string;
  /**
   * Move to the next sort direction, as a header click does. Pass `true` to keep the sort on other
   * columns.
   */
  progressSort(multi: boolean): void;
}

/* -------------------------------------------------------------- components */

/**
 * Function cell renderer. Return a string, shown as plain text, an HTML element, or `null` for an
 * empty cell.
 */
export type CellRendererFn<TData = unknown> = (
  params: CellRendererParams<TData>,
) => string | HTMLElement | null;

/** Class cell renderer. */
export interface CellRendererComp<TData = unknown> {
  /** Called once. Return the element to place in the cell. */
  init(params: CellRendererParams<TData>): HTMLElement;
  /**
   * Update in place when the same row is drawn again. Return `true` if you handled it, or `false`
   * to create the renderer again. `api.refreshCells()` always creates it again.
   */
  refresh?(params: CellRendererParams<TData>): boolean;
  /** Called when the renderer is removed. */
  destroy?(): void;
}

/**
 * A function, a class whose prototype has `init`, or a framework component wrapped by the framework
 * package.
 */
export type CellRendererDef<TData = unknown> =
  | CellRendererFn<TData>
  | (new () => CellRendererComp<TData>)
  /** Framework component registered by the framework package, such as a React component. */
  | { readonly __frameworkComponent: unknown };

/** Params for `CellEditorComp.init()`. */
export interface CellEditorParams<TData = unknown> extends CellParams<TData> {
  /** Value to edit: the pending preview when there is one, else the stored value. */
  value: unknown;
  /** Printable key that started the edit, or `null`. */
  eventKey: string | null;
  /** Stop editing from inside the editor. Pass `true` to discard the value. */
  stopEditing(cancel?: boolean): void;
  /** The column's `cellEditorParams`. */
  colParams: unknown;
}

/** Cell editor component. */
export interface CellEditorComp<TData = unknown> {
  /** Called once, before the editor is attached. */
  init(params: CellEditorParams<TData>): void;
  /** Return the editor's element. */
  getGui(): HTMLElement;
  /** Return the value to commit, before `valueParser` runs. */
  getValue(): unknown;
  /** Called once, after the element is attached. Set focus here. */
  afterGuiAttached?(): void;
  /** Return `true` to abort the edit before it starts. */
  isCancelBeforeStart?(): boolean;
  /** Return `true` to discard the value when editing stops. */
  isCancelAfterEnd?(): boolean;
  /** Return `true` to show the editor in a popup over the cell. */
  isPopup?(): boolean;
  /** Called when editing stops. */
  destroy?(): void;
  /**
   * Set focus on the editor. Used in full-row editing. Without it, the grid focuses the first
   * input, select, or textarea.
   */
  focusIn?(): void;
}

/**
 * Built-in cell editors. `select` takes its choices from `cellEditorParams: { values: [...] }`.
 * A stored
 * value that is not among them is kept as an extra choice. `largeText` always opens in a popup, where
 * Shift+Enter inserts a line break.
 */
export type ProvidedCellEditor =
  | 'text'
  | 'number'
  | 'date'
  | 'select'
  | 'checkbox'
  | 'largeText';

/**
 * A built-in editor name, an editor class, or a framework component wrapped by the framework
 * package.
 */
export type CellEditorDef<TData = unknown> =
  | ProvidedCellEditor
  | (new () => CellEditorComp<TData>)
  | { readonly __frameworkComponent: unknown };

/** Header component. */
export interface HeaderComp<TData = unknown> {
  /** Called once. Return the element to place in the header cell. */
  init(params: HeaderParams<TData>): HTMLElement;
  /**
   * Update in place. Not implemented yet. The grid creates the component again on every header
   * refresh.
   */
  refresh?(params: HeaderParams<TData>): boolean;
  /** Called when the component is removed. */
  destroy?(): void;
}

/** Params for tooltip components. */
export interface TooltipCompParams<TData = unknown> extends TooltipParams<TData> {
  /** Text from `tooltipField` or `tooltipValueGetter`, or `null` when the column sets neither. */
  tip: string | null;
  /** Displayed row index. */
  rowIndex: number;
}

/**
 * Tooltip component. It supplies the content. The grid controls the delay, position, and lifecycle.
 */
export interface TooltipComp<TData = unknown> {
  /** Return the element to show in the tooltip. */
  init(params: TooltipCompParams<TData>): HTMLElement;
  /** Called when the tooltip closes. */
  destroy?(): void;
}

/** Shape of `autoGroupColumnDef.cellRendererParams`. */
export interface AutoGroupCellRendererParams<TData = unknown> {
  /**
   * Render the key inside a group cell. The grid keeps the chevron, indent, and child count.
   * `value` is the raw key and `valueFormatted` the default text, including the total row label.
   * Return `null` to keep the default text. Must be a function, not a component. Not used with
   * `groupDisplayType: 'groupRows'`.
   */
  innerRenderer?: (params: CellRendererParams<TData>) => string | HTMLElement | null;
  /**
   * Show the number of rows in each group after its key. Also applies with
   * `groupDisplayType: 'groupRows'`. Default: `true`.
   */
  showChildCount?: boolean;
}

/* -------------------------------------------------------------- aggregation */

/** Params for a custom aggregation function. */
export interface AggFuncParams<TData = unknown> {
  /**
   * Values of the filtered leaf rows under the group, and in the pivot bucket when pivoting. With
   * tree data, the values of the row itself and of all rows below it.
   */
  values: unknown[];
  /** Id of the value column. */
  colId: string;
  /** Group being aggregated. */
  rowNode: IRowNode<TData>;
  /** Grid API. */
  api: GridApi<TData>;
  /** The `context` grid option. */
  context: unknown;
}

/** Custom aggregation function. Return the aggregate value. */
export type AggFunc<TData = unknown> = (params: AggFuncParams<TData>) => unknown;

/**
 * Built-in aggregation functions. `sum`, `min`, `max`, and `avg` use only values of type number.
 * `count` counts every filtered leaf row, including blanks.
 */
export type ProvidedAggFunc = 'sum' | 'min' | 'max' | 'count' | 'avg' | 'first' | 'last';

/* ------------------------------------------------------------------- coldef */

/** Class names for a cell: a string, an array, or a callback. */
export type CellClassValue<TData = unknown> =
  | string
  | string[]
  | ((params: CellClassParams<TData>) => string | string[] | null | undefined);

/**
 * Column definition. Width, visibility, pinning, sort, grouping, pivot, and aggregation properties
 * set the initial state. When you replace `columnDefs`, a column with the same id keeps its live
 * state.
 */
export interface ColDef<TData = unknown> {
  /** Field of the row data to show. Supports dot paths such as `'address.city'`. */
  field?: string;
  /** Unique column id. Default: `field`, or a generated id when there is no `field`. */
  colId?: string;
  /** Header label. Default: `field` in readable form, or the column id. */
  headerName?: string;
  /** Browser tooltip for the header cell. Plain text. */
  headerTooltip?: string;
  /** Hide this column's header menu button. Default: `false`. */
  suppressHeaderMenuButton?: boolean;
  /**
   * Excel number format for this column on Excel export, such as `'#,##0.00'` or `'0.0%'`. Date
   * columns default to `yyyy-mm-dd`. Other columns default to General.
   */
  excelNumberFormat?: string;
  /**
   * Name or names of `columnTypes` entries to merge in. Later names override earlier ones. Set it
   * on the column itself: it is ignored in `defaultColDef`.
   */
  type?: string | string[];

  /** Initial width in px. Default: `200`. */
  width?: number;
  /** Minimum width in px. Default: `40`. */
  minWidth?: number;
  /** Maximum width in px. Default: `10000`. */
  maxWidth?: number;
  /**
   * Share of the free horizontal space. Overrides `width`. Applies to unpinned columns. Resizing
   * the column clears it.
   */
  flex?: number;
  /** Hide the column initially. Default: `false`. */
  hide?: boolean;
  /** Pin the column initially. `true` means `'left'`. Default: not pinned. */
  pinned?: PinnedPosition | boolean;
  /**
   * Block pinning changes from the menus, dragging, and `api.setColumnsPinned()`.
   * `api.applyColumnState()` still changes it. Default: `false`.
   */
  lockPinned?: boolean;
  /**
   * Block moving this column by dragging and with `api.moveColumns()`. `'left'` and `'right'` also
   * hold it at the start or end of the columns, and no column can move past it. With `true`, other
   * columns can. Default: `false`.
   */
  lockPosition?: boolean | 'left' | 'right';
  /**
   * Block visibility changes from the columns tool panel, the header menu, and
   * `api.setColumnsVisible()`. `api.applyColumnState()` still changes it. Default: `false`.
   */
  lockVisible?: boolean;
  /** Block moving this column by dragging and with `api.moveColumns()`. Default: `false`. */
  suppressMovable?: boolean;
  /**
   * Let users resize the column by dragging or double-clicking the header edge. Default: `true`.
   */
  resizable?: boolean;

  /**
   * Let users sort by this column from the header. `api.setSortModel()` works either way.
   * Default: `true`.
   */
  sortable?: boolean;
  /** Initial sort direction. Default: `null`. */
  sort?: SortDirection;
  /** Initial priority among sorted columns, lowest first. Default: `null`. */
  sortIndex?: number | null;
  /**
   * Directions a header click steps through. The header menu ignores it.
   * Default: `['asc', 'desc', null]`.
   */
  sortingOrder?: SortDirection[];
  /**
   * Compare two values for sorting. Return the ascending order: the grid reverses it for descending
   * sorts. Client-side row model only.
   */
  comparator?: (
    a: unknown,
    b: unknown,
    nodeA: IRowNode<TData>,
    nodeB: IRowNode<TData>,
    isDescending: boolean,
  ) => number;

  /**
   * Filter to use. `true` picks number, date, or text from the cell data type. Pass a `FilterComp`
   * class for a custom filter. Default: no filter.
   */
  filter?: boolean | 'text' | 'number' | 'date' | 'set' | (new () => unknown);
  /**
   * Params for a custom filter component, passed as `colParams`. The built-in filters ignore them.
   * When the contents change, the grid creates a new filter instance.
   */
  filterParams?: unknown;
  /**
   * Show or hide this column's floating filter, overriding the grid option. The column also needs a
   * `filter`. Default: the `floatingFilter` grid option.
   */
  floatingFilter?: boolean;
  /** Exclude this column from quick filter matching. Default: `false`. */
  suppressQuickFilter?: boolean;

  /**
   * Allow editing, for the whole column or per cell. Edits to aggregate cells dispatch
   * `cellEditRequest` and never change data. Default: `false`.
   */
  editable?: boolean | ((params: EditableCallbackParams<TData>) => boolean);
  /**
   * Editor to use. Default: the `number`, `date`, or `checkbox` editor by cell data type, else
   * `text`.
   */
  cellEditor?: CellEditorDef<TData>;
  /**
   * Params for the editor, passed as `colParams`. Of the built-in editors, only `select` reads
   * them, as `{ values: [...] }`.
   */
  cellEditorParams?: unknown;
  /** Show the editor in a popup over the cell. Default: `false`. */
  cellEditorPopup?: boolean;
  /**
   * Start editing this column on a single click. `false` opts out of the grid option.
   * Default: the `singleClickEdit` grid option.
   */
  singleClickEdit?: boolean;

  /**
   * Compute the cell value. A string is a data path, not an expression. Ignored on group rows for
   * columns that have an aggregated value.
   */
  valueGetter?: string | ((params: ValueGetterParams<TData>) => unknown);
  /**
   * Convert the value to display text. It does not affect sorting, column filters, or copied
   * values.
   */
  valueFormatter?: (params: ValueFormatterParams<TData>) => string;
  /**
   * Store an edited value. Return `true` if the data changed. Without it, the grid writes to
   * `field`.
   */
  valueSetter?: (params: ValueSetterParams<TData>) => boolean;
  /**
   * Convert the raw editor or clipboard text to a value. Default: numbers, booleans, and dates are
   * parsed by cell data type. Other text is kept.
   */
  valueParser?: (params: ValueParserParams<TData>) => unknown;

  /**
   * Render the cell content. Function and class renderers run in grid-owned cells. Not supported in
   * `autoGroupColumnDef`.
   */
  cellRenderer?: CellRendererDef<TData>;
  /**
   * Make each cell a link: return its address, or `null` for no link. The cell still shows its
   * value. The Excel export writes the link too, also for a column with a `cellRenderer`, which
   * draws its own cells. Not used in group columns, pivot result columns, and total rows.
   */
  link?: (params: CellLinkParams<TData>) => string | CellLink | null | undefined;
  /**
   * Render the cells as sparklines. Series marks need an array value and scalar marks a number:
   * compute one with `valueGetter` if needed. Takes precedence over `cellRenderer`.
   */
  sparkline?: SparklineOptions;
  /**
   * `autoGroupColumnDef` takes `AutoGroupCellRendererParams` here. For other columns, the grid does
   * not pass these to the renderer as params: read them from `params.colDef.cellRendererParams`.
   */
  cellRendererParams?: unknown;
  /** Class names to add to each cell. */
  cellClass?: CellClassValue<TData>;
  /** Class names to add when their callback returns `true`. */
  cellClassRules?: Record<string, (params: CellClassParams<TData>) => boolean>;
  /**
   * Inline styles for each cell. A style that a later call leaves out is cleared.
   */
  cellStyle?:
    | Partial<CSSStyleDeclaration>
    | ((params: CellClassParams<TData>) => Partial<CSSStyleDeclaration> | null | undefined);
  /**
   * Named states for each cell, such as `['pinned', 'over']`. The grid writes them to the element
   * as `data-au-state`. The `cellStates` grid option sets how each looks.
   */
  cellState?:
    | string
    | string[]
    | ((params: CellClassParams<TData>) => string | string[] | null | undefined);
  /**
   * Draw a thin bar along the foot of the cell, from 0 to 1. Return `null` or 0 for no bar.
   * `--au-cell-meter-color` and `--au-cell-meter-height` style it.
   */
  cellMeter?: (params: CellClassParams<TData>) => number | null | undefined;
  /**
   * Background for the column's header and cells. Row and range tints paint over it. A callback
   * runs again when the displayed columns change, when a column group opens or closes, and on
   * `api.refreshHeader()`.
   */
  columnGround?: string | ((params: ColumnParams<TData>) => string | null | undefined);
  /**
   * Vertical rule along the column, unbroken from the header to the last row. A callback runs
   * again when the displayed columns change, when a column group opens or closes, and on
   * `api.refreshHeader()`.
   */
  columnRule?: ColumnRule | ((params: ColumnParams<TData>) => ColumnRule | null | undefined);
  /**
   * Flash a cell when an edit or a transaction changes its value. `false` opts out of the grid option. Default: the
   * `enableCellChangeFlash` grid option.
   */
  enableCellChangeFlash?: boolean;
  /**
   * Data field to show as the cell tooltip. Takes precedence over `tooltipValueGetter`. Ignored for
   * pivot result columns.
   */
  tooltipField?: string;
  /** Return the cell tooltip text. Return `null` or `''` for no tooltip. */
  tooltipValueGetter?: (params: TooltipParams<TData>) => string | null | undefined;
  /**
   * Component for the tooltip content. When `tooltipField` or `tooltipValueGetter` is set, its text
   * decides whether the tooltip shows and reaches the component as `tip`. Otherwise, the tooltip
   * shows on every cell.
   */
  tooltipComponent?: (new () => TooltipComp<TData>) | { readonly __frameworkComponent: unknown };
  /**
   * Fit the row height to this column's content, at least the default row height. `getRowHeight` takes precedence. Client-side row model only. Default: `false`.
   */
  autoHeight?: boolean;
  /**
   * Wrap long text onto several lines. Combine it with `autoHeight` to fit the row to the text.
   * Default: `false`.
   */
  wrapText?: boolean;
  /**
   * Show a row drag handle in this column's cells. With `rowDragManaged`, the handle is hidden
   * while the grid can't reorder rows. Default: `false`.
   */
  rowDrag?: boolean;
  /** Number of columns the cell covers, clipped to its pinned or center region. Default: `1`. */
  colSpan?: (params: CellClassParams<TData>) => number;
  /**
   * Number of rows the cell covers. It paints over the rows below, as long as its first row is at
   * most 100 rows above the rendered rows. Default: `1`.
   */
  rowSpan?: (params: CellClassParams<TData>) => number;

  /**
   * Component for the header content. It replaces the label, sort indicator, and overline. Sort
   * through `params.progressSort()`.
   */
  headerComponent?: (new () => HeaderComp<TData>) | { readonly __frameworkComponent: unknown };
  /** Class names to add to the header cell. */
  headerClass?: string | string[];
  /**
   * Small line above the header label. If any displayed column sets it, the column header row grows
   * by `headerOverlineHeight`. A callback runs again when the displayed columns change, when a
   * column group opens or closes, and on `api.refreshHeader()`.
   */
  headerOverline?: string | ((params: ColumnParams<TData>) => string | null | undefined);

  /**
   * Group rows by this column. The column itself is hidden while it is grouped. Client-side and
   * server-side row models. Default: `false`.
   */
  rowGroup?: boolean;
  /**
   * Position among the row group columns, lowest first. It has no effect without `rowGroup: true`.
   */
  rowGroupIndex?: number | null;
  /**
   * Use this column's values as column headers in pivot mode. Client-side row model only.
   * Default: `false`.
   */
  pivot?: boolean;
  /** Position among the pivot columns, lowest first. It has no effect without `pivot: true`. */
  pivotIndex?: number | null;
  /**
   * Aggregate this column for group rows and pivot results: a built-in name, a name from
   * `aggFuncs`, or a function. The server-side row model passes it to the datasource instead of
   * aggregating.
   */
  aggFunc?: ProvidedAggFunc | AggFunc<TData> | string | null;
  /**
   * Data type, which sets the default editor, parser, filter, and alignment. `false` means
   * `'object'`. Default: inferred from the first row with the client-side row model, else `'text'`.
   */
  cellDataType?: 'text' | 'number' | 'date' | 'boolean' | 'object' | false;
  /**
   * Show this column only while the column group around it is open, or only while it is closed. Left
   * out, the column always shows. The group header gets a button when its open and closed forms both
   * have a column to show. It doesn't change whether the column is hidden: a hidden column stays
   * hidden either way.
   */
  columnGroupShow?: 'open' | 'closed';
}

/**
 * Column group definition: a header above several columns. To let users open and close the group,
 * set `columnGroupShow` on some of its children.
 */
export interface ColGroupDef<TData = unknown> {
  /**
   * Group id, for `api.setColumnGroupOpened()`, `columnGroupOpened`, and saved state. Default: made
   * from the header labels of the group and the groups above it. Set it when labels can change.
   */
  groupId?: string;
  /**
   * Whether a group with `columnGroupShow` children starts open. A later change to `columnDefs`
   * doesn't open or close a group that already exists. Default: `false`.
   */
  openByDefault?: boolean;
  /** Show this nested group only while its parent group is open, or only while it is closed. */
  columnGroupShow?: 'open' | 'closed';
  /** Header label. Default: `''`. */
  headerName?: string;
  /** Class names to add to the group header cell. */
  headerClass?: string | string[];
  /** Columns and nested groups under this header. */
  children: (ColDef<TData> | ColGroupDef<TData>)[];
}

/** An entry of `columnDefs`: a column or a column group. */
export type ColDefOrGroup<TData = unknown> = ColDef<TData> | ColGroupDef<TData>;

/** Return whether a column definition is a column group. */
export function isColGroupDef<TData>(def: ColDefOrGroup<TData>): def is ColGroupDef<TData> {
  return (def as ColGroupDef<TData>).children !== undefined;
}
