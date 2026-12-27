import type { SortModelItem } from './base.js';
import type { FilterModelMap } from './filter.js';

/**
 * A group key as the server knows it. Numbers and date strings keep their type. `null` is a valid
 * key for a blank member, distinct from `''` and from a missing key.
 */
export type GroupKey = string | number | null;

/** One request for a block of rows under one parent. */
export interface ServerSideRowsParams<TData = unknown> {
  /** Group keys from the root to the parent being fetched. `[]` is the root. */
  groupKeys: GroupKey[];
  /** Row group columns, in level order. `field` falls back to the column id. */
  rowGroupCols: { colId: string; field: string }[];
  /**
   * Columns with an `aggFunc`. The server computes aggregate values at each level, and the grid
   * never aggregates again, so `aggFunc` is information for the server.
   */
  valueCols: { colId: string; aggFunc?: string }[];
  /** Offset of the first requested row among the parent's children. */
  startRow: number;
  /** Offset after the last requested row, exclusive. */
  endRow: number;
  /** Active sort, highest priority first. */
  sortModel: SortModelItem[];
  /** Active column filters by column id. The quick filter text is not included. */
  filterModel: FilterModelMap;
  /**
   * Deliver the block. Pass `rowCount`, the parent's exact child count, when you know it. Without
   * it, the grid extends the count by one block after each full block and stops at the first short
   * block.
   */
  success(result: { rowData: TData[]; rowCount?: number }): void;
  /** Report that the request failed. On a refresh, the previous rows stay. */
  fail(): void;
}

/** One block of rows: a window within one parent's children. */
export interface ServerSideBlockRef {
  /** Group keys from the root to the parent. */
  groupKeys: GroupKey[];
  /** Offset of the first row in the block. */
  startRow: number;
  /** Offset after the last row in the block, exclusive. */
  endRow: number;
}

/** How a `refreshServerSideStore()` call ended. */
export interface ServerSideRefreshResult {
  /**
   * Overall outcome. `complete`: every requested block has its new rows. `failed`: at least one
   * block failed, and its previous rows stay. `superseded`: no block failed, but a later refresh,
   * or a reload after a sort, filter, or teardown, took over at least one block.
   */
  status: 'complete' | 'failed' | 'superseded';
  /** Number of blocks the call requested. `0` when nothing it targets was cached. */
  blockCount: number;
  /** Blocks that failed. */
  failures: ServerSideBlockRef[];
  /** Blocks that a later request took over. */
  superseded: ServerSideBlockRef[];
}

/** Supplies rows to the server-side row model. */
export interface ServerSideDatasource<TData = unknown> {
  /** Fetch one block of rows, then call `params.success()` or `params.fail()`. */
  getRows(params: ServerSideRowsParams<TData>): void;
  /** Called when the datasource is replaced or the grid is destroyed. */
  destroy?(): void;
}
