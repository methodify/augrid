import type { GridApi, CsvExportParams, RowDataTransaction, RowDataTransactionResult } from './types/api.js';
import type { GridContext } from './context.js';
import type { GridOptions } from './types/gridOptions.js';
import type { GridState, CellPosition, CellRange, ColumnStateItem, PinnedPosition, RowPinnedPosition, SortModelItem } from './types/base.js';
import type { IRowNode } from './types/rowNode.js';
import type { RowNode } from './rows/rowNode.js';
import type { ClientSideRowModel } from './rows/clientSideRowModel.js';
import type { FilterModel, FilterModelMap } from './types/filter.js';
import type { GridEventListener, GridEventName } from './types/events.js';
import { exportCsv, downloadCsv } from './features/csvExport.js';
import {
  buildMultiSheetWorkbook,
  downloadWorkbook,
  exportExcel,
  sheetPayload,
} from './features/excel/excelExport.js';
import { summarizeRanges } from './features/rangeStats.js';
import { holdRows } from './rows/rowModel.js';
import { buildPivotCellContext } from './values/pivotContext.js';

/** Apply the parts of a saved state that are present. */
export function applyGridState<TData>(ctx: GridContext<TData>, state: GridState, source: string): void {
  if (state.pivotMode !== undefined && state.pivotMode !== ctx.columnModel.isPivotMode())
    ctx.options.update({ pivotMode: state.pivotMode } as Partial<GridOptions<TData>>);
  holdRows(ctx.rowModel, () => {
    if (state.columns) ctx.columnModel.applyColumnState({ state: state.columns, applyOrder: true }, source);
    if (state.filter) ctx.filters.setModel(state.filter as FilterModelMap, source);
    if (state.quickFilter !== undefined)
      ctx.options.update({ quickFilterText: state.quickFilter } as Partial<GridOptions<TData>>);
    if (state.expandedGroups)
      (ctx.rowModel as ClientSideRowModel<TData>).setExpandedGroupPaths?.(state.expandedGroups);
  });
  if (state.columnGroups) ctx.columnModel.setGroupsOpened(state.columnGroups, source);
  if (state.pagination) ctx.pagination?.restore(state.pagination.page, state.pagination.pageSize);
}

/** Concrete GridApi implementation — thin delegation over the context. */
export function createGridApi<TData>(ctx: GridContext<TData>): GridApi<TData> {
  let destroyed = false;
  const csm = () => ctx.rowModel as ClientSideRowModel<TData>;

  const api: GridApi<TData> = {
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      (ctx as { __destroyGrid?: () => void }).__destroyGrid?.();
    },
    isDestroyed: () => destroyed || ctx.destroyed,

    setGridOption(key, value) {
      ctx.options.update({ [key]: value } as Partial<GridOptions<TData>>);
    },
    updateGridOptions(options) {
      ctx.options.update(options);
    },
    getGridOption(key) {
      return ctx.options.get(key);
    },

    addEventListener<K extends GridEventName>(type: K, listener: GridEventListener<K, TData>) {
      ctx.events.addEventListener(type, listener);
    },
    removeEventListener<K extends GridEventName>(type: K, listener: GridEventListener<K, TData>) {
      ctx.events.removeEventListener(type, listener);
    },

    applyTransaction(tx: RowDataTransaction<TData>): RowDataTransactionResult<TData> | null {
      return ctx.rowModel.applyTransaction?.(tx) ?? null;
    },
    applyTransactionAsync(tx, callback) {
      csm().applyTransactionAsync?.(tx, callback);
    },
    flushAsyncTransactions() {
      csm().flushAsyncTransactions?.();
    },
    getRowNode(id: string) {
      return ctx.rowModel.getRowNode(id);
    },
    getDisplayedRowCount() {
      return ctx.rowModel.getRowCount();
    },
    getDisplayedRowAtIndex(index: number) {
      return ctx.rowModel.getRow(index);
    },
    forEachNode(fn) {
      ctx.rowModel.forEachNode(fn as (node: RowNode<TData>, index: number) => void);
    },
    forEachLeafNode(fn) {
      ctx.rowModel.forEachLeafNode?.(fn as (node: RowNode<TData>) => void);
    },
    forEachNodeAfterFilter(fn) {
      ctx.rowModel.forEachNodeAfterFilter?.(fn as (node: RowNode<TData>, index: number) => void);
    },
    forEachNodeAfterFilterAndSort(fn) {
      ctx.rowModel.forEachNodeAfterFilterAndSort?.(fn as (node: RowNode<TData>, index: number) => void);
    },
    getPinnedRow(pinned, index) {
      return csm().getPinnedRow?.(pinned, index);
    },
    refreshClientSideRowModel(step) {
      ctx.rowModel.refreshModel?.(step ?? 'group');
    },
    refreshInfiniteCache(params) {
      const range =
        params && (params.fromRow != null || params.toRow != null)
          ? { fromRow: params.fromRow ?? 0, toRow: params.toRow ?? Number.MAX_SAFE_INTEGER }
          : undefined;
      ctx.rowModel.refreshCache?.(range);
    },
    purgeInfiniteCache() {
      ctx.rowModel.purgeCache?.();
    },
    refreshServerSideStore(params) {
      return (
        ctx.rowModel.refreshStores?.(params) ??
        Promise.resolve({ status: 'complete', blockCount: 0, failures: [], superseded: [] })
      );
    },

    getColumn(colId: string) {
      return ctx.columnModel.getColumn(colId);
    },
    getColumns() {
      return ctx.columnModel.getPrimaryColumns();
    },
    getDisplayedColumns() {
      return ctx.columnModel.getDisplayedColumns();
    },
    getColumnState(): ColumnStateItem[] {
      return ctx.columnModel.getColumnState();
    },
    applyColumnState(params) {
      return ctx.columnModel.applyColumnState(params);
    },
    resetColumnState() {
      ctx.columnModel.resetColumnState();
      ctx.renderer.markHeaderDirty();
      ctx.scheduleRender();
    },
    setColumnsVisible(colIds, visible) {
      ctx.columnModel.setColumnsVisible(colIds, visible);
      ctx.renderer.markHeaderDirty();
    },
    setColumnGroupOpened(groupId, open) {
      ctx.columnModel.setGroupsOpened([{ groupId, open }], 'api');
    },
    setColumnsPinned(colIds, pinned: PinnedPosition) {
      ctx.columnModel.setColumnsPinned(colIds, pinned);
      ctx.renderer.markHeaderDirty();
    },
    moveColumns(colIds, toIndex) {
      ctx.columnModel.moveColumns(colIds, toIndex);
      ctx.renderer.markHeaderDirty();
    },
    setColumnWidths(widths, finished = true) {
      ctx.columnModel.setColumnWidths(widths, finished, 'api');
      ctx.renderer.markHeaderDirty();
    },
    sizeColumnsToFit() {
      ctx.columnModel.sizeColumnsToFit();
      ctx.renderer.markHeaderDirty();
    },
    autoSizeColumns(colIds, skipHeader = false) {
      const cols = (colIds ?? ctx.columnModel.getDisplayedColumns().map((c) => c.colId))
        .map((id) => ctx.columnModel.getColumn(id))
        .filter((c): c is NonNullable<typeof c> => !!c);
      const measured = ctx.renderer.measureColumnWidths(cols, skipHeader);
      const widths = cols.map((c, i) => ({ colId: c.colId, width: measured[i] }));
      ctx.columnModel.setColumnWidths(widths, true, 'autosize');
      ctx.renderer.markHeaderDirty();
    },
    autoSizeAllColumns(skipHeader = false) {
      api.autoSizeColumns(undefined, skipHeader);
    },
    getPivotResultColumns() {
      return ctx.columnModel.getSecondaryColumns() ?? [];
    },

    getSortModel(): SortModelItem[] {
      return ctx.sort.getSortModel();
    },
    setSortModel(model: SortModelItem[]) {
      ctx.sort.setSortModel(model, 'api');
    },
    getFilterModel(): FilterModelMap {
      return ctx.filters.getModel();
    },
    setFilterModel(model: FilterModelMap | null) {
      ctx.filters.setModel(model, 'api');
    },
    getColumnFilterModel(colId: string): FilterModel | null {
      return ctx.filters.getColumnModel_(colId);
    },
    setColumnFilterModel(colId: string, model: FilterModel | null) {
      ctx.filters.setColumnModel_(colId, model, 'api');
    },
    isColumnFilterActive(colId: string) {
      return ctx.filters.isColumnActive(colId);
    },
    onFilterChanged() {
      ctx.rowModel.onFilterChanged();
    },
    getSetFilterValues(colId: string) {
      return ctx.filters.getSetValues(colId);
    },

    getSelectedNodes() {
      return ctx.selection.getSelectedNodes();
    },
    getSelectedRows() {
      return ctx.selection
        .getSelectedNodes()
        .map((n) => n.data)
        .filter((d): d is TData => d !== undefined);
    },
    setNodesSelected(params) {
      ctx.selection.setSelected(params.nodes as RowNode<TData>[], params.newValue, 'api');
    },
    selectAll(justFiltered = false) {
      ctx.selection.selectAll(justFiltered);
    },
    deselectAll() {
      ctx.selection.deselectAll('api');
    },

    getCellRanges(): CellRange[] {
      return ctx.range?.getCellRanges() ?? [];
    },
    addCellRange(range: CellRange) {
      ctx.range?.addCellRange(range);
    },
    clearCellSelection() {
      ctx.range?.clearCellSelection();
    },

    getFocusedCell(): CellPosition | null {
      return ctx.focus.getFocusedCell();
    },
    setFocusedCell(rowIndex: number, colId: string, rowPinned: RowPinnedPosition = null) {
      ctx.focus.setFocusedCell(rowIndex, colId, rowPinned);
    },
    clearFocusedCell() {
      ctx.focus.clearFocusedCell();
    },
    ensureIndexVisible(index, position = null) {
      ctx.renderer.ensureIndexVisible(index, position);
    },
    ensureColumnVisible(colId) {
      ctx.renderer.ensureColumnVisible(colId);
    },
    ensureNodeVisible(node: IRowNode<TData>, position = null) {
      if (node.rowIndex >= 0) ctx.renderer.ensureIndexVisible(node.rowIndex, position);
    },

    startEditingCell(params) {
      ctx.editing.startEditing({ rowIndex: params.rowIndex, colId: params.colId, key: params.key ?? null });
    },
    stopEditing(cancel = false) {
      ctx.editing.stopEditing(cancel);
    },
    getEditingCells() {
      return ctx.editing.getEditingCells();
    },
    undoCellEditing() {
      ctx.undoRedo?.undo();
    },
    redoCellEditing() {
      ctx.undoRedo?.redo();
    },
    getCurrentUndoSize() {
      return ctx.undoRedo?.undoSize() ?? 0;
    },
    getCurrentRedoSize() {
      return ctx.undoRedo?.redoSize() ?? 0;
    },
    fillDown() {
      return ctx.range?.fill('down') ?? false;
    },
    fillRight() {
      return ctx.range?.fill('right') ?? false;
    },

    copyToClipboard(params) {
      ctx.clipboard.copy(params?.includeHeaders);
    },
    cutToClipboard() {
      ctx.clipboard.cut();
    },
    pasteFromClipboard() {
      ctx.clipboard.paste();
    },

    expandAll() {
      csm().expandAll?.(true);
    },
    collapseAll() {
      csm().expandAll?.(false);
    },
    setRowNodeExpanded(node, expanded, expandParents = false) {
      if (expandParents) {
        let p = node.parent;
        while (p && p.level >= 0) {
          p.setExpanded(true);
          p = p.parent;
        }
      }
      node.setExpanded(expanded);
    },

    getCellValue(node, colId) {
      const col = ctx.columnModel.getColumn(colId);
      return col ? ctx.values.getValue(node as RowNode<TData>, col) : undefined;
    },
    setPendingValues(entries) {
      ctx.pending?.set(entries);
    },
    clearPendingValues() {
      ctx.pending?.set([]);
    },
    getPendingValue(rowId, colId) {
      return ctx.pending?.get(rowId, colId);
    },
    getPendingSummary() {
      return ctx.pending?.getSummary() ?? { count: 0, up: 0, down: 0, unknown: 0 };
    },
    getRangeSummary(ranges) {
      return summarizeRanges(ctx, ranges ?? ctx.range?.getCellRanges() ?? []);
    },
    refreshCells(params) {
      const onlyChanged = params?.force === false;
      if (params?.cells) {
        ctx.renderer.refreshExactCells(params.cells, onlyChanged);
        return;
      }
      ctx.renderer.refreshCells({
        rowIds: params?.rowNodes ? new Set(params.rowNodes.map((n) => n.id)) : undefined,
        colIds: params?.colIds ? new Set(params.colIds) : undefined,
        onlyChanged,
      });
    },
    redrawRows(params) {
      if (params?.rowNodes) ctx.renderer.redrawRows(new Set(params.rowNodes.map((n) => n.id)));
      else ctx.renderer.redrawAll();
    },
    resetRowHeights() {
      ctx.rowModel.resetRowHeights?.();
      ctx.renderer.resetMeasuredHeights();
      ctx.scheduleRender();
    },
    refreshHeader() {
      ctx.renderer.markHeaderDirty();
      ctx.scheduleRender();
    },
    flashCells(params) {
      ctx.renderer.flashCells(
        params?.rowNodes ? new Set(params.rowNodes.map((n) => n.id)) : null,
        params?.colIds ? new Set(params.colIds) : null,
      );
    },
    getVisibleRowRange() {
      return ctx.renderer.getVisibleRowRange();
    },

    showLoadingOverlay() {
      ctx.renderer.showOverlay('loading');
    },
    showNoRowsOverlay() {
      ctx.renderer.showOverlay('noRows');
    },
    hideOverlay() {
      ctx.renderer.showOverlay('hidden');
    },

    paginationGoToPage(page) {
      ctx.pagination?.goToPage(page);
    },
    paginationGoToNextPage() {
      ctx.pagination?.goToPage((ctx.pagination?.getCurrentPage() ?? 0) + 1);
    },
    paginationGoToPreviousPage() {
      ctx.pagination?.goToPage((ctx.pagination?.getCurrentPage() ?? 0) - 1);
    },
    paginationGetCurrentPage() {
      return ctx.pagination?.getCurrentPage() ?? 0;
    },
    paginationGetTotalPages() {
      return ctx.pagination?.getTotalPages() ?? 1;
    },
    paginationGetPageSize() {
      return ctx.pagination?.getPageSize() ?? (ctx.options.get('paginationPageSize') ?? 100);
    },
    paginationSetPageSize(size) {
      ctx.pagination?.setPageSize(size);
    },

    setSideBarVisible(visible) {
      ctx.sideBar?.setVisible(visible);
    },
    isSideBarVisible() {
      return ctx.sideBar?.isVisible() ?? false;
    },
    openToolPanel(id) {
      ctx.sideBar?.openPanel(id);
    },
    closeToolPanel() {
      ctx.sideBar?.closePanel();
    },
    getOpenedToolPanel() {
      return ctx.sideBar?.getOpenedPanel() ?? null;
    },

    setFindText(text) {
      ctx.find?.setText(text);
    },
    findNext() {
      ctx.find?.next();
    },
    findPrevious() {
      ctx.find?.previous();
    },
    clearFind() {
      ctx.find?.clear();
    },
    getFindState() {
      return {
        text: ctx.find?.getText() ?? '',
        totalMatches: ctx.find?.getMatchCount() ?? 0,
        activeIndex: ctx.find?.getActiveIndex() ?? -1,
      };
    },

    showContextMenu(params) {
      const focused = ctx.focus.getFocusedCell();
      const rowIndex = params?.rowIndex ?? focused?.rowIndex;
      const colId = params?.colId ?? focused?.colId;
      if (rowIndex == null || colId == null) return false;
      return (
        ctx.contextMenu?.showMenuAtCell(
          { rowIndex, colId, rowPinned: params?.rowIndex == null ? (focused?.rowPinned ?? null) : null },
          'api',
        ) ?? false
      );
    },
    hideContextMenu() {
      ctx.contextMenu?.hideMenu();
    },

    exportDataAsCsv(params?: CsvExportParams) {
      downloadCsv(exportCsv(ctx, params), params?.fileName ?? 'export.csv');
    },
    getDataAsCsv(params?: CsvExportParams) {
      return exportCsv(ctx, params);
    },

    async exportDataAsExcel(params) {
      downloadWorkbook(await exportExcel(ctx, params), params?.fileName ?? 'export.xlsx');
    },
    async getDataAsExcel(params) {
      return exportExcel(ctx, params);
    },
    getSheetDataForExcel(params) {
      return sheetPayload(ctx, params) as never;
    },
    async exportMultipleSheetsAsExcel(params) {
      const bytes = await buildMultiSheetWorkbook(params.sheets as never);
      downloadWorkbook(bytes, params.fileName ?? 'export.xlsx');
    },

    getState(): GridState {
      const state: GridState = {
        columns: ctx.columnModel.getColumnState(),
        filter: ctx.filters.getModel(),
        quickFilter: ctx.options.get('quickFilterText'),
        pivotMode: ctx.options.get('pivotMode') === true,
        expandedGroups: csm().getExpandedGroupPaths?.(),
      };
      const columnGroups = ctx.columnModel.getGroupState();
      if (columnGroups.length > 0) state.columnGroups = columnGroups;
      if (ctx.pagination?.isActive()) {
        state.pagination = {
          page: ctx.pagination.getCurrentPage(),
          pageSize: ctx.pagination.getPageSize(),
        };
      }
      return state;
    },
    applyState(state: GridState) {
      applyGridState(ctx, state, 'state');
      ctx.renderer.markHeaderDirty();
      ctx.scheduleRender();
    },

    isPivotMode() {
      return ctx.columnModel.isPivotMode();
    },
    getPivotCellContext(row, colId) {
      const node =
        typeof row === 'number' ? ctx.rowModel.getRow(row) : (row as RowNode<TData> | undefined);
      const column = ctx.columnModel.getColumn(colId);
      if (!node || !column) return null;
      return buildPivotCellContext(ctx, node, column);
    },
  };
  return api;
}
