import { Grid } from '../grid.js';
import type { GridOptions } from '../types/gridOptions.js';

/** A real grid in jsdom with an 800x300 viewport. `paint()` renders now instead of on the next frame. */
export function mountGrid<TData>(options: GridOptions<TData>) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const grid = new Grid<TData>(host, options);
  const ctx = grid.getContext();
  const paint = (): void => ctx.renderer.renderNow();
  ctx.renderer.setViewportSizeForTesting(800, 300);
  paint();
  const cell = (row: number, colId: string, band = '.au-body'): HTMLElement =>
    host.querySelector<HTMLElement>(
      `${band} .au-row[data-au-row-index="${row}"] .au-cell[data-au-col="${colId}"]`,
    )!;
  return {
    grid,
    api: grid.api,
    ctx,
    host,
    paint,
    cell,
    text: (row: number, colId: string, band?: string) => cell(row, colId, band)?.textContent ?? null,
    header: (colId: string) => host.querySelector<HTMLElement>(`.au-header-cell[data-au-header-col="${colId}"]`)!,
    /** A real click's event sequence on one element. */
    click(el: Element, init: MouseEventInit = {}): void {
      for (const type of ['mousedown', 'mouseup', 'click'] as const) {
        el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
      }
    },
    key(el: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
      const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true, ...init });
      el.dispatchEvent(e);
      return e;
    },
    /** Let microtasks and one animation frame pass. */
    frame: () => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))),
  };
}
