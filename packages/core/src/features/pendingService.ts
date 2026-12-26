import type { GridContext } from '../context.js';
import type {
  PendingCellInfo,
  PendingDirection,
  PendingSummary,
  PendingValue,
} from '../types/cellStates.js';

function directionOf(entry: PendingValue): PendingDirection {
  const { value, from } = entry;
  if (from === undefined) return 'unknown';
  if (Object.is(value, from)) return 'same';
  const a = value instanceof Date ? value.getTime() : value;
  const b = from instanceof Date ? from.getTime() : from;
  if (typeof a === 'number' && typeof b === 'number') return a > b ? 'up' : a < b ? 'down' : 'same';
  return 'unknown';
}

/**
 * Preview values shown in place of stored ones. Display only: the renderer
 * asks this service per cell, and nothing else reads it, so sort, filter,
 * aggregation, copy, export, undo and getState() keep using stored values.
 * Entries are addressed by row id, so rows that load or expand later pick
 * theirs up when they render.
 */
export class PendingService<TData = unknown> {
  private rows = new Map<string, Map<string, PendingCellInfo>>();
  private summary: PendingSummary = { count: 0, up: 0, down: 0, unknown: 0 };

  constructor(private ctx: GridContext<TData>) {}

  get(rowId: string, colId: string): PendingCellInfo | undefined {
    return this.rows.size === 0 ? undefined : this.rows.get(rowId)?.get(colId);
  }

  getSummary(): PendingSummary {
    return { ...this.summary };
  }

  /** Replace the whole overlay. Only cells whose preview changed repaint. */
  set(entries: readonly PendingValue[]): void {
    const prev = this.rows;
    if (entries.length === 0 && prev.size === 0) return;
    const next = new Map<string, Map<string, PendingCellInfo>>();
    for (const e of entries) {
      let row = next.get(e.rowId);
      if (!row) next.set(e.rowId, (row = new Map()));
      row.set(e.colId, { value: e.value, from: e.from, direction: directionOf(e) });
    }
    this.rows = next;

    const summary: PendingSummary = { count: 0, up: 0, down: 0, unknown: 0 };
    const changed: { rowId: string; colId: string }[] = [];
    for (const [rowId, row] of next) {
      const old = prev.get(rowId);
      for (const [colId, info] of row) {
        if (info.direction !== 'same') {
          summary.count++;
          summary[info.direction]++;
        }
        const was = old?.get(colId);
        if (!was || !Object.is(was.value, info.value) || !Object.is(was.from, info.from)) changed.push({ rowId, colId });
      }
    }
    for (const [rowId, row] of prev) {
      const now = next.get(rowId);
      for (const colId of row.keys()) if (!now?.has(colId)) changed.push({ rowId, colId });
    }
    this.summary = summary;
    if (changed.length === 0) return;
    this.ctx.renderer.refreshExactCells(changed);
    this.ctx.events.dispatch({
      type: 'pendingValuesChanged',
      api: this.ctx.api,
      context: this.ctx.options.get('context'),
      summary: this.getSummary(),
    });
  }
}
