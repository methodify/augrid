import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';

interface Row { id: string; region: string; amount: number }
const rows = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: `r${i}`, region: i % 2 ? 'North' : 'South', amount: i }));

afterEach(() => vi.restoreAllMocks());

/** Work that depends on every row must not run on every frame. */
describe('repeated work', () => {
  it('reads the rows for the header checkbox when the selection or the rows change, not on each render', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'id' }, { field: 'amount', filter: 'number' }],
      rowData: rows(50),
      getRowId: (p) => p.data.id,
      rowSelection: { mode: 'multiRow' },
    });
    const box = () => m.host.querySelector<HTMLInputElement>('[data-au-header-checkbox]')!;
    const walk = vi.spyOn(m.ctx.rowModel as Required<typeof m.ctx.rowModel>, 'forEachNodeAfterFilter');
    m.api.getRowNode('r3')!.setSelected(true);
    m.paint();
    expect(box().indeterminate).toBe(true);
    walk.mockClear();
    for (let i = 0; i < 5; i++) m.paint();
    expect(walk).not.toHaveBeenCalled();

    // Only the selected row is left, so "some" becomes "all", and back.
    m.api.setFilterModel({ amount: { filterType: 'number', conditions: [{ type: 'equals', filter: 3 }] } });
    m.paint();
    expect([box().checked, box().indeterminate]).toEqual([true, false]);
    m.api.applyTransaction({ add: [{ id: 'new', region: 'North', amount: 3 }] });
    m.paint();
    expect([box().checked, box().indeterminate]).toEqual([false, true]);
    m.api.deselectAll();
    m.paint();
    expect([box().checked, box().indeterminate]).toEqual([false, false]);
  });

  it('asks `isRowSelectable` again each time, because its answer can change by itself', () => {
    let locked = true;
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'id' }],
      rowData: rows(2),
      getRowId: (p) => p.data.id,
      rowSelection: { mode: 'multiRow' },
    });
    m.api.getRowNode('r0')!.setSelected(true);
    expect(m.ctx.selection.getHeaderState()).toBe('indeterminate');
    m.api.setGridOption('rowSelection', {
      mode: 'multiRow',
      isRowSelectable: (n) => n.id === 'r0' || !locked,
    });
    expect(m.ctx.selection.getHeaderState()).toBe(true);
    locked = false;
    expect(m.ctx.selection.getHeaderState()).toBe('indeterminate');
  });

  it('keeps group checkboxes current while their rows are selected, filtered, and removed', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'region', rowGroup: true }, { field: 'amount', filter: 'number' }],
      rowData: rows(4),
      getRowId: (p) => p.data.id,
      rowSelection: { mode: 'multiRow', groupSelects: 'descendants' },
    });
    const south = () => m.api.getDisplayedRowAtIndex(0)!.isSelected();
    expect(south()).toBe(false);
    m.api.getRowNode('r0')!.setSelected(true);
    expect(south()).toBeUndefined();
    m.api.setFilterModel({ amount: { filterType: 'number', conditions: [{ type: 'lessThan', filter: 2 }] } });
    expect(south()).toBe(true);
    m.api.setFilterModel(null);
    expect(south()).toBeUndefined();
    m.api.applyTransaction({ remove: [{ id: 'r2' } as Row] });
    expect(south()).toBe(true);
  });

  it('keeps the loading panel between renders, so its spinner turns steadily', () => {
    const m = mountGrid<Row>({ columnDefs: [{ field: 'id' }], rowData: [], loading: true });
    const spinner = () => m.host.querySelector('.au-loading-spinner');
    const first = spinner();
    expect(first).not.toBeNull();
    m.paint();
    expect(spinner()).toBe(first);
    m.api.setGridOption('loading', false);
    m.paint();
    expect(m.host.querySelector('.au-overlay-panel')!.textContent).toBe('No rows to show');
    m.api.setGridOption('rowData', rows(1));
    m.paint();
    expect(m.host.querySelector<HTMLElement>('.au-overlay')!.hidden).toBe(true);
    m.api.setGridOption('loading', true);
    m.paint();
    expect(m.host.querySelector<HTMLElement>('.au-overlay')!.hidden).toBe(false);
    expect(spinner()).not.toBeNull();
  });

  it('lays out the rows once for all the heights measured in one pass', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(70);
    let asked = 0;
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'region', autoHeight: true }],
      rowData: rows(200),
      getRowHeight: () => (asked++, null),
    });
    expect(m.api.getDisplayedRowAtIndex(0)!.rowHeight).toBe(70);
    expect(m.api.getDisplayedRowAtIndex(5)!.rowHeight).toBe(70);
    // Once when the rows arrive, and once when the first pass is measured.
    expect(asked).toBeLessThanOrEqual(3 * 200);
  });
});
