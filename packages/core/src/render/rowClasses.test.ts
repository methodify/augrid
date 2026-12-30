import { describe, expect, it } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { GridOptions } from '../types/gridOptions.js';

interface Row { id: string; full?: boolean; hot?: boolean }

const setup = (extra: GridOptions<Row> = {}) =>
  mountGrid<Row>({
    columnDefs: [{ field: 'id' }],
    rowData: [{ id: 'a' }, { id: 'b', full: true, hot: true }, { id: 'c', hot: true }],
    getRowId: (p) => p.data.id,
    ...extra,
  });
const row = (host: HTMLElement, id: string) => host.querySelector<HTMLElement>(`.au-row[data-au-row-id="${id}"]`)!;

describe('row classes and styles on full-width rows', () => {
  const options: GridOptions<Row> = {
    isFullWidthRow: (p) => !!p.rowNode.data?.full,
    fullWidthCellRenderer: () => 'full',
    rowClass: 'mine',
    getRowClass: (p) => (p.data?.hot ? ['x', 'y'] : undefined),
    rowClassRules: { ruled: (p) => !!p.data?.hot },
    getRowStyle: (p) => (p.data?.hot ? { color: 'red', height: '5px', transform: 'none' } : undefined),
  };

  it('apply to rows chosen by isFullWidthRow, and leave the position to the grid', () => {
    const { host, api, paint, grid } = setup(options);
    const b = row(host, 'b');
    expect(b.classList.contains('au-fullwidth-row')).toBe(true);
    for (const c of ['mine', 'x', 'y', 'ruled']) expect(b.classList.contains(c)).toBe(true);
    expect(b.style.color).toBe('red');
    expect(b.style.height).toBe('32px');
    expect(b.style.transform).toBe('translateY(32px)');
    api.applyTransaction({ update: [{ id: 'b', full: true }] });
    paint();
    expect(row(host, 'b').classList.contains('ruled')).toBe(false);
    expect(row(host, 'b').classList.contains('mine')).toBe(true);
    expect(row(host, 'b').style.color).toBe('');
    expect(row(host, 'b').style.height).toBe('32px');
    grid.destroy();
  });

  it('leave detail panels alone', () => {
    const { host, api, paint, ctx, grid } = setup({
      ...options,
      isFullWidthRow: undefined,
      masterDetail: true,
      detailCellRenderer: () => 'detail',
    });
    api.setRowNodeExpanded(ctx.rowModel.getRow(2)!, true);
    paint();
    const detail = host.querySelector<HTMLElement>('.au-detail-row')!;
    expect(detail.classList.contains('mine')).toBe(false);
    expect(detail.classList.contains('ruled')).toBe(false);
    expect(detail.style.color).toBe('');
    grid.destroy();
  });
});

describe('hovered row', () => {
  it('keeps the hover class when its own class changes', () => {
    const { host, api, paint, cell, grid } = setup({ rowClassRules: { ruled: (p) => !!p.data?.hot } });
    cell(0, 'id').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(row(host, 'a').classList.contains('au-row-hover')).toBe(true);
    api.applyTransaction({ update: [{ id: 'a', hot: true }] });
    paint();
    expect(row(host, 'a').classList.contains('ruled')).toBe(true);
    expect(row(host, 'a').classList.contains('au-row-hover')).toBe(true);
    cell(2, 'id').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    paint();
    expect([...host.querySelectorAll('.au-row-hover')].every((e) => e.getAttribute('data-au-row-id') === 'c')).toBe(true);
    grid.destroy();
  });
});
