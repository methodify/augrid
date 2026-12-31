import type { GridContext } from '../context.js';
import { loadedRow, type IRowModel } from '../rows/rowModel.js';

/** Where rows are now, by id. Made for one update, because it keeps what it found. */
export class RowLookup<TData = unknown> {
  private indexes: Map<string, number> | null = null;

  constructor(private model: IRowModel<TData>) {}

  /** Id of the row at `index`, or null if there is none or it hasn't loaded. */
  idAt(index: number): string | null {
    return loadedRow(this.model, index)?.id ?? null;
  }

  isExpanded(index: number): boolean {
    return loadedRow(this.model, index)?.expanded === true;
  }

  /** Displayed index of a row, or -1. */
  indexOf(id: string): number {
    if (this.model.type === 'clientSide') {
      const node = this.model.getRowNode(id);
      // Its index is out of date if the row is hidden or on another page.
      if (node) return this.idAt(node.rowIndex) === id ? node.rowIndex : -1;
    }
    if (!this.indexes) {
      this.indexes = new Map();
      for (let i = 0, count = this.model.getRowCount(); i < count; i++) {
        const at = this.idAt(i);
        if (at !== null) this.indexes.set(at, i);
      }
    }
    return this.indexes.get(id) ?? -1;
  }

  /** A row may still load at `index`, so a missing row isn't gone yet. */
  mayLoad(index: number): boolean {
    if (this.model.type === 'clientSide') return false;
    const last = this.model.getRowCount() - 1;
    // Past the end, more rows come only while the end itself is loading.
    return this.idAt(Math.min(index, last)) === null;
  }
}

/**
 * The displayed rows changed. With `cellSelectionFollowsRows`, move the focused cell and the ranges
 * to where their rows are now. Runs before the application hears of the change and before a render.
 */
export function followRows<TData>(ctx: GridContext<TData>): void {
  if (!ctx.options.is('cellSelectionFollowsRows') || !ctx.focus) return;
  const { focus, range } = ctx;
  const before = focus.getFocusedCell();
  if (!before && !range?.getFrames().length) return;
  const rows = new RowLookup(ctx.rowModel);
  const outcome = focus.followRow(rows);
  // Both are in place before either is announced: a listener can read the other.
  const rangesChanged = range?.followRows(
    rows,
    before,
    outcome === 'lost' ? null : focus.getFocusedCell(),
    outcome === 'parent',
  );
  if (outcome === 'moved' || outcome === 'parent') focus.announceMove();
  if (rangesChanged) range!.announceMove();
}
