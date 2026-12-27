import type { GridContext } from '../context.js';
import type { GridState } from '../types/base.js';
import type { GridEventName } from '../types/events.js';

type StateKey = keyof GridState;

const KEYS_BY_EVENT: Partial<Record<GridEventName, StateKey[]>> = {
  columnMoved: ['columns'],
  columnVisible: ['columns'],
  columnPinned: ['columns'],
  columnResized: ['columns'],
  columnRowGroupChanged: ['columns'],
  columnPivotChanged: ['columns'],
  columnValueChanged: ['columns'],
  newColumnsLoaded: ['columns', 'columnGroups'],
  columnGroupOpened: ['columnGroups'],
  sortChanged: ['columns'],
  filterChanged: ['filter'],
  pivotModeChanged: ['pivotMode'],
  // Expansion, regrouping and row count changes (which can move the page).
  modelUpdated: ['expandedGroups', 'pagination'],
  paginationChanged: ['pagination'],
  gridSizeChanged: ['pagination'], // automatic page size
};

/**
 * Dispatches `stateUpdated` when part of `api.getState()` changed. Events only
 * say which parts to look at; one microtask later those are compared with their
 * last known value, so a burst of changes is one event and a change that was
 * undone, or that getState() does not cover, is none.
 */
export class StateWatcher<TData = unknown> {
  private known: Partial<Record<StateKey, string>> = {};
  private dirty = new Set<StateKey>();
  private scheduled = false;
  private unsubs: (() => void)[] = [];

  constructor(private ctx: GridContext<TData>) {
    const state = ctx.api.getState();
    for (const key of ['columns', 'columnGroups', 'filter', 'quickFilter', 'pivotMode', 'expandedGroups', 'pagination'] as const) {
      this.known[key] = serialize(state[key]);
    }
    for (const type of Object.keys(KEYS_BY_EVENT) as GridEventName[]) {
      const keys = KEYS_BY_EVENT[type]!;
      const listener = (e: unknown): void => {
        // A resize drag reports once, when it ends.
        if ((e as { finished?: boolean }).finished === false) return;
        this.mark(...keys);
      };
      ctx.events.addEventListener(type, listener);
      this.unsubs.push(() => ctx.events.removeEventListener(type, listener));
    }
  }

  mark(...keys: StateKey[]): void {
    for (const k of keys) this.dirty.add(k);
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      if (!this.ctx.destroyed) this.flush();
    });
  }

  /** Report pending changes now (also called right before the grid is destroyed). */
  flush(): void {
    if (this.dirty.size === 0) return;
    const state = this.ctx.api.getState();
    const sources: StateKey[] = [];
    for (const key of this.dirty) {
      const now = serialize(state[key]);
      if (now === this.known[key]) continue;
      this.known[key] = now;
      sources.push(key);
    }
    this.dirty.clear();
    if (sources.length === 0) return;
    this.ctx.events.dispatch({
      type: 'stateUpdated',
      api: this.ctx.api,
      context: this.ctx.options.get('context'),
      sources,
    });
  }

  destroy(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.dirty.clear();
  }
}

const serialize = (value: unknown): string => JSON.stringify(value) ?? '';
