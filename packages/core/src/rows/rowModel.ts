import type { ServerSideRefreshResult } from '../types/serverSide.js';
import type { GridContext } from '../context.js';
import type { RowNode } from './rowNode.js';
import type { RowDataTransaction, RowDataTransactionResult } from '../types/api.js';

export type PipelineStep = 'group' | 'filter' | 'pivot' | 'aggregate' | 'sort' | 'flatten';

/** Row at a display index without requesting it from a server-backed model. */
export function peekRow<TData>(model: IRowModel<TData>, index: number): RowNode<TData> | undefined {
  return model.peekRow ? model.peekRow(index) : model.getRow(index);
}

/** Row at a display index if its data is here. Requests nothing, and skips the rows that stand in for data on its way. */
export function loadedRow<TData>(model: IRowModel<TData>, index: number): RowNode<TData> | undefined {
  const node = peekRow(model, index);
  return node?.__loading ? undefined : node;
}

/**
 * Rows for an export, in display order: the filtered and sorted rows, or the
 * loaded ones on models that don't hold them all. Synthetic group rows carry no
 * data and are left out, except with pivot result columns: only group rows have
 * values there, so the displayed ones are the export.
 */
export function forEachExportRow<TData>(
  ctx: GridContext<TData>,
  allColumns: boolean | undefined,
  fn: (node: RowNode<TData>) => void,
): void {
  const model = ctx.rowModel;
  const { columnModel } = ctx;
  if (!allColumns && model.forEachDisplayedRow && columnModel.isPivotMode() && columnModel.getPivotColumns().length > 0) {
    model.forEachDisplayedRow((node) => {
      if (!node.footer) fn(node);
    });
    return;
  }
  if (model.forEachNodeAfterFilterAndSort) {
    model.forEachNodeAfterFilterAndSort((node) => {
      if (!node.group || node.data !== undefined) fn(node);
    });
    return;
  }
  for (let i = 0, count = model.getRowCount(); i < count; i++) {
    const node = peekRow(model, i);
    if (node && node.data !== undefined) fn(node);
  }
}

/**
 * Contract between the grid and a row data engine. Indices below are
 * *display* indices over the currently visible (flattened, page-windowed) rows.
 */
export interface IRowModel<TData = unknown> {
  readonly type: 'clientSide' | 'infinite' | 'serverSide';

  start(): void;
  destroy(): void;

  getRowCount(): number;
  getRow(index: number): RowNode<TData> | undefined;
  /** getRow without side effects: undefined instead of requesting a missing block. */
  peekRow?(index: number): RowNode<TData> | undefined;
  getRowNode(id: string): RowNode<TData> | undefined;

  /** Total pixel height of all displayed rows. */
  getTotalHeight(): number;
  getRowTop(index: number): number;
  getRowHeightAt(index: number): number;
  getRowIndexAtPixel(y: number): number;
  /** True once real data has arrived (vs initial empty). */
  isDataLoaded(): boolean;
  /** Rows currently displayed, before pagination windowing (client model). */
  getDisplayedRowCountAllPages?(): number;

  /** Displayed rows of all pages (client model). */
  forEachDisplayedRow?(fn: (node: RowNode<TData>) => void): void;

  forEachNode(fn: (node: RowNode<TData>, index: number) => void): void;
  forEachLeafNode?(fn: (node: RowNode<TData>) => void): void;
  forEachNodeAfterFilter?(fn: (node: RowNode<TData>, index: number) => void): void;
  forEachNodeAfterFilterAndSort?(fn: (node: RowNode<TData>, index: number) => void): void;

  /* mutation (client model; the others leave these out) */
  setRowData?(data: TData[]): void;
  applyTransaction?(tx: RowDataTransaction<TData>): RowDataTransactionResult<TData> | null;
  refreshModel?(step: PipelineStep): void;
  /**
   * Run `fn` with the displayed rows standing still: refreshes asked for
   * inside it run once, when the outermost hold ends. Models that never
   * reorder rows on an edit leave this out.
   */
  hold?(fn: () => void): void;
  /** Run `fn` once the displayed rows are up to date: now, or when the hold ends. */
  whenRefreshed?(fn: () => void): void;
  /** Base row height changed: drop stored heights and lay out again. */
  resetRowHeights?(): void;

  /* hooks called by the rest of the grid */
  onGroupExpandedChanged(node: RowNode<TData> | null): void;
  onRowDataPatched(nodes: RowNode<TData>[]): void;
  onSortChanged(): void;
  onFilterChanged(): void;
  /** Pagination window over displayed rows; null = no windowing. */
  setPageWindow?(start: number, end: number): void;
  clearPageWindow?(): void;

  /* client model only: callers skip these on the others */
  getPinnedRow?(pos: 'top' | 'bottom', index: number): RowNode<TData> | undefined;
  getPinnedRows?(pos: 'top' | 'bottom'): RowNode<TData>[];
  refreshPinnedRows?(): void;
  /** Heights measured for autoHeight columns. */
  setRowHeights?(measured: { node: RowNode<TData>; height: number }[]): void;
  moveRowToIndex?(node: RowNode<TData>, slot: number): void;
  applyTransactionAsync?(
    tx: RowDataTransaction<TData>,
    cb?: (r: RowDataTransactionResult<TData>) => void,
  ): void;
  flushAsyncTransactions?(): void;
  setExpandedGroupPaths?(paths: string[]): void;
  getExpandedGroupPaths?(): string[];
  expandAll?(expand: boolean): void;

  /* infinite-model extras */
  refreshCache?(range?: { fromRow: number; toRow: number }): void;
  /**
   * Can this row expand/collapse? Models that know expandability without
   * materialized children (server-side) implement this; when absent, callers
   * fall back to the childrenAfterFilter check.
   */
  isRowExpandable?(node: RowNode<TData>): boolean;
  /** Server-side model: refetch a store's loaded blocks in place. */
  refreshStores?(params?: {
    groupKeys?: (string | number | null)[];
    fromRow?: number;
    toRow?: number;
  }): Promise<ServerSideRefreshResult>;
  purgeCache?(): void;
  /** The datasource option was replaced. */
  onDatasourceChanged?(): void;
}

/** `model.hold(fn)`, for any row model. */
export function holdRows<TData>(model: IRowModel<TData>, fn: () => void): void {
  if (model.hold) model.hold(fn);
  else fn();
}

/** `model.whenRefreshed(fn)`, for any row model. */
export function whenRowsRefreshed<TData>(model: IRowModel<TData>, fn: () => void): void {
  if (model.whenRefreshed) model.whenRefreshed(fn);
  else fn();
}
