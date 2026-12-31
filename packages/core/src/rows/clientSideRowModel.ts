import type { GridContext } from '../context.js';
import type { IRowModel, PipelineStep } from './rowModel.js';
import { RowNode } from './rowNode.js';
import type { RowDataTransaction, RowDataTransactionResult } from '../types/api.js';
import { runAggStage, runFilterStage, runGroupStage, runSortStage, pivotColId, PIVOT_SEP, type SortSpec } from './stages.js';
import { binarySearchLE, insertArray } from '../utils/general.js';
import type { Column } from '../columns/column.js';
import type { ColDef } from '../types/colDef.js';

const STEP_ORDER: PipelineStep[] = ['group', 'filter', 'pivot', 'aggregate', 'sort', 'flatten'];

/**
 * What a pivot result column takes over from its value column: everything but the settings that
 * need a row's own data, or that say which role the value column has.
 */
function forPivotResult<TData>(def: ColDef<TData>): ColDef<TData> {
  const {
    field, valueGetter, valueSetter, tooltipField, link, colSpan, rowSpan, rowDrag,
    filter, filterParams, floatingFilter, suppressQuickFilter,
    rowGroup, rowGroupIndex, pivot, pivotIndex, aggFunc,
    hide, sort, sortIndex, lockPosition, columnGroupShow,
    ...rest
  } = def;
  return rest;
}

export class ClientSideRowModel<TData = unknown> implements IRowModel<TData> {
  readonly type = 'clientSide' as const;

  private ctx: GridContext<TData>;
  private allLeafNodes: RowNode<TData>[] = [];
  private nodesById = new Map<string, RowNode<TData>>();
  private root: RowNode<TData> | null = null;
  private groupsByPath = new Map<string, RowNode<TData>>();
  /** Expansion overrides: group path → expanded. (C34: unambiguous vs '!'-prefix Set.) */
  private expansionOverrides = new Map<string, boolean>();
  /** Restored expansion waiting for the first group rows. */
  private pendingExpansion: string[] | null = null;
  /** Effective grouping signature; overrides are cleared when it changes (C36). */
  private lastGroupSignature: string | null = null;

  /** All displayed rows after flatten (pre-pagination). */
  private displayedAll: RowNode<TData>[] = [];
  /** Page window over displayedAll (pagination), else null. */
  private pageWindow: { start: number; end: number } | null = null;
  private pageRows: RowNode<TData>[] = [];
  private rowTops: Float64Array = new Float64Array(0);
  private totalHeight = 0;
  private uniformHeight: number | null = null;

  private pinnedTop: RowNode<TData>[] = [];
  private pinnedBottom: RowNode<TData>[] = [];

  private dataLoaded = false;
  private started = false;
  private asyncTxQueue: { tx: RowDataTransaction<TData>; cb?: (r: RowDataTransactionResult<TData>) => void }[] = [];
  private asyncTxTimer: ReturnType<typeof setTimeout> | null = null;
  private lastPivotSignature: string | null = null;
  private lastPivotSourceDefs: ColDef<TData>[] = [];

  /** Open `hold()` calls, and what to do when the last one ends. */
  private holds = 0;
  private held: { from: number; newData: boolean } | null = null;
  private afterHold: (() => void)[] = [];

  constructor(ctx: GridContext<TData>) {
    this.ctx = ctx;
  }

  start(): void {
    this.started = true;
    const data = this.ctx.options.get('rowData');
    this.buildPinnedRows();
    if (data) this.setRowData(data);
    else this.refreshModel('group');
  }

  destroy(): void {
    if (this.asyncTxTimer) clearTimeout(this.asyncTxTimer);
    this.allLeafNodes = [];
    this.nodesById.clear();
    this.displayedAll = [];
    this.pageRows = [];
  }

  /* ------------------------------------------------------------------- data */

  setRowData(data: TData[]): void {
    const getRowId = this.ctx.options.get('getRowId');
    if (getRowId && this.allLeafNodes.length > 0) {
      this.setRowDataImmutable(data, getRowId);
      return;
    }
    this.allLeafNodes = [];
    this.nodesById.clear();
    let i = 0;
    for (const item of data) {
      const id = getRowId ? getRowId({ data: item, level: 0 }) : undefined;
      const twin = id != null ? this.nodesById.get(id) : undefined;
      if (twin) {
        twin.data = item;
        this.warnDuplicateId(twin.id);
        continue;
      }
      const node = new RowNode<TData>(this.ctx, id);
      node.data = item;
      node.__sourceIndex = i++;
      this.allLeafNodes.push(node);
      this.nodesById.set(node.id, node);
    }
    this.dataLoaded = true;
    this.ctx.columnModel.inferCellDataTypes(data[0]);
    this.refreshModel('group', true);
    this.dispatchRowDataUpdated();
  }

  private warnedDuplicateId = false;

  /** Ids are unique, so the later row replaces the earlier one's data. Said once per grid. */
  private warnDuplicateId(id: string): void {
    if (this.warnedDuplicateId) return;
    this.warnedDuplicateId = true;
    console.warn(`[AuGrid] getRowId returned '${id}' for more than one row. The grid shows one row for each id, with the last data.`);
  }

  /** Diff by id: keep node identity (selection, expansion) for surviving rows. */
  private setRowDataImmutable(data: TData[], getRowId: NonNullable<ReturnType<GridContext<TData>['options']['get']>> & ((p: { data: TData; level: number }) => string)): void {
    const next: RowNode<TData>[] = [];
    const nextById = new Map<string, RowNode<TData>>();
    let i = 0;
    for (const item of data) {
      const id = getRowId({ data: item, level: 0 });
      const twin = nextById.get(id);
      if (twin) {
        twin.data = item;
        twin.__version++;
        this.warnDuplicateId(id);
        continue;
      }
      const existing = this.nodesById.get(id);
      if (existing) {
        if (existing.data !== item) {
          existing.data = item;
          existing.__version++;
        }
        existing.__sourceIndex = i++;
        next.push(existing);
        nextById.set(id, existing);
      } else {
        const node = new RowNode<TData>(this.ctx, id);
        node.data = item;
        node.__sourceIndex = i++;
        next.push(node);
        nextById.set(id, node);
      }
    }
    this.allLeafNodes = next;
    this.nodesById = nextById;
    this.dataLoaded = true;
    this.refreshModel('group', true);
    this.dispatchRowDataUpdated();
  }

  applyTransaction(tx: RowDataTransaction<TData>): RowDataTransactionResult<TData> | null {
    const result = this.applyDataChanges(tx);
    this.ctx.renderer?.flashChangedCells?.(result.update);
    this.finalizeDataChanges();
    this.dispatchRowDataUpdated(result);
    return result;
  }

  /** Patch leaf arrays for one transaction. No re-stamp/refresh/events (C7). */
  private applyDataChanges(tx: RowDataTransaction<TData>): RowDataTransactionResult<TData> {
    const getRowId = this.ctx.options.get('getRowId');
    const result: RowDataTransactionResult<TData> = { add: [], update: [], remove: [] };

    // Without row ids, rows are found by their data object. An index pays off
    // once a transaction names more than a few of them.
    const few = (tx.remove?.length ?? 0) + (tx.update?.length ?? 0) <= 4;
    let byData: Map<TData, RowNode<TData>> | null = null;
    const findByReference = (item: TData): RowNode<TData> | undefined => {
      if (few) return this.allLeafNodes.find((n) => n.data === item);
      if (!byData) {
        byData = new Map();
        for (const n of this.allLeafNodes) if (!byData.has(n.data as TData)) byData.set(n.data as TData, n);
      }
      return byData.get(item);
    };

    if (tx.remove && tx.remove.length > 0) {
      const removeIds = new Set<string>();
      for (const item of tx.remove) {
        const id = getRowId ? getRowId({ data: item, level: 0 }) : findByReference(item)?.id;
        if (id != null) removeIds.add(id);
      }
      if (removeIds.size > 0) {
        const removed: RowNode<TData>[] = [];
        this.allLeafNodes = this.allLeafNodes.filter((n) => {
          if (removeIds.has(n.id)) {
            removed.push(n);
            this.nodesById.delete(n.id);
            return false;
          }
          return true;
        });
        result.remove = removed;
        byData = null;
      }
    }

    if (tx.update && tx.update.length > 0) {
      for (const item of tx.update) {
        const node = getRowId
          ? this.nodesById.get(getRowId({ data: item, level: 0 }))
          : findByReference(item);
        if (node) {
          node.data = item;
          node.__version++;
          result.update.push(node);
        }
      }
    }

    if (tx.add && tx.add.length > 0) {
      const added: RowNode<TData>[] = [];
      const fresh = new Set<RowNode<TData>>();
      const changed = new Set(result.update);
      for (const item of tx.add) {
        const id = getRowId ? getRowId({ data: item, level: 0 }) : undefined;
        const existing = id != null ? this.nodesById.get(id) : undefined;
        if (existing) {
          // Ids are unique: a second node would shadow the first and could never
          // be updated or removed. Keep the row and take the newer data.
          existing.data = item;
          existing.__version++;
          if (fresh.has(existing)) this.warnDuplicateId(existing.id);
          if (!changed.has(existing) && !fresh.has(existing)) {
            changed.add(existing);
            result.update.push(existing);
          }
          continue;
        }
        const node = new RowNode<TData>(this.ctx, id);
        node.data = item;
        added.push(node);
        fresh.add(node);
        this.nodesById.set(node.id, node);
      }
      insertArray(this.allLeafNodes, added, tx.addIndex);
      result.add = added;
    }

    return result;
  }

  /** Re-stamp source order and re-run the pipeline after data changes (C7). */
  private finalizeDataChanges(): void {
    for (let i = 0; i < this.allLeafNodes.length; i++) this.allLeafNodes[i].__sourceIndex = i;
    this.dataLoaded = true;
    this.refreshModel('group');
  }

  applyTransactionAsync(
    tx: RowDataTransaction<TData>,
    cb?: (r: RowDataTransactionResult<TData>) => void,
  ): void {
    this.asyncTxQueue.push({ tx, cb });
    if (!this.asyncTxTimer) {
      this.asyncTxTimer = setTimeout(() => this.flushAsyncTransactions(), 16);
    }
  }

  flushAsyncTransactions(): void {
    if (this.asyncTxTimer) {
      clearTimeout(this.asyncTxTimer);
      this.asyncTxTimer = null;
    }
    if (this.asyncTxQueue.length === 0) return;
    const queue = this.asyncTxQueue;
    this.asyncTxQueue = [];
    // C7: apply each queued transaction's data changes SEQUENTIALLY (so each
    // addIndex applies to its own adds and remove-after-add cannot resurrect
    // rows), then refresh once and dispatch a single rowDataUpdated.
    const results: RowDataTransactionResult<TData>[] = [];
    const merged: RowDataTransactionResult<TData> = { add: [], update: [], remove: [] };
    for (const { tx } of queue) {
      const r = this.applyDataChanges(tx);
      results.push(r);
      insertArray(merged.add, r.add);
      insertArray(merged.update, r.update);
      insertArray(merged.remove, r.remove);
    }
    this.ctx.renderer?.flashChangedCells?.(merged.update);
    this.finalizeDataChanges();
    this.dispatchRowDataUpdated(merged);
    // Each callback receives the result of ITS transaction.
    this.whenRefreshed(() => queue.forEach(({ cb }, i) => cb?.(results[i])));
  }

  private buildPinnedRows(): void {
    const build = (data: TData[] | undefined, pos: 'top' | 'bottom'): RowNode<TData>[] => {
      if (!data) return [];
      return data.map((item, i) => {
        const node = new RowNode<TData>(this.ctx, `pinned-${pos}-${i}`);
        node.data = item;
        node.rowPinned = pos;
        node.rowIndex = i;
        node.rowHeight = this.defaultRowHeight();
        return node;
      });
    };
    this.pinnedTop = build(this.ctx.options.get('pinnedTopRowData'), 'top');
    this.pinnedBottom = build(this.ctx.options.get('pinnedBottomRowData'), 'bottom');
  }

  refreshPinnedRows(): void {
    this.buildPinnedRows();
    this.ctx.scheduleRender();
  }

  /* --------------------------------------------------------------- pipeline */

  hold(fn: () => void): void {
    this.holds++;
    try {
      fn();
    } finally {
      if (--this.holds === 0) this.endHold();
    }
  }

  private endHold(): void {
    const { held, afterHold } = this;
    this.held = null;
    this.afterHold = [];
    if (held && !this.ctx.destroyed) this.refreshModel(STEP_ORDER[held.from], held.newData);
    // A listener that throws must not cost the others their event.
    const errors: unknown[] = [];
    for (const fn of afterHold) {
      try {
        fn();
      } catch (e) {
        errors.push(e);
      }
    }
    if (errors.length > 0) throw errors[0];
  }

  whenRefreshed(fn: () => void): void {
    if (this.holds > 0) this.afterHold.push(fn);
    else fn();
  }

  refreshModel(step: PipelineStep = 'group', newData = false): void {
    if (!this.started) return;
    const from = STEP_ORDER.indexOf(step === 'pivot' ? 'group' : step);
    if (this.holds > 0) {
      this.held = {
        from: Math.min(from, this.held?.from ?? from),
        newData: newData || this.held?.newData === true,
      };
      return;
    }

    if (from <= 0 || !this.root) {
      // C36: expansion overrides are keyed by group paths; when the effective
      // grouping changes (rowGroup columns / treeData), old paths may collide
      // with unrelated groups sharing the same key strings — drop them.
      const treeData = this.ctx.options.get('treeData') === true;
      const groupSignature = treeData
        ? 'tree'
        : 'cols:' + this.ctx.columnModel.getRowGroupColumns().map((c) => c.colId).join(',');
      if (this.lastGroupSignature !== null && this.lastGroupSignature !== groupSignature) {
        this.expansionOverrides.clear();
      }
      this.lastGroupSignature = groupSignature;
      // Columns defined after the data, or a grid that started out empty.
      this.ctx.columnModel.inferCellDataTypes(this.allLeafNodes[0]?.data, true);

      const defaultExpanded = this.ctx.options.get('groupDefaultExpanded') ?? 0;
      const res = runGroupStage(this.ctx, this.allLeafNodes, this.expansionOverrides, defaultExpanded);
      this.root = res.root;
      this.groupsByPath = res.groupsByPath;
      if (this.pendingExpansion && this.groupsByPath.size > 0) this.applyExpansion(this.pendingExpansion);
    }
    const root = this.root;

    if (from <= 1) {
      runFilterStage(root, this.ctx.filters ? this.ctx.filters.createPredicate() as ((node: RowNode<TData>) => boolean) | null : null);
    }
    if (from <= 3) {
      const pivotPaths = runAggStage(this.ctx, root);
      this.syncSecondaryColumns(pivotPaths);
    }
    if (from <= 4) {
      runSortStage(this.ctx, root, this.getSortSpecs());
    }
    this.flatten();
    this.ctx.selection?.refresh();
    this.dispatchModelUpdated(step, newData);
    this.ctx.scheduleRender();
  }

  /** Only which rows are open changed. */
  private reflatten(): void {
    if (this.holds > 0) {
      this.refreshModel('flatten');
      return;
    }
    this.flatten();
    this.dispatchModelUpdated('flatten');
  }

  /** The displayed rows changed: pagination, find and others follow this event. */
  private dispatchModelUpdated(step: PipelineStep, newData = false): void {
    this.ctx.events.dispatch({
      type: 'modelUpdated',
      api: this.ctx.api,
      context: this.ctx.options.get('context'),
      step,
      newData,
    });
  }

  private getSortSpecs(): SortSpec<TData>[] {
    const cols = [
      ...this.ctx.columnModel.getAutoGroupColumns(),
      ...this.ctx.columnModel.getPrimaryColumns(),
      ...(this.ctx.columnModel.getSecondaryColumns() ?? []),
    ];
    return cols
      .filter((c): c is Column<TData> => !!c && c.sort != null)
      .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
      .map((column) => ({ column, direction: column.sort as 'asc' | 'desc' }));
  }

  private syncSecondaryColumns(pivotPaths: string[][]): void {
    const pivotActive = this.ctx.columnModel.isPivotMode() && this.ctx.columnModel.getPivotColumns().length > 0;
    if (!pivotActive) {
      this.lastPivotSignature = null;
      this.ctx.columnModel.setSecondaryColumns(null);
      return;
    }
    const valueCols = this.ctx.columnModel.getValueColumns();
    const suppressAgg = this.ctx.options.get('suppressAggFuncInHeader') === true;
    const signature = pivotPaths.map((p) => p.join(PIVOT_SEP)).join('\n') + `::${suppressAgg}::` + valueCols.map((c) => c.colId + ':' + String(c.aggFunc)).join(',');
    const sourceDefs = valueCols.map((c) => c.getColDef());
    const sameColumns = signature === this.lastPivotSignature;
    if (
      sameColumns &&
      sourceDefs.length === this.lastPivotSourceDefs.length &&
      sourceDefs.every((d, i) => d === this.lastPivotSourceDefs[i])
    )
      return;
    this.lastPivotSignature = signature;
    this.lastPivotSourceDefs = sourceDefs;
    const defs = pivotPaths.flatMap((keys) =>
      valueCols.map((vc) => {
        const headerBase = vc.getHeaderName();
        const aggName = typeof vc.aggFunc === 'string' ? vc.aggFunc : 'agg';
        const colDef: ColDef<TData> = {
          ...forPivotResult(vc.getColDef()),
          colId: pivotColId(keys, vc.colId),
          headerName: suppressAgg || valueCols.length === 1 ? headerBase : `${aggName}(${headerBase})`,
          width: vc.width,
          flex: vc.flex ?? undefined, // a value column that was resized no longer flexes
        };
        return { keys, valueCol: vc, colDef };
      }),
    );
    // Same columns, edited source definitions: swap the definitions in place so
    // user state (width, sort, order, visibility) survives.
    if (sameColumns) this.ctx.columnModel.updateSecondaryColDefs(defs.map((d) => d.colDef));
    else this.ctx.columnModel.setSecondaryColumns(defs);
  }

  /* ---------------------------------------------------------------- flatten */

  private flatten(): void {
    const out: RowNode<TData>[] = [];
    if (this.root) {
      const pivotActive = this.ctx.columnModel.isPivotMode() && this.ctx.columnModel.getPivotColumns().length > 0;
      const masterDetail = this.ctx.options.is('masterDetail');
      const isRowMaster = this.ctx.options.get('isRowMaster');
      const groupTotal = this.ctx.options.get('groupTotalRow');

      const visit = (node: RowNode<TData>): void => {
        const children = node.childrenAfterSort ?? node.childrenAfterFilter ?? [];
        for (const ch of children) {
          if (ch.group) {
            if (pivotActive && !this.hasGroupChildren(ch)) {
              // deepest group level in pivot mode: leaf-like, not expandable
              out.push(ch);
              continue;
            }
            // C9: the group header row always comes first; a 'top' footer sits
            // between the group row and its children.
            out.push(ch);
            if (ch.expanded) {
              if (groupTotal === 'top') out.push(this.getFooterNode(ch));
              if (!pivotActive || this.hasGroupChildren(ch)) visit(ch);
              if (groupTotal === 'bottom') out.push(this.getFooterNode(ch));
            }
          } else if (!pivotActive) {
            ch.master = masterDetail && (!isRowMaster || isRowMaster(ch.data) !== false);
            out.push(ch);
            // Detail panel rides the full-width machinery as a synthetic node.
            if (ch.master && ch.expanded) out.push(this.getDetailNode(ch));
          }
        }
      };
      const grandTotal = this.ctx.options.get('grandTotalRow');
      if (grandTotal === 'top' && this.hasAnyAgg()) out.push(this.getFooterNode(this.root));
      visit(this.root);
      if (grandTotal === 'bottom' && this.hasAnyAgg()) out.push(this.getFooterNode(this.root));
    }
    this.displayedAll = out;
    this.applyPageWindowInternal();
  }

  private hasGroupChildren(node: RowNode<TData>): boolean {
    return (node.childrenAfterFilter ?? []).some((c) => c.group);
  }

  /**
   * Managed row drag: move a leaf to a display slot on the current page
   * (unsorted, ungrouped — the service guarantees the preconditions). Reorders
   * the source leaf array so the order is durable across refreshes. The slot is
   * resolved to its neighboring rows, because filtered-out rows sit between
   * displayed ones in the source order.
   */
  moveRowToIndex(node: RowNode<TData>, slot: number): void {
    if (this.allLeafNodes.indexOf(node) < 0) return;
    const displayed = this.displayedAll;
    const at = slot + (this.pageWindow?.start ?? 0);
    const isLeaf = (n: RowNode<TData>) => !n.detail && !n.footer && !n.group;
    let next = at;
    while (next < displayed.length && !isLeaf(displayed[next]!)) next++;
    let prev = Math.min(at, displayed.length) - 1;
    while (prev >= 0 && !isLeaf(displayed[prev]!)) prev--;
    const nextNode = displayed[next];
    const prevNode = displayed[prev];
    if (nextNode === node || prevNode === node || (!nextNode && !prevNode)) return; // dropped in place
    this.allLeafNodes.splice(this.allLeafNodes.indexOf(node), 1);
    const to = nextNode ? this.allLeafNodes.indexOf(nextNode) : this.allLeafNodes.indexOf(prevNode!) + 1;
    this.allLeafNodes.splice(to, 0, node);
    for (let i = 0; i < this.allLeafNodes.length; i++) this.allLeafNodes[i]!.__sourceIndex = i;
    this.refreshModel('group');
  }

  /** Synthetic detail rows, cached per master id (expansion survives sort/filter). */
  private detailNodes = new Map<string, RowNode<TData>>();
  private getDetailNode(master: RowNode<TData>): RowNode<TData> {
    let d = this.detailNodes.get(master.id);
    if (!d) {
      d = new RowNode<TData>(this.ctx, `detail-${master.id}`);
      d.detail = true;
      this.detailNodes.set(master.id, d);
    }
    d.data = master.data;
    d.__version = master.__version; // the panel is rebuilt when this changes
    d.parent = master;
    d.level = master.level + 1;
    const opt = this.ctx.options.get('detailRowHeight');
    d.rowHeight =
      (typeof opt === 'function' ? opt({ node: master, data: master.data }) : opt) ?? 300;
    this.hasCustomHeights = true; // detail heights force the variable-height path
    return d;
  }

  private hasAnyAgg(): boolean {
    return this.ctx.columnModel.getValueColumns().length > 0;
  }

  private getFooterNode(group: RowNode<TData>): RowNode<TData> {
    let footer = group.sibling;
    if (!footer) {
      footer = new RowNode<TData>(this.ctx, `${group.id}-footer`);
      footer.footer = true;
      footer.group = true;
      footer.key = group.key;
      footer.field = group.field;
      footer.level = group.level;
      footer.parent = group.parent;
      footer.sibling = group;
      group.sibling = footer;
    }
    // C6: runAggStage assigns a NEW aggData object each run; re-sync the cached
    // footer every flatten so it never shows stale aggregates, and bump its
    // version so cells re-render.
    if (footer.aggData !== group.aggData) {
      footer.aggData = group.aggData;
      footer.__version++;
    }
    return footer;
  }

  private applyPageWindowInternal(): void {
    if (this.pageWindow) {
      const { start, end } = this.pageWindow;
      this.pageRows = this.displayedAll.slice(start, end);
    } else {
      this.pageRows = this.displayedAll;
    }
    this.computeHeights();
  }

  private defaultRowHeight(): number {
    return this.ctx.options.get('rowHeight') ?? 32;
  }

  private computeHeights(): void {
    const getRowHeight = this.ctx.options.get('getRowHeight');
    const def = this.defaultRowHeight();
    const rows = this.pageRows;
    if (!getRowHeight && !this.hasCustomHeights) {
      // uniform fast path
      this.uniformHeight = def;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        r.rowIndex = i;
        r.rowTop = i * def;
        r.rowHeight = def;
      }
      this.totalHeight = rows.length * def;
      this.rowTops = new Float64Array(0);
      return;
    }
    this.uniformHeight = null;
    this.rowTops = new Float64Array(rows.length + 1);
    let y = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      r.rowIndex = i;
      r.rowTop = y;
      const h = (getRowHeight ? getRowHeight({ node: r, data: r.data }) : null) ??
        (r.detail ? r.rowHeight : (this.measuredHeights.get(r) ?? def));
      r.rowHeight = h;
      this.rowTops[i] = y;
      y += h;
    }
    this.rowTops[rows.length] = y;
    this.totalHeight = y;
  }

  /** Set when autoHeight measuring changes a row. */
  private hasCustomHeights = false;
  private measuredHeights = new WeakMap<RowNode<TData>, number>();
  /** Heights the renderer measured. Laying out reads every row, so they arrive together. */
  setRowHeights(measured: { node: RowNode<TData>; height: number }[]): void {
    let changed = false;
    for (const { node, height } of measured) {
      this.measuredHeights.set(node, height);
      if (node.rowHeight === height) continue;
      node.rowHeight = height;
      changed = true;
    }
    if (!changed) return;
    this.hasCustomHeights = true;
    this.computeHeights();
    this.ctx.scheduleRender();
  }

  /** Base row height changed: forget measurements and lay out again. */
  resetRowHeights(): void {
    this.measuredHeights = new WeakMap();
    this.hasCustomHeights = false; // detail rows set it again during flatten
    this.refreshModel('flatten');
  }

  /* ------------------------------------------------------------------ reads */

  getRowCount(): number {
    return this.pageRows.length;
  }

  getRow(index: number): RowNode<TData> | undefined {
    return this.pageRows[index];
  }

  getRowNode(id: string): RowNode<TData> | undefined {
    const leaf = this.nodesById.get(id);
    if (leaf) return leaf;
    for (const g of this.groupsByPath.values()) if (g.id === id) return g;
    return undefined;
  }

  getPinnedRow(pos: 'top' | 'bottom', index: number): RowNode<TData> | undefined {
    return (pos === 'top' ? this.pinnedTop : this.pinnedBottom)[index];
  }

  getPinnedRows(pos: 'top' | 'bottom'): RowNode<TData>[] {
    return pos === 'top' ? this.pinnedTop : this.pinnedBottom;
  }

  getTotalHeight(): number {
    return this.totalHeight;
  }

  getRowTop(index: number): number {
    if (this.uniformHeight !== null) return index * this.uniformHeight;
    return this.rowTops[index] ?? 0;
  }

  getRowHeightAt(index: number): number {
    return this.pageRows[index]?.rowHeight ?? this.defaultRowHeight();
  }

  getRowIndexAtPixel(y: number): number {
    if (this.pageRows.length === 0) return 0;
    if (this.uniformHeight !== null) {
      return Math.min(this.pageRows.length - 1, Math.max(0, Math.floor(y / this.uniformHeight)));
    }
    return binarySearchLE(this.rowTops.subarray(0, this.pageRows.length), y);
  }

  isDataLoaded(): boolean {
    return this.dataLoaded;
  }

  getDisplayedRowCountAllPages(): number {
    return this.displayedAll.length;
  }

  forEachDisplayedRow(fn: (node: RowNode<TData>) => void): void {
    this.displayedAll.forEach((n) => fn(n));
  }

  forEachNode(fn: (node: RowNode<TData>, index: number) => void): void {
    let i = 0;
    const visit = (node: RowNode<TData>): void => {
      for (const ch of node.childrenAfterGroup ?? []) {
        fn(ch, i++);
        if (ch.group) visit(ch);
      }
    };
    if (this.root) visit(this.root);
  }

  forEachLeafNode(fn: (node: RowNode<TData>) => void): void {
    for (const n of this.allLeafNodes) fn(n);
  }

  forEachNodeAfterFilter(fn: (node: RowNode<TData>, index: number) => void): void {
    let i = 0;
    const visit = (node: RowNode<TData>): void => {
      for (const ch of node.childrenAfterFilter ?? []) {
        fn(ch, i++);
        if (ch.group) visit(ch);
      }
    };
    if (this.root) visit(this.root);
  }

  forEachNodeAfterFilterAndSort(fn: (node: RowNode<TData>, index: number) => void): void {
    let i = 0;
    const visit = (node: RowNode<TData>): void => {
      for (const ch of node.childrenAfterSort ?? node.childrenAfterFilter ?? []) {
        fn(ch, i++);
        if (ch.group) visit(ch);
      }
    };
    if (this.root) visit(this.root);
  }

  getAllLeafNodes(): RowNode<TData>[] {
    return this.allLeafNodes;
  }

  /* ------------------------------------------------------------------ hooks */

  onGroupExpandedChanged(node: RowNode<TData> | null): void {
    if (node) {
      this.expansionOverrides.set(node.getGroupPath(), node.expanded);
    }
    this.reflatten();
    this.ctx.scheduleRender();
  }

  expandAll(expand: boolean): void {
    this.pendingExpansion = null;
    this.expansionOverrides.clear();
    for (const [path, g] of this.groupsByPath) {
      g.expanded = expand;
      this.expansionOverrides.set(path, expand);
    }
    this.reflatten();
    this.ctx.events.dispatch({
      type: 'expandOrCollapseAll',
      api: this.ctx.api,
      context: this.ctx.options.get('context'),
    });
    this.ctx.scheduleRender();
  }

  getExpandedGroupPaths(): string[] {
    if (this.pendingExpansion) return [...this.pendingExpansion];
    const out: string[] = [];
    for (const [path, g] of this.groupsByPath) if (g.expanded) out.push(path);
    return out;
  }

  setExpandedGroupPaths(paths: string[]): void {
    // No groups yet, or a held refresh is about to build others.
    if (this.groupsByPath.size === 0 || this.held?.from === 0) {
      this.pendingExpansion = [...paths];
      return;
    }
    this.applyExpansion(paths);
    this.reflatten();
    this.ctx.scheduleRender();
  }

  /** Listed groups open, all others closed. */
  private applyExpansion(paths: string[]): void {
    this.pendingExpansion = null;
    this.expansionOverrides.clear();
    const set = new Set(paths);
    for (const [path, g] of this.groupsByPath) {
      g.expanded = set.has(path);
      this.expansionOverrides.set(path, g.expanded);
    }
    // Groups that don't exist yet open when their rows arrive.
    for (const path of set) this.expansionOverrides.set(path, true);
  }

  onRowDataPatched(nodes: RowNode<TData>[]): void {
    // A cell value changed in place: re-run filter→…→flatten (group keys may
    // not change from setDataValue; a full regroup requires applyTransaction).
    void nodes;
    this.refreshModel('filter');
  }

  onSortChanged(): void {
    this.refreshModel('sort');
  }

  onFilterChanged(): void {
    this.refreshModel('filter');
  }

  setPageWindow(start: number, end: number): void {
    this.pageWindow = { start, end };
    this.applyPageWindowInternal();
    this.ctx.scheduleRender();
  }

  clearPageWindow(): void {
    this.pageWindow = null;
    this.applyPageWindowInternal();
    this.ctx.scheduleRender();
  }

  private dispatchRowDataUpdated(result?: RowDataTransactionResult<TData>): void {
    this.whenRefreshed(() =>
      this.ctx.events.dispatch({
        type: 'rowDataUpdated',
        api: this.ctx.api,
        context: this.ctx.options.get('context'),
        add: result?.add,
        update: result?.update,
        remove: result?.remove,
      }),
    );
  }
}
