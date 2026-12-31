import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { GridOptions } from '../types/gridOptions.js';
import type { ServerSideRowsParams } from '../types/serverSide.js';
import type { GetRowsParams } from '../types/gridOptions.js';

interface Row { id: string; g?: string; v: number }

const mounted: { grid: { destroy(): void }; host: HTMLElement }[] = [];
afterEach(() => {
  for (const m of mounted.splice(0)) { m.grid.destroy(); m.host.remove(); }
});

function mount(options: GridOptions<Row>) {
  const m = mountGrid<Row>({
    columnDefs: [{ field: 'g' }, { field: 'id' }, { field: 'v', editable: true }],
    getRowId: ({ data }) => data.id,
    cellSelection: true,
    cellSelectionFollowsRows: true,
    ...options,
  });
  mounted.push(m);
  return m;
}
type M = ReturnType<typeof mount>;

const flat = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, v: i }));
const grouped = (): Row[] => ['A', 'B', 'C'].flatMap((g) => [0, 1, 2].map((i) => ({ id: `${g}${i}`, g, v: i })));
const groupOptions: GridOptions<Row> = {
  columnDefs: [{ field: 'g', rowGroup: true }, { field: 'id' }, { field: 'v', editable: true }],
  rowData: grouped(),
};
const indexOf = (m: M, id: string): number => m.api.getRowNode(id)!.rowIndex!;
const group = (m: M, key: string) => {
  for (let i = 0; ; i++) {
    const node = m.api.getDisplayedRowAtIndex(i)!;
    if (node.group && node.key === key) return node;
  }
};
const focusRow = (m: M): string | undefined => m.api.getDisplayedRowAtIndex(m.api.getFocusedCell()!.rowIndex)?.id;
const rangeRows = (m: M): (string | undefined)[][] =>
  m.api.getCellRanges().map((r) => {
    const out = [];
    for (let i = Math.min(r.startRowIndex, r.endRowIndex); i <= Math.max(r.startRowIndex, r.endRowIndex); i++)
      out.push(m.api.getDisplayedRowAtIndex(i)?.id);
    return out;
  });
/** Select from one row to another in a column, with the focus on the first. */
function select(m: M, from: string, to = from, colId = 'v'): void {
  const [a, b] = [indexOf(m, from), indexOf(m, to)];
  m.api.setFocusedCell(a, colId);
  m.api.clearCellSelection();
  m.api.addCellRange({ startRowIndex: a, endRowIndex: b, colIds: [colId] });
}

describe('cellSelectionFollowsRows', () => {
  it('is off by default', () => {
    const m = mount({ rowData: flat(5), cellSelectionFollowsRows: undefined });
    select(m, 'r2');
    m.api.applyTransaction({ add: [{ id: 'new', v: 9 }], addIndex: 0 });
    expect(m.api.getFocusedCell()!.rowIndex).toBe(2);
    expect(rangeRows(m)).toEqual([['r1']]);
  });

  it('moves with the rows when a group above opens and closes', () => {
    const m = mount(groupOptions);
    group(m, 'B').setExpanded(true);
    select(m, 'B0', 'B2');
    group(m, 'A').setExpanded(true);
    expect(focusRow(m)).toBe('B0');
    expect(rangeRows(m)).toEqual([['B0', 'B1', 'B2']]);
    group(m, 'A').setExpanded(false);
    expect(focusRow(m)).toBe('B0');
    expect(rangeRows(m)).toEqual([['B0', 'B1', 'B2']]);
  });

  it('is in place, in both, before the application hears of it', () => {
    const m = mount(groupOptions);
    group(m, 'B').setExpanded(true);
    select(m, 'B1');
    const seen: unknown[] = [];
    const see = (e: { type: string }): void => void seen.push([e.type, focusRow(m), rangeRows(m)]);
    for (const type of ['cellFocused', 'cellSelectionChanged', 'modelUpdated'] as const) m.api.addEventListener(type, see);
    group(m, 'A').setExpanded(true);
    expect(seen).toEqual(['cellFocused', 'cellSelectionChanged', 'modelUpdated'].map((t) => [t, 'B1', [['B1']]]));
  });

  it('goes to the closest displayed parent when the row is hidden', () => {
    const m = mount(groupOptions);
    group(m, 'B').setExpanded(true);
    select(m, 'B1', 'B2');
    group(m, 'B').setExpanded(false);
    const at = group(m, 'B').rowIndex;
    expect(m.api.getFocusedCell()).toMatchObject({ rowIndex: at, colId: 'v' });
    expect(m.api.getCellRanges()).toEqual([{ startRowIndex: at, endRowIndex: at, colIds: ['v'] }]);
  });

  it('shrinks a split range to the focused cell, and clears one without it', () => {
    const m = mount({ rowData: flat(8) });
    select(m, 'r1', 'r2');
    m.api.addCellRange({ startRowIndex: 5, endRowIndex: 6, colIds: ['id'] });
    m.api.addCellRange({ startRowIndex: 0, endRowIndex: 0, colIds: ['id'] });
    m.api.applyTransaction({ add: [{ id: 'x', v: 0 }], addIndex: 2 });
    m.api.applyTransaction({ remove: [{ id: 'r6', v: 6 }] });
    expect(rangeRows(m)).toEqual([['r1'], ['r0']]);
    expect(focusRow(m)).toBe('r1');
  });

  it('keeps the direction of a range, so that Shift+Arrow goes on from the same end', () => {
    const m = mount({ rowData: flat(8) });
    select(m, 'r5', 'r3');
    m.api.applyTransaction({ add: [{ id: 'x', v: 0 }], addIndex: 0 });
    expect(m.api.getCellRanges()[0]).toMatchObject({ startRowIndex: 6, endRowIndex: 4 });
    m.key(m.ctx.rootEl, 'ArrowUp', { shiftKey: true });
    expect(rangeRows(m)).toEqual([['r2', 'r3', 'r4', 'r5']]);
  });

  it('follows a sort, and drops a range whose rows were reordered', () => {
    const m = mount({ rowData: flat(6) });
    select(m, 'r1', 'r2');
    m.api.applyColumnState({ state: [{ colId: 'v', sort: 'desc' }] });
    expect(focusRow(m)).toBe('r1');
    expect(rangeRows(m)).toEqual([['r1']]);
  });

  it('stays at its position without a range when the row is gone', () => {
    const m = mount({ rowData: flat(6) });
    select(m, 'r2');
    m.api.applyTransaction({ remove: [{ id: 'r2', v: 2 }] });
    expect(m.api.getFocusedCell()).toMatchObject({ rowIndex: 2, colId: 'v' });
    expect(m.api.getCellRanges()).toEqual([]);
    // From here on it follows the row it is on now.
    m.api.applyTransaction({ add: [{ id: 'x', v: 0 }], addIndex: 0 });
    expect(focusRow(m)).toBe('r3');
  });

  it('counts from the page', () => {
    const m = mount({ rowData: flat(20), pagination: true, paginationPageSize: 5 });
    m.api.paginationGoToPage(1);
    select(m, 'r6');
    m.api.applyTransaction({ add: [{ id: 'x', v: 0 }], addIndex: 0 });
    expect(focusRow(m)).toBe('r6');
    expect(rangeRows(m)).toEqual([['r6']]);
    m.api.paginationGoToPage(2);
    expect(m.api.getCellRanges()).toEqual([]);
  });

  it('does nothing for an update that moves no row', () => {
    const m = mount({ rowData: flat(6) });
    select(m, 'r1', 'r3');
    const heard = vi.fn();
    m.api.addEventListener('cellFocused', heard);
    m.api.addEventListener('cellSelectionChanged', heard);
    m.api.applyTransaction({ update: [{ id: 'r2', v: 50 }] });
    m.api.applyTransaction({ add: [{ id: 'x', v: 0 }] });
    expect(heard).not.toHaveBeenCalled();
  });

  it('takes effect on a live grid', () => {
    const m = mount({ rowData: flat(6), cellSelectionFollowsRows: false });
    select(m, 'r1', 'r2');
    m.api.updateGridOptions({ cellSelectionFollowsRows: true });
    m.api.applyTransaction({ add: [{ id: 'x', v: 0 }], addIndex: 0 });
    expect(rangeRows(m)).toEqual([['r1', 'r2']]);
    m.api.updateGridOptions({ cellSelectionFollowsRows: false });
    m.api.applyTransaction({ add: [{ id: 'y', v: 0 }], addIndex: 0 });
    expect(rangeRows(m)).toEqual([['r0', 'r1']]);
  });

  it('keeps the browser focus on the cell, and leaves it alone elsewhere', async () => {
    const m = mount(groupOptions);
    group(m, 'B').setExpanded(true);
    m.paint();
    select(m, 'B1');
    m.paint();
    await m.frame();
    expect(document.activeElement).toBe(m.cell(indexOf(m, 'B1'), 'v'));
    group(m, 'B').setExpanded(false);
    m.paint();
    await m.frame();
    expect(document.activeElement).toBe(m.cell(group(m, 'B').rowIndex!, 'v'));
    const input = document.body.appendChild(document.createElement('input'));
    input.focus();
    group(m, 'A').setExpanded(true);
    m.paint();
    await m.frame();
    expect(document.activeElement).toBe(input);
    input.remove();
  });

  it('moves the source of a fill in progress, and stops the fill if its rows were split', () => {
    const m = mount({ rowData: flat(8), cellSelection: { handle: 'fill' } });
    select(m, 'r2', 'r3');
    const range = m.ctx.range as unknown as { _fillSource: { minRow: number; maxRow: number } | null };
    m.ctx.range!.onFillHandleMouseDown(new MouseEvent('mousedown'));
    m.api.applyTransaction({ add: [{ id: 'x', v: 0 }], addIndex: 0 });
    expect(range._fillSource).toMatchObject({ minRow: 3, maxRow: 4 });
    m.api.applyTransaction({ add: [{ id: 'y', v: 0 }], addIndex: 4 });
    expect(range._fillSource).toBeNull();
  });
});

describe('cellSelectionFollowsRows with a server', () => {
  /** Answers wait until `flush()`, so a test sees the rows while they load. */
  function server(m0: Partial<GridOptions<Row>> = {}) {
    let pending: (() => void)[] = [];
    const state = { order: ['A', 'B', 'C'] };
    const m = mount({
      rowModelType: 'serverSide',
      columnDefs: [{ field: 'g', rowGroup: true }, { field: 'id' }, { field: 'v' }],
      serverSideDatasource: {
        getRows(p: ServerSideRowsParams<Row>) {
          const rows = p.groupKeys.length
            ? [0, 1, 2].map((i) => ({ id: `${p.groupKeys[0]}${i}`, g: String(p.groupKeys[0]), v: i }))
            : state.order.map((g) => ({ id: g, g, v: 0 }));
          pending.push(() => p.success({ rowData: rows, rowCount: rows.length }));
        },
      },
      ...m0,
    });
    const flush = (): void => {
      while (pending.length) {
        const now = pending;
        pending = [];
        for (const f of now) f();
      }
      m.paint();
    };
    flush();
    return { m, flush, state };
  }
  const at = (m: M, id: string): number => {
    for (let i = 0; i < m.api.getDisplayedRowCount(); i++) if (m.api.getDisplayedRowAtIndex(i)?.id === id) return i;
    return -1;
  };
  const pick = (m: M, from: string, to: string): void => {
    m.api.setFocusedCell(at(m, from), 'v');
    m.api.clearCellSelection();
    m.api.addCellRange({ startRowIndex: at(m, from), endRowIndex: at(m, to), colIds: ['v'] });
  };

  it('follows while a group above opens, before and after its rows load', () => {
    const { m, flush } = server();
    m.api.getRowNode('B')!.setExpanded(true);
    flush();
    pick(m, 'B0', 'B2');
    m.api.getRowNode('A')!.setExpanded(true);
    expect(focusRow(m)).toBe('B0');
    expect(rangeRows(m)).toEqual([['B0', 'B1', 'B2']]);
    flush();
    expect(at(m, 'B0')).toBe(5);
    expect(focusRow(m)).toBe('B0');
    expect(rangeRows(m)).toEqual([['B0', 'B1', 'B2']]);
    m.api.getRowNode('A')!.setExpanded(false);
    expect(focusRow(m)).toBe('B0');
    m.api.getRowNode('B')!.setExpanded(false);
    expect(focusRow(m)).toBe('B');
    expect(rangeRows(m)).toEqual([['B']]);
  });

  it('finds the focused row again after a sort loads everything anew', () => {
    const { m, flush, state } = server();
    m.api.getRowNode('B')!.setExpanded(true);
    flush();
    pick(m, 'B1', 'B2');
    state.order = ['C', 'B', 'A'];
    m.api.applyColumnState({ state: [{ colId: 'v', sort: 'desc' }] });
    flush();
    expect(focusRow(m)).toBe('B1');
    // Other rows were in its place while B's rows loaded, and Delete must not reach those.
    expect(m.api.getCellRanges()).toEqual([]);
  });

  it('keeps a range while its rows load again in the same place', () => {
    const { m, flush } = server();
    pick(m, 'B', 'C');
    m.api.applyColumnState({ state: [{ colId: 'v', sort: 'desc' }] });
    expect(m.api.getCellRanges()).toHaveLength(1);
    flush();
    expect(rangeRows(m)).toEqual([['B', 'C']]);
    expect(focusRow(m)).toBe('B');
  });

  it('lets go of rows that other rows replaced', () => {
    const { m, flush, state } = server();
    pick(m, 'B', 'C');
    state.order = ['X', 'Y', 'Z'];
    m.api.applyColumnState({ state: [{ colId: 'v', sort: 'desc' }] });
    flush();
    expect(m.api.getFocusedCell()!.rowIndex).toBe(1);
    expect(m.api.getCellRanges()).toEqual([]);
  });

  it('infinite: keeps a range whose block was unloaded by scrolling', () => {
    const pending: GetRowsParams<Row>[] = [];
    const m = mount({
      rowModelType: 'infinite',
      cacheBlockSize: 20,
      maxBlocksInCache: 2,
      datasource: { getRows: (p) => void pending.push(p) },
    });
    const flush = (): void => {
      for (const p of pending.splice(0)) {
        const rowData = Array.from({ length: p.endRow - p.startRow }, (_, i) => ({ id: `r${p.startRow + i}`, v: 0 }));
        p.success({ rowData, lastRow: 200 });
      }
    };
    m.ctx.rowModel.getRow(43);
    flush();
    pick(m, 'r43', 'r45');
    for (const i of [85, 125, 165]) {
      m.ctx.rowModel.getRow(i);
      flush();
    }
    expect(m.ctx.rowModel.peekRow!(43)).toBeUndefined();
    expect(m.api.getCellRanges()).toEqual([{ startRowIndex: 43, endRowIndex: 45, colIds: ['v'] }]);
    expect(m.api.getFocusedCell()!.rowIndex).toBe(43);
  });
});
