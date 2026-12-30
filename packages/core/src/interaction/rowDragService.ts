import { carryTheme } from '../style/theme.js';
import type { GridContext } from '../context.js';
import { peekRow, type IRowModel } from '../rows/rowModel.js';
import type { RowNode } from '../rows/rowNode.js';

/**
 * Drop slot (0..rowCount) for a y offset into the body. Slot i means "insert before row i"; the
 * last one appends. Reads positions only, so no row is requested from a server.
 */
export function dropSlotAtY(
  model: Pick<IRowModel, 'getRowCount' | 'getRowIndexAtPixel' | 'getRowTop' | 'getRowHeightAt'>,
  y: number,
): number {
  if (model.getRowCount() === 0) return 0;
  const i = model.getRowIndexAtPixel(y);
  return y < model.getRowTop(i) + model.getRowHeightAt(i) / 2 ? i : i + 1;
}

/**
 * Row drag-to-reorder. The handle (`data-au-row-drag`, rendered by cells whose
 * colDef sets `rowDrag`) starts a gesture; document listeners live only while
 * dragging (mirrors ColumnDragService). `rowDragManaged` reorders the
 * client-side model on drop when no sort/group/filter is active; unmanaged
 * consumers drive their own reorder from the rowDrag* events.
 */
export class RowDragService<TData = unknown> {
  private ctx: GridContext<TData>;
  private activeCleanup: (() => void) | null = null;
  private suppressNextClick = false;

  constructor(ctx: GridContext<TData>) {
    this.ctx = ctx;
  }

  shouldSwallowClick(): boolean {
    const v = this.suppressNextClick;
    this.suppressNextClick = false;
    return v;
  }

  private armClickSuppression(): void {
    this.suppressNextClick = true;
    setTimeout(() => {
      this.suppressNextClick = false;
    }, 0);
  }

  /** Managed reorder is only truthful on the natural row order. */
  canManageReorder(): boolean {
    if (!this.ctx.options.is('rowDragManaged')) return false;
    if (this.ctx.rowModel.type !== 'clientSide') return false;
    const sorted = this.ctx.columnModel.getPrimaryColumns().some((c) => c.sort != null);
    const grouped = this.ctx.columnModel.getRowGroupColumns().length > 0;
    // Tree data derives the order from the hierarchy, like grouping does.
    return !sorted && !grouped && !this.ctx.options.is('treeData');
  }

  beginDrag(node: RowNode<TData>, startEvent: MouseEvent): void {
    if (node.group || node.detail || node.rowPinned != null) return;
    this.activeCleanup?.();
    const ctx = this.ctx;
    let dragging = false;
    let ghost: HTMLElement | null = null;
    let indicator: HTMLElement | null = null;
    let lastSlot = -1;
    const startY = startEvent.clientY;

    /** `slot`: where the row would land, 0..rowCount; -1 when canceled. */
    const dispatch = (type: string, e: MouseEvent, slot: number): void => {
      const overIndex = Math.min(slot, ctx.rowModel.getRowCount() - 1);
      ctx.events.dispatch({
        type,
        api: ctx.api,
        context: ctx.options.get('context'),
        node,
        data: node.data,
        overIndex,
        overNode: overIndex >= 0 ? peekRow(ctx.rowModel, overIndex) : undefined,
        dropPosition: slot < 0 ? null : slot > overIndex ? 'after' : 'before',
        y: e.clientY,
        vDirection: e.clientY > startY ? 'down' : e.clientY < startY ? 'up' : null,
        event: e,
      } as never);
    };

    const bodyY = (e: MouseEvent): number => {
      const rect = ctx.renderer.eRoot.getBoundingClientRect();
      return e.clientY - rect.top - this.bodyTop() + ctx.renderer.getScroll().top;
    };

    const onMove = (e: MouseEvent): void => {
      if (!dragging) {
        if (Math.abs(e.clientY - startY) <= 4) return;
        dragging = true;
        ghost = document.createElement('div');
        ghost.className = 'au-drag-ghost';
        ghost.style.position = 'fixed';
        ghost.textContent = this.ctx.options.get('rowDragText')?.(node) ?? `1 row`;
        carryTheme(ctx.renderer.eRoot, ghost);
        document.body.appendChild(ghost);
        indicator = document.createElement('div');
        indicator.className = 'au-row-drop-indicator';
        ctx.renderer.eRoot.appendChild(indicator);
        dispatch('rowDragEnter', e, node.rowIndex);
      }
      e.preventDefault();
      if (ghost) {
        ghost.style.left = `${e.clientX + 12}px`;
        ghost.style.top = `${e.clientY + 12}px`;
      }
      const slot = dropSlotAtY(ctx.rowModel, bodyY(e));
      if (slot !== lastSlot) {
        lastSlot = slot;
        if (indicator) {
          const { rowModel } = ctx;
          const yTop = slot < rowModel.getRowCount() ? rowModel.getRowTop(slot) : rowModel.getTotalHeight();
          indicator.style.top = `${this.bodyTop() + yTop - ctx.renderer.getScroll().top}px`;
        }
      }
      dispatch('rowDragMove', e, lastSlot);
    };

    const finish = (e: MouseEvent | null, cancelled: boolean): void => {
      const wasDragging = dragging;
      const slot = lastSlot;
      cleanup();
      if (!wasDragging) return;
      this.armClickSuppression();
      if (cancelled || !e) {
        dispatch('rowDragLeave', e ?? startEvent, -1);
        return;
      }
      if (this.canManageReorder() && slot >= 0) {
        this.ctx.rowModel.moveRowToIndex?.(node, slot);
      }
      dispatch('rowDragEnd', e, slot);
    };

    const onUp = (e: MouseEvent): void => finish(e, false);
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') finish(null, true);
    };
    const cleanup = (): void => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.removeEventListener('keydown', onKey);
      ghost?.remove();
      indicator?.remove();
      ghost = null;
      indicator = null;
      dragging = false;
      this.activeCleanup = null;
    };
    this.activeCleanup = cleanup;
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    document.addEventListener('keydown', onKey);
  }

  /** Header + floating filter height — the body's y offset inside the root. */
  private bodyTop(): number {
    const root = this.ctx.renderer.eRoot;
    const body = root.querySelector('.au-body') as HTMLElement | null;
    if (!body) return 0;
    return body.getBoundingClientRect().top - root.getBoundingClientRect().top;
  }

  destroy(): void {
    this.activeCleanup?.();
  }
}
