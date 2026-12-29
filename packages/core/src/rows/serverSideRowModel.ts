import type { GridContext } from '../context.js';
import type { IRowModel } from './rowModel.js';
import { RowNode } from './rowNode.js';
import { binarySearchLE } from '../utils/general.js';
import type {
  GroupKey,
  ServerSideBlockRef,
  ServerSideDatasource,
  ServerSideRefreshResult,
  ServerSideRowsParams,
} from '../types/serverSide.js';

type RefreshOutcome = 'loaded' | 'failed' | 'superseded';

interface SSBlock<TData> {
  nodes: (RowNode<TData> | undefined)[];
  state: 'loading' | 'loaded' | 'failed';
  /**
   * Request token: bumped on every request for this block. An answer whose
   * token no longer matches was superseded (by a refresh, or a later request)
   * and is dropped — the store-wide generation only covers purges.
   */
  req: number;
  /** Reports the current request's outcome to the refresh call that made it. */
  onSettled?: (outcome: RefreshOutcome) => void;
}

/** One store = the (windowed) children list of one expanded parent. */
interface SSStore<TData> {
  /** Raw key path from root to this store's parent; [] = root. */
  path: GroupKey[];
  /** Lossless cache key: JSON.stringify(path) — preserves null vs '' vs 0. */
  key: string;
  level: number;
  parentNode: RowNode<TData> | null;
  blocks: Map<number, SSBlock<TData>>;
  /** Exact child count when the datasource reported it. */
  rowCount: number | null;
  /** Speculative count while unknown (grows as blocks load; never synthesized). */
  virtualCount: number;
}

interface Slot<TData> {
  store: SSStore<TData>;
  childIdx: number;
}

const pathKey = (path: GroupKey[]): string => JSON.stringify(path);

/**
 * Server-side row model: lazy per-parent group expansion for
 * hierarchies too large to materialize (real consumer case: ~240K leaves
 * under a 7-level product tree). Each expansion fetches that parent's children through
 * `serverSideDatasource.getRows` — block-windowed within the parent, so a
 * 73K-child parent pages instead of loading whole. Group rows carry
 * SERVER-computed aggregate values in their data; the grid never
 * re-aggregates. Commits to group rows are always event-routed
 * (cellEditRequest with the raw groupKeys path — see pivotContext).
 */
export class ServerSideRowModel<TData = unknown> implements IRowModel<TData> {
  readonly type = 'serverSide' as const;

  private ctx: GridContext<TData>;
  private stores = new Map<string, SSStore<TData>>();
  /** Expanded paths survive purge (sort/filter change) and re-open lazily. */
  private expandedPaths = new Set<string>();
  /** Flattened display slots; rebuilt on structural change. */
  private slots: Slot<TData>[] = [];
  private slotsDirty = true;
  /** Top of each slot, then the total height. Null while every row has the default height. */
  private tops: Float64Array | null = null;
  private topsDirty = true;
  private generation = 0;
  private started = false;
  private anyLoaded = false;
  /** The datasource in use, so that it can be released when it is replaced. */
  private datasource: ServerSideDatasource<TData> | undefined;
  /** Row group and value columns the cached rows were requested with. */
  private requestedGroups = '';
  private requestedValues = '';

  constructor(ctx: GridContext<TData>) {
    this.ctx = ctx;
  }

  /* ---------------------------------------------------------------- helpers */

  private blockSize(): number {
    return this.ctx.options.get('cacheBlockSize') ?? 100;
  }

  private rowH(): number {
    return this.ctx.options.get('rowHeight') ?? 32;
  }

  private groupCols(): { colId: string; field: string }[] {
    return this.ctx.columnModel
      .getRowGroupColumns()
      .map((c) => ({ colId: c.colId, field: c.getColDef().field ?? c.colId }));
  }

  /* -------------------------------------------------------------- lifecycle */

  start(): void {
    this.started = true;
    this.datasource = this.ctx.options.get('serverSideDatasource');
    this.recordColumns();
    const root = this.ensureStore([], null);
    this.loadBlock(root, 0);
  }

  destroy(): void {
    this.generation++;
    this.datasource?.destroy?.();
    this.datasource = undefined;
    this.dropStores();
    this.slots = [];
  }

  onDatasourceChanged(): void {
    const next = this.ctx.options.get('serverSideDatasource');
    const old = this.datasource;
    if (next === old) return;
    this.datasource = next;
    old?.destroy?.();
  }

  private valueCols(): { colId: string; aggFunc?: string }[] {
    return this.ctx.columnModel
      .getValueColumns()
      .map((c) => ({ colId: c.colId, aggFunc: (c.aggFunc as string | null) ?? undefined }));
  }

  /** Returns whether the columns that shape the request changed since last time. */
  private recordColumns(): boolean {
    const groups = JSON.stringify(this.groupCols());
    const values = JSON.stringify(this.valueCols());
    const regrouped = groups !== this.requestedGroups;
    if (!regrouped && values === this.requestedValues) return false;
    // Expanded paths are keys of the old grouping and mean nothing in the new one.
    if (regrouped) this.expandedPaths.clear();
    this.requestedGroups = groups;
    this.requestedValues = values;
    return true;
  }

  /* ----------------------------------------------------------------- stores */

  private ensureStore(path: GroupKey[], parentNode: RowNode<TData> | null): SSStore<TData> {
    const key = pathKey(path);
    let store = this.stores.get(key);
    if (!store) {
      // Until the first block lands, show ONE loading row — not a speculative
      // block. A tree expand's fan-out is usually far smaller than a block;
      // allocating blockSize blank rows pushed content down and then snapped
      // back. When the parent's child count is already known (prior
      // load), allocate exactly that many skeleton rows.
      const known = parentNode && parentNode.allChildrenCount > 0 ? parentNode.allChildrenCount : 0;
      store = {
        path,
        key,
        level: path.length,
        parentNode,
        blocks: new Map(),
        rowCount: null,
        virtualCount: known > 0 ? known : 1,
      };
      this.stores.set(key, store);
    } else if (parentNode) {
      store.parentNode = parentNode; // reattach after node instances change
    }
    return store;
  }

  private storeSize(store: SSStore<TData>): number {
    return store.rowCount ?? store.virtualCount;
  }

  private loadedNode(store: SSStore<TData>, childIdx: number): RowNode<TData> | undefined {
    const size = this.blockSize();
    const block = store.blocks.get(Math.floor(childIdx / size));
    if (!block || block.state !== 'loaded') return undefined;
    return block.nodes[childIdx - Math.floor(childIdx / size) * size];
  }

  /* -------------------------------------------------------------- flattening */

  private ensureSlots(): void {
    if (!this.slotsDirty && !this.topsDirty) return;
    const { slots, tops } = this;
    if (this.slotsDirty) {
      this.slotsDirty = false;
      this.slots = [];
      const root = this.stores.get(pathKey([]));
      if (root) this.appendStore(root);
    }
    this.topsDirty = false;
    this.layOut();
    if (tops && this.tops) this.holdPosition(slots, tops, this.tops);
  }

  /** Loaded rows are asked for their height. The rest of a store shares one estimate. */
  private layOut(): void {
    const getRowHeight = this.ctx.options.get('getRowHeight');
    this.tops = null;
    if (!getRowHeight) return;
    const { slots } = this;
    const def = this.rowH();
    const estimates = new Map<SSStore<TData>, number>();
    const tops = new Float64Array(slots.length + 1);
    let y = 0;
    for (let i = 0; i < slots.length; i++) {
      const { store, childIdx } = slots[i]!;
      const node = this.loadedNode(store, childIdx);
      let h: number | undefined;
      if (node) {
        node.rowIndex = i;
        h = getRowHeight({ node, data: node.data }) ?? def;
        node.rowHeight = h;
        node.rowTop = y;
      } else {
        h = estimates.get(store);
        if (h === undefined) {
          h = getRowHeight({ node: this.createPlaceholder(store, childIdx), data: undefined }) ?? def;
          estimates.set(store, h);
        }
      }
      tops[i] = y;
      y += h;
    }
    tops[slots.length] = y;
    this.tops = tops;
  }

  /**
   * Rows that load above the view replace an estimate with their real height.
   * Scroll by the difference, so that what the user is looking at stays put:
   * the focused row if only heights changed, else the first row in view (rows
   * may have been added between it and the focus).
   */
  private holdPosition(oldSlots: Slot<TData>[], oldTops: Float64Array, tops: Float64Array): void {
    const { renderer, focus } = this.ctx;
    const scroll = renderer.getScroll().top;
    if (scroll <= 0 || oldSlots.length === 0) return;
    let i = binarySearchLE(oldTops.subarray(0, oldSlots.length), scroll);
    const focused = focus?.getFocusedCell();
    if (
      focused && !focused.rowPinned && oldSlots.length === this.slots.length &&
      focused.rowIndex > i && focused.rowIndex < oldSlots.length &&
      oldTops[focused.rowIndex]! < scroll + renderer.getViewportSize().height
    ) {
      i = focused.rowIndex;
    }
    const anchor = oldSlots[i]!;
    const same = (s: Slot<TData> | undefined): boolean => s?.store === anchor.store && s.childIdx === anchor.childIdx;
    const at = same(this.slots[i]) ? i : this.slots.findIndex(same);
    if (at < 0) return;
    renderer.holdRows(tops[at]! - oldTops[i]!, tops[this.slots.length]!);
  }

  resetRowHeights(): void {
    this.topsDirty = true;
    this.ctx.scheduleRender();
  }

  private appendStore(store: SSStore<TData>): void {
    const size = this.storeSize(store);
    for (let i = 0; i < size; i++) {
      this.slots.push({ store, childIdx: i });
      const node = this.loadedNode(store, i);
      if (node && node.group && node.expanded && node.__ssPath) {
        const child = this.stores.get(pathKey(node.__ssPath));
        if (child) {
          child.parentNode = node;
          this.appendStore(child);
        }
      }
    }
  }

  private invalidateSlots(): void {
    this.slotsDirty = true;
  }

  /* ------------------------------------------------------------- row access */

  getRowCount(): number {
    this.ensureSlots();
    return this.slots.length;
  }

  peekRow(index: number): RowNode<TData> | undefined {
    this.ensureSlots();
    const slot = this.slots[index];
    return slot && this.loadedNode(slot.store, slot.childIdx);
  }

  getRow(index: number): RowNode<TData> | undefined {
    this.ensureSlots();
    const slot = this.slots[index];
    if (!slot) return undefined;
    const { store, childIdx } = slot;
    const size = this.blockSize();
    const blockIdx = Math.floor(childIdx / size);
    let block = store.blocks.get(blockIdx);
    if (!block) {
      this.loadBlock(store, blockIdx);
      block = store.blocks.get(blockIdx);
      if (!block) return undefined;
    }
    const offset = childIdx - blockIdx * size;
    let node = block.nodes[offset];
    if (!node && block.state !== 'loaded') {
      node = this.createPlaceholder(store, childIdx);
      block.nodes[offset] = node;
    }
    if (node) {
      node.rowIndex = index;
      node.rowHeight = this.getRowHeightAt(index); // tracks runtime rowHeight/theme changes
      node.rowTop = this.getRowTop(index);
    }
    return node;
  }

  getRowNode(id: string): RowNode<TData> | undefined {
    for (const store of this.stores.values()) {
      for (const block of store.blocks.values()) {
        if (block.state !== 'loaded') continue;
        for (const node of block.nodes) {
          if (node && node.id === id) return node;
        }
      }
    }
    return undefined;
  }

  forEachNode(fn: (node: RowNode<TData>, index: number) => void): void {
    for (const store of this.stores.values()) {
      for (const block of store.blocks.values()) {
        if (block.state !== 'loaded') continue;
        for (const node of block.nodes) {
          if (node) fn(node, node.rowIndex);
        }
      }
    }
  }

  isDataLoaded(): boolean {
    return this.anyLoaded;
  }

  isRowExpandable(node: RowNode<TData>): boolean {
    return node.group && !node.footer;
  }

  /* --------------------------------------------------------------- geometry */

  getTotalHeight(): number {
    const count = this.getRowCount();
    return this.tops ? this.tops[count]! : count * this.rowH();
  }

  getRowTop(index: number): number {
    this.ensureSlots();
    return this.tops ? (this.tops[index] ?? 0) : index * this.rowH();
  }

  getRowHeightAt(index: number): number {
    this.ensureSlots();
    const { tops } = this;
    return tops && index >= 0 && index < tops.length - 1 ? tops[index + 1]! - tops[index]! : this.rowH();
  }

  getRowIndexAtPixel(y: number): number {
    const count = this.getRowCount();
    if (count <= 0) return 0;
    if (this.tops) return binarySearchLE(this.tops.subarray(0, count), y);
    return Math.max(0, Math.min(count - 1, Math.floor(y / this.rowH())));
  }

  /* ------------------------------------------------------------------ hooks */

  onGroupExpandedChanged(node: RowNode<TData> | null): void {
    if (!node || !node.group || !node.__ssPath) return;
    const key = pathKey(node.__ssPath);
    if (node.expanded) {
      this.expandedPaths.add(key);
      const store = this.ensureStore(node.__ssPath, node);
      if (store.blocks.size === 0) this.loadBlock(store, 0);
    } else {
      this.expandedPaths.delete(key);
      // Store stays cached: re-expand is instant and refreshable.
    }
    this.invalidateSlots();
    this.dispatchModelUpdated();
  }

  getExpandedGroupPaths(): string[] {
    return [...this.expandedPaths].sort();
  }

  /**
   * Listed groups open, all others close. A path below a group that isn't
   * loaded opens when its parent's rows arrive, so a deep tree restores one
   * level per round trip, with all groups of a level requested together.
   */
  setExpandedGroupPaths(paths: string[]): void {
    this.expandedPaths = new Set(paths);
    // Collected first: opening a group adds a store, and a datasource may answer at once.
    const nodes: RowNode<TData>[] = [];
    this.forEachNode((n) => nodes.push(n));
    for (const node of nodes) {
      if (!node.group || !node.__ssPath) continue;
      const expanded = this.expandedPaths.has(pathKey(node.__ssPath));
      if (node.expanded !== expanded) {
        node.expanded = expanded;
        node.__version++;
      }
      if (!expanded) continue;
      const store = this.ensureStore(node.__ssPath, node);
      if (store.blocks.size === 0) this.loadBlock(store, 0);
    }
    this.invalidateSlots();
    this.dispatchModelUpdated();
  }

  onRowDataPatched(nodes: RowNode<TData>[]): void {
    const getRowHeight = this.ctx.options.get('getRowHeight');
    // A paste patches many rows one by one: lay out again only for a new height.
    if (getRowHeight && nodes.some((node) => (getRowHeight({ node, data: node.data }) ?? this.rowH()) !== node.rowHeight)) {
      this.topsDirty = true;
    }
    this.ctx.scheduleRender();
  }

  onSortChanged(): void {
    this.purgeAll();
  }

  onFilterChanged(): void {
    this.purgeAll();
  }

  refreshModel(): void {
    this.topsDirty = true; // getRowHeight may have changed
    // The server computes the rows, so there is no pipeline to run. New row
    // group or value columns do change what to ask it for.
    if (this.started && this.recordColumns()) this.purgeAll();
  }

  /** Their pending answers will be ignored, so tell any refresh waiting on them. */
  private dropStores(): void {
    const dropped = [...this.stores.values()];
    this.stores.clear();
    for (const store of dropped) {
      for (const block of store.blocks.values()) this.settle(block, 'superseded');
    }
  }

  private settle(block: SSBlock<TData>, outcome: RefreshOutcome): void {
    const report = block.onSettled;
    block.onSettled = undefined;
    report?.(outcome);
  }

  /** Drop every store (expansion paths survive and re-open lazily as loads land). */
  private purgeAll(): void {
    this.generation++;
    this.recordColumns();
    this.dropStores();
    this.invalidateSlots();
    if (this.started) {
      const root = this.ensureStore([], null);
      this.loadBlock(root, 0);
    }
    this.ctx.scheduleRender();
  }

  /* ------------------------------------------------------------- refreshing */

  /**
   * Refetch loaded blocks IN PLACE (rows stay visible until replaced;
   * selection carries by getRowId). `groupKeys` targets one parent's store —
   * null members and numeric keys round-trip exactly. `fromRow`/`toRow`
   * (offsets WITHIN the parent) narrow to intersecting blocks.
   *
   * Each block reports to the call that last requested it, so overlapping
   * calls settle separately.
   */
  refreshStores(params?: {
    groupKeys?: GroupKey[];
    fromRow?: number;
    toRow?: number;
  }): Promise<ServerSideRefreshResult> {
    const targets: SSStore<TData>[] = [];
    if (params?.groupKeys) {
      const store = this.stores.get(pathKey(params.groupKeys));
      if (store) targets.push(store);
    } else {
      targets.push(...this.stores.values());
    }
    const size = this.blockSize();
    const from = params?.fromRow ?? 0;
    const to = params?.toRow ?? Number.MAX_SAFE_INTEGER;
    const hits: { store: SSStore<TData>; blockIdx: number }[] = [];
    for (const store of targets) {
      for (const blockIdx of store.blocks.keys()) {
        // Every existing block is re-requested — loaded, loading, OR failed.
        // A refresh means "what you hold no longer answers my question"; a
        // block still in flight holds a question, not an answer, and its
        // pending reply (possibly from a datasource the consumer has since
        // swapped out) must not be installed. The per-block token in
        // requestRows retires it.
        const first = blockIdx * size;
        if (first + size - 1 < from || first > to) continue;
        hits.push({ store, blockIdx });
      }
    }

    const failures: ServerSideBlockRef[] = [];
    const superseded: ServerSideBlockRef[] = [];
    // Collected first: a datasource may answer synchronously, and the count
    // must not reach zero before every block has been requested.
    return new Promise((resolve) => {
      let waiting = hits.length;
      const finish = () =>
        resolve({
          status: failures.length ? 'failed' : superseded.length ? 'superseded' : 'complete',
          blockCount: hits.length,
          failures,
          superseded,
        });
      if (waiting === 0) finish();
      for (const { store, blockIdx } of hits) {
        this.requestRows(store, blockIdx, (outcome) => {
          if (outcome !== 'loaded') {
            const startRow = blockIdx * size;
            (outcome === 'failed' ? failures : superseded).push({
              groupKeys: [...store.path],
              startRow,
              endRow: startRow + size,
            });
          }
          if (--waiting === 0) finish();
        });
      }
    });
  }

  /* ---------------------------------------------------------------- loading */

  private loadBlock(store: SSStore<TData>, blockIdx: number): void {
    if (store.blocks.has(blockIdx)) return;
    store.blocks.set(blockIdx, {
      nodes: new Array<RowNode<TData> | undefined>(this.blockSize()),
      state: 'loading',
      req: 0,
    });
    this.requestRows(store, blockIdx);
  }

  private requestRows(
    store: SSStore<TData>,
    blockIdx: number,
    onSettled?: (outcome: RefreshOutcome) => void,
  ): void {
    const ds: ServerSideDatasource<TData> | undefined = this.ctx.options.get('serverSideDatasource');
    const block = store.blocks.get(blockIdx);
    if (!block) return;
    this.settle(block, 'superseded');
    block.onSettled = onSettled;
    if (!ds) {
      this.failBlock(block);
      return;
    }
    const size = this.blockSize();
    const startRow = blockIdx * size;
    const gen = this.generation;
    const req = ++block.req;
    const params: ServerSideRowsParams<TData> = {
      groupKeys: store.path,
      rowGroupCols: this.groupCols(),
      valueCols: this.valueCols(),
      startRow,
      endRow: startRow + size,
      sortModel: this.ctx.sort.getSortModel(),
      filterModel: this.ctx.filters.getModel(),
      success: (result) => this.onLoadSuccess(store, blockIdx, gen, req, result),
      fail: () => this.onLoadFail(store, blockIdx, gen, req),
    };
    ds.getRows(params);
  }

  private onLoadSuccess(
    store: SSStore<TData>,
    blockIdx: number,
    gen: number,
    req: number,
    result: { rowData: TData[]; rowCount?: number },
  ): void {
    if (gen !== this.generation || this.ctx.destroyed) return;
    const block = store.blocks.get(blockIdx);
    if (!block || block.req !== req) return; // superseded answer
    const size = this.blockSize();
    const startRow = blockIdx * size;
    const getRowId = this.ctx.options.get('getRowId');
    const isGroup = this.ctx.options.get('isServerSideGroup');
    const getKey = this.ctx.options.get('getServerSideGroupKey');
    const groupCols = this.groupCols();
    const levelCol = groupCols[store.level];

    const parentKeys = store.path.map((k) => (k == null ? '' : String(k)));
    const nodes = new Array<RowNode<TData> | undefined>(size);
    const count = Math.min(result.rowData.length, size);
    for (let i = 0; i < count; i++) {
      const data = result.rowData[i] as TData;
      const group = isGroup ? isGroup(data) : store.level < groupCols.length;
      const rawKey: GroupKey = group
        ? getKey
          ? getKey(data)
          : (((data as Record<string, unknown>)[levelCol?.field ?? ''] ?? null) as GroupKey)
        : null;
      const id = getRowId ? getRowId({ data, level: store.level, parentKeys }) : undefined;
      const node = new RowNode<TData>(this.ctx, id);
      node.data = data;
      node.level = store.level;
      node.group = group;
      node.field = group ? (levelCol?.colId ?? null) : null;
      node.parent = store.parentNode;
      node.rowHeight = this.rowH();
      node.__sourceIndex = startRow + i;
      if (group) {
        node.__serverKey = rawKey;
        node.key = rawKey == null ? '' : String(rawKey);
        node.__ssPath = [...store.path, rawKey];
        const childKey = pathKey(node.__ssPath);
        if (this.expandedPaths.has(childKey)) {
          node.expanded = true;
          const child = this.ensureStore(node.__ssPath, node);
          if (child.blocks.size === 0) this.loadBlock(child, 0);
        }
        const child = this.stores.get(childKey);
        node.allChildrenCount = child?.rowCount ?? 0;
      }
      nodes[i] = node;
    }
    block.nodes = nodes;
    block.state = 'loaded';
    if (getRowId) this.ctx.selection.adoptNodes(nodes);
    this.anyLoaded = true;

    if (result.rowCount != null && result.rowCount >= 0) {
      store.rowCount = result.rowCount;
    } else if (store.rowCount == null) {
      // Honest speculation: grow only by evidence (full block → assume more).
      store.virtualCount = Math.max(
        store.virtualCount,
        startRow + result.rowData.length + (result.rowData.length === size ? size : 0),
      );
      if (result.rowData.length < size) store.rowCount = startRow + result.rowData.length;
    }
    const parent = store.parentNode;
    if (parent && store.rowCount != null && parent.allChildrenCount !== store.rowCount) {
      parent.allChildrenCount = store.rowCount;
      parent.__version++; // its cell shows the count
    }

    this.invalidateSlots();
    this.dispatchModelUpdated();
    // A modelUpdated listener may have refreshed again; that call owns the block now.
    if (block.req === req) this.settle(block, 'loaded');
  }

  private onLoadFail(store: SSStore<TData>, blockIdx: number, gen: number, req: number): void {
    if (gen !== this.generation || this.ctx.destroyed) return;
    const block = store.blocks.get(blockIdx);
    if (!block || block.req !== req) return; // superseded failure
    this.failBlock(block);
    this.ctx.scheduleRender();
  }

  /** A failed REFRESH keeps the rows it was replacing; only a first load has none. */
  private failBlock(block: SSBlock<TData>): void {
    if (block.state !== 'loaded') block.state = 'failed';
    this.settle(block, 'failed');
  }

  private createPlaceholder(store: SSStore<TData>, childIdx: number): RowNode<TData> {
    const node = new RowNode<TData>(this.ctx, `ss-loading-${store.key}-${childIdx}`);
    node.level = store.level;
    node.parent = store.parentNode;
    node.rowHeight = this.rowH();
    node.__loading = true;
    return node;
  }

  private dispatchModelUpdated(): void {
    this.ctx.events.dispatch({
      type: 'modelUpdated',
      api: this.ctx.api,
      context: this.ctx.options.get('context'),
      step: 'data',
      newData: true,
    });
    this.ctx.scheduleRender();
  }
}
