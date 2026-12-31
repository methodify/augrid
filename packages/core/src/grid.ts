import { holdRows, whenRowsRefreshed } from './rows/rowModel.js';
import { followRows } from './interaction/followRows.js';
import type { GridOptions } from './types/gridOptions.js';
import type { GridApi } from './types/api.js';
import type { GridContext } from './context.js';
import { OptionsService } from './options.js';
import { EventService } from './events/eventService.js';
import { ValueService } from './values/valueService.js';
import { ColumnModel } from './columns/columnModel.js';
import { ClientSideRowModel } from './rows/clientSideRowModel.js';
import { InfiniteRowModel } from './rows/infiniteRowModel.js';
import { ServerSideRowModel } from './rows/serverSideRowModel.js';
import { GridRenderer } from './render/renderer.js';
import { applyGridState, createGridApi } from './gridApi.js';
import { injectStyles, applyTheme } from './style/theme.js';
import { nextId } from './utils/general.js';

import { FocusService } from './interaction/focusService.js';
import { SelectionService } from './interaction/selectionService.js';
import { RangeService } from './interaction/rangeService.js';
import { EditingService } from './interaction/editingService.js';
import { ClipboardService } from './interaction/clipboardService.js';
import { ContextMenuService } from './interaction/contextMenuService.js';
import { ColumnMenuService } from './interaction/columnMenuService.js';
import { SideBarService } from './features/sideBar/sideBarService.js';
import { FindService } from './features/findService.js';
import { RowDragService } from './interaction/rowDragService.js';
import { SparklineInteraction } from './features/sparkline/sparklineInteraction.js';
import { ColumnDragService } from './interaction/columnDragService.js';
import { ColumnResizeService } from './interaction/columnResizeService.js';
import { FilterManager } from './features/filters/filterManager.js';
import { SortController } from './features/sortController.js';
import { HostUndoRedo, UndoRedoService } from './features/undoRedo.js';
import { PaginationService } from './features/pagination.js';
import { TooltipService } from './features/tooltips.js';
import { CellStates } from './features/cellStates.js';
import { PendingService } from './features/pendingService.js';
import { StatusBar } from './features/statusBar.js';
import { StateWatcher } from './features/stateWatcher.js';

/**
 * Composition root. Boot order matters: options/events → value/column/row
 * models → renderer → interaction services → start.
 */
export class Grid<TData = unknown> {
  readonly api: GridApi<TData>;
  private ctx: GridContext<TData>;

  constructor(hostEl: HTMLElement, options: GridOptions<TData>) {
    const root = hostEl.getRootNode();
    injectStyles(root instanceof ShadowRoot ? root : document);

    const ctx = {
      gridId: nextId('au-grid'),
      rootEl: undefined as unknown as HTMLElement,
      destroyed: false,
    } as unknown as GridContext<TData>;
    this.ctx = ctx;

    ctx.options = new OptionsService<TData>(options);
    ctx.events = new EventService<TData>();
    ctx.api = this.api = createGridApi(ctx);
    ctx.values = new ValueService(ctx);
    ctx.columnModel = new ColumnModel(ctx);
    ctx.scheduleRender = () => ctx.renderer?.schedule();
    ctx.renderNow = () => ctx.renderer?.renderNow();

    // Interaction/features that the models call into must exist before boot.
    ctx.sort = new SortController(ctx);
    ctx.filters = new FilterManager(ctx);

    const rowModelType = ctx.options.get('rowModelType');
    ctx.rowModel =
      rowModelType === 'infinite'
        ? new InfiniteRowModel(ctx)
        : rowModelType === 'serverSide'
          ? new ServerSideRowModel(ctx)
          : new ClientSideRowModel(ctx);

    ctx.columnModel.setColumnDefs(ctx.options.get('columnDefs') ?? []);
    ctx.pending = new PendingService(ctx);
    ctx.cellStates = new CellStates(ctx);

    ctx.renderer = new GridRenderer(ctx, hostEl);
    (ctx as { rootEl: HTMLElement }).rootEl = ctx.renderer.eRoot;
    applyTheme(ctx.renderer.eRoot, ctx.options.get('theme'));

    ctx.selection = new SelectionService(ctx);
    ctx.focus = new FocusService(ctx);
    ctx.editing = new EditingService(ctx);
    const cellSel = ctx.options.get('cellSelection');
    ctx.range = cellSel ? new RangeService(ctx) : null;
    ctx.clipboard = new ClipboardService(ctx);
    ctx.contextMenu = new ContextMenuService(ctx);
    ctx.columnMenu = new ColumnMenuService(ctx);
    const undoRedo = ctx.options.get('undoRedoCellEditing');
    ctx.undoRedo =
      undoRedo === 'host' ? new HostUndoRedo(ctx) : undoRedo === true ? new UndoRedoService(ctx) : null;
    ctx.pagination = ctx.options.is('pagination') ? new PaginationService(ctx) : null;
    // Before any listener of the application. With pages, the pagination does it once it knows the page.
    ctx.events.addEventListener('modelUpdated', () => {
      if (!ctx.pagination) followRows(ctx);
    });
    ctx.columnDrag = new ColumnDragService(ctx);
    ctx.columnResize = new ColumnResizeService(ctx);
    ctx.tooltips = new TooltipService(ctx);
    ctx.sideBar = new SideBarService(ctx, ctx.renderer.getSideBarHost());
    ctx.find = new FindService(ctx);
    ctx.rowDragService = new RowDragService(ctx) as unknown as typeof ctx.rowDragService;
    this.sparklineInteraction = new SparklineInteraction(ctx);
    ctx.frameworkAdapter = null;

    ctx.destroyGrid = () => this.destroy();

    // Bridge events to GridOptions `onXxx` callbacks (looked up per dispatch so
    // updated options keep working).
    ctx.events.addGlobalListener((type, event) => {
      const cb = (ctx.options.raw() as Record<string, unknown>)[
        'on' + type.charAt(0).toUpperCase() + type.slice(1)
      ];
      if (typeof cb === 'function') cb(event);
    });

    // enableCellChangeFlash: flash a cell when its value changes, when enabled
    // grid-wide or on the changed column's colDef (colDef `false` opts out of
    // the grid-wide setting). Transactions call renderer.flashChangedCells().
    ctx.events.addEventListener('cellValueChanged', (e) => {
      const colFlash = e.colDef?.enableCellChangeFlash;
      const enabled = colFlash === true || (ctx.options.is('enableCellChangeFlash') && colFlash !== false);
      if (enabled && e.node?.id != null) {
        ctx.renderer.flashCells(new Set([e.node.id]), new Set([e.colId]));
      }
    });

    this.lastRowHeight = ctx.options.get('rowHeight') ?? 32;
    this.lastHeaderHeight = ctx.options.get('headerHeight') ?? 36;
    ctx.options.onChanged = (keys) => this.onOptionsChanged(keys);

    // Apply initial state before first data; expansion and page need the rows.
    const initialState = ctx.options.get('initialState');
    if (initialState) applyGridState(ctx, { ...initialState, expandedGroups: undefined, pagination: undefined }, 'initialState');

    ctx.rowModel.start();
    if (initialState) {
      const { expandedGroups, pagination } = initialState;
      applyGridState(ctx, { expandedGroups, pagination }, 'initialState');
    }
    ctx.pagination?.mountPanel(ctx.renderer.getPagingContainer());
    if (ctx.options.get('statusBar')) ctx.statusBar = new StatusBar(ctx, ctx.renderer.getStatusBarHost());
    ctx.renderer.markHeaderDirty();
    ctx.renderer.renderNow();

    this.stateWatcher = new StateWatcher(ctx);
    ctx.events.dispatch({
      type: 'gridReady',
      api: ctx.api,
      context: ctx.options.get('context'),
    });
  }

  getContext(): GridContext<TData> {
    return this.ctx;
  }

  private lastRowHeight = 32;
  private lastHeaderHeight = 36;
  private sparklineInteraction: SparklineInteraction<TData> | null = null;
  private stateWatcher: StateWatcher<TData> | null = null;

  private onOptionsChanged(keys: (keyof GridOptions<TData>)[]): void {
    const ctx = this.ctx;
    const has = (k: keyof GridOptions<TData>) => keys.includes(k);

    // Several of these can change at once, and each asks for a refresh.
    holdRows(ctx.rowModel, () => {
      if (has('columnDefs') || has('defaultColDef') || has('columnTypes')) {
        ctx.columnModel.setColumnDefs(ctx.options.get('columnDefs') ?? []);
        ctx.filters.onColumnDefsChanged();
        ctx.rowModel.refreshModel?.('group');
        ctx.renderer.markHeaderDirty();
        // Column definition changes must invalidate already-rendered body cells
        // (formatters/renderers/classes may all have changed).
        ctx.renderer.refreshCells();
      }
      if (has('autoGroupColumnDef')) {
        ctx.columnModel.invalidate();
        // The definition can carry a comparator, which matters while sorted.
        if (ctx.columnModel.getAutoGroupColumns().some((c) => c.sort != null)) ctx.rowModel.refreshModel?.('sort');
        ctx.renderer.markHeaderDirty();
        ctx.renderer.refreshCells();
      }
      if (has('rowData')) {
        const data = ctx.options.get('rowData');
        if (data && ctx.rowModel.setRowData) ctx.rowModel.setRowData(data);
      }
      if (has('pinnedTopRowData') || has('pinnedBottomRowData')) {
        ctx.rowModel.refreshPinnedRows?.();
      }
      if (has('quickFilterMatchesFormatted') && ctx.options.get('quickFilterText') && ctx.rowModel.type === 'clientSide') {
        ctx.rowModel.onFilterChanged();
      }
      if (has('aggFuncs') || has('suppressAggFuncInHeader')) {
        ctx.rowModel.refreshModel?.('aggregate');
        ctx.renderer.markHeaderDirty();
      }
      if (has('masterDetail')) {
        ctx.rowModel.refreshModel?.('flatten');
        ctx.renderer.refreshCells(); // the arrows
      }
      if (has('quickFilterText')) {
        ctx.rowModel.onFilterChanged();
        this.stateWatcher?.mark('quickFilter');
      }
      if (has('pivotMode')) {
        ctx.columnModel.invalidate();
        ctx.rowModel.refreshModel?.('group');
        ctx.renderer.markHeaderDirty();
        whenRowsRefreshed(ctx.rowModel, () =>
          ctx.events.dispatch({ type: 'pivotModeChanged', api: ctx.api, context: ctx.options.get('context') }),
        );
      }
      if (has('groupDisplayType') || has('groupTotalRow') || has('grandTotalRow') || has('groupDefaultExpanded') || has('treeData') || has('getDataPath')) {
        ctx.columnModel.invalidate();
        ctx.rowModel.refreshModel?.('group');
        ctx.renderer.markHeaderDirty();
      }
    });
    if (has('theme')) {
      applyTheme(ctx.renderer.eRoot, ctx.options.get('theme'));
    }
    // Compare resolved heights, not keys: inline theme objects change identity
    // on every wrapper render without changing geometry.
    const rowHeight = ctx.options.get('rowHeight') ?? 32;
    const headerHeight = ctx.options.get('headerHeight') ?? 36;
    if (rowHeight !== this.lastRowHeight) {
      this.lastRowHeight = rowHeight;
      ctx.rowModel.resetRowHeights?.();
      ctx.renderer.resetMeasuredHeights();
      ctx.pagination?.onRowHeightChanged();
    } else if (has('getRowHeight')) {
      ctx.rowModel.refreshModel?.('flatten');
    }
    if (headerHeight !== this.lastHeaderHeight) {
      this.lastHeaderHeight = headerHeight;
      ctx.renderer.markHeaderDirty();
    }
    if (has('pagination')) {
      if (ctx.options.is('pagination') && !ctx.pagination) {
        ctx.pagination = new PaginationService(ctx);
        ctx.pagination.mountPanel(ctx.renderer.getPagingContainer());
      } else if (!ctx.options.is('pagination') && ctx.pagination) {
        ctx.pagination.destroy();
        ctx.pagination = null;
        ctx.rowModel.clearPageWindow?.();
        followRows(ctx);
      }
    }
    if (has('paginationPageSize')) {
      ctx.pagination?.setPageSize(ctx.options.get('paginationPageSize') ?? 100);
    }
    if (has('pagination')) this.stateWatcher?.mark('pagination');
    if (has('cellSelection')) {
      const want = !!ctx.options.get('cellSelection');
      if (want && !ctx.range) ctx.range = new RangeService(ctx);
      else if (!want && ctx.range) {
        ctx.range.destroy();
        ctx.range = null;
      }
    }
    if (has('cellSelectionFollowsRows')) {
      ctx.focus.rememberRow();
      ctx.range?.rememberRows();
    }
    if (has('rowSelection')) {
      ctx.columnModel.invalidate();
      ctx.renderer.markHeaderDirty();
    }
    if (has('datasource') || has('serverSideDatasource')) ctx.rowModel.onDatasourceChanged?.();
    if (has('loading')) {
      ctx.renderer.showOverlay(null);
    }
    if (has('rowClass') || has('rowClassRules') || has('getRowClass') || has('getRowStyle')) ctx.renderer.refreshRowStyles();
    if (has('floatingFilter') || has('floatingFiltersHeight')) {
      ctx.renderer.markHeaderDirty();
    }
    if (has('sideBar')) {
      ctx.sideBar?.destroy();
      ctx.sideBar = new SideBarService(ctx, ctx.renderer.getSideBarHost());
    }
    if (has('cellStates')) ctx.renderer.refreshCells();
    if (has('headerOverlineHeight')) ctx.renderer.markHeaderDirty();
    if (has('statusBar')) {
      ctx.statusBar?.destroy();
      ctx.statusBar = ctx.options.get('statusBar')
        ? new StatusBar(ctx, ctx.renderer.getStatusBarHost())
        : undefined;
    }
    if (has('suppressHeaderMenuButton')) {
      ctx.renderer.markHeaderDirty();
    }
    ctx.scheduleRender();
  }

  destroy(): void {
    const ctx = this.ctx;
    if (ctx.destroyed) return;
    this.stateWatcher?.flush(); // a change made just before teardown still reports
    this.stateWatcher?.destroy();
    ctx.destroyed = true;
    ctx.options.onChanged = null;
    ctx.events.dispatch({
      type: 'gridPreDestroyed',
      api: ctx.api,
      context: ctx.options.get('context'),
    });
    this.sparklineInteraction?.destroy();
    ctx.find?.destroy();
    ctx.rowDragService?.destroy();
    ctx.sideBar?.destroy();
    ctx.statusBar?.destroy();
    ctx.tooltips?.destroy();
    ctx.columnResize?.destroy();
    ctx.columnDrag?.destroy();
    ctx.pagination?.destroy();
    ctx.undoRedo?.destroy();
    ctx.columnMenu?.destroy();
    ctx.contextMenu?.destroy();
    ctx.clipboard.destroy();
    ctx.range?.destroy();
    ctx.editing.destroy();
    ctx.focus.destroy();
    ctx.selection.destroy();
    ctx.filters.destroy();
    ctx.sort.destroy();
    ctx.rowModel.destroy();
    ctx.renderer.destroy();
    ctx.events.destroy();
  }
}

/** Create a grid attached to `el`. Returns the GridApi. */
export function createGrid<TData = unknown>(
  el: HTMLElement,
  options: GridOptions<TData>,
): GridApi<TData> {
  const grid = new Grid<TData>(el, options);
  return grid.api;
}
