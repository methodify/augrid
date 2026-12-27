import { describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { GridEventName } from '../types/events.js';

interface Row {
  id: string;
  g: string;
  v: number;
}
const rowData: Row[] = [
  { id: 'a', g: 'X', v: 1 },
  { id: 'b', g: 'X', v: 2 },
  { id: 'c', g: 'Y', v: 4 },
];
const getRowId = (p: { data: Row }) => p.data.id;
const order = (m: ReturnType<typeof mountGrid<Row>>) => m.api.getDisplayedColumns().map((c) => c.getColId());

describe('column widths', () => {
  it('flex and sizeColumnsToFit fill the viewport beside pinned columns', () => {
    // The viewport width is that of the center region, so pinned columns don't reduce it.
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'id', pinned: 'left', width: 200 }, { field: 'g', flex: 1 }, { field: 'v', flex: 1 }],
      rowData,
    });
    expect([m.api.getColumn('g')!.getActualWidth(), m.api.getColumn('v')!.getActualWidth()]).toEqual([400, 400]);
    m.api.applyColumnState({ defaultState: { flex: null, width: 100 } });
    m.api.sizeColumnsToFit();
    const total = m.api.getDisplayedColumns().reduce((s, c) => s + c.getActualWidth(), 0);
    expect(total).toBe(900); // the 100px pinned region and 800px beside it
    m.grid.destroy();
  });

  it('api.setColumnWidths() reports the api as its source', () => {
    const onColumnResized = vi.fn();
    const m = mountGrid<Row>({ columnDefs: [{ field: 'g' }], rowData, onColumnResized });
    m.api.setColumnWidths([{ colId: 'g', width: 321 }]);
    expect(onColumnResized.mock.calls[0]![0]).toMatchObject({ source: 'api', finished: true });
    m.grid.destroy();
  });
});

describe('column types', () => {
  it('are inferred for columns defined after rowData, with getRowId', () => {
    const m = mountGrid<Row>({ rowData, getRowId });
    m.api.setGridOption('columnDefs', [{ field: 'v' }]);
    m.paint();
    expect(m.cell(0, 'v').className).toContain('au-cell-number');
    m.grid.destroy();
  });
});

describe('applyColumnState', () => {
  const TYPED: GridEventName[] = [
    'columnMoved', 'columnVisible', 'columnPinned', 'columnResized',
    'columnRowGroupChanged', 'columnPivotChanged', 'columnValueChanged', 'sortChanged',
  ];

  it('dispatches one typed event per kind of change', () => {
    const m = mountGrid<Row>({ columnDefs: [{ field: 'id' }, { field: 'g' }, { field: 'v' }], rowData, getRowId });
    const seen: string[] = [];
    m.ctx.events.addGlobalListener((type) => {
      if (TYPED.includes(type as GridEventName) || type === ('columnStateChanged' as string)) seen.push(type);
    });
    m.api.applyColumnState({ state: [{ colId: 'id', hide: true }, { colId: 'g', hide: true, pinned: 'left' }, { colId: 'v', sort: 'desc' }] });
    expect(seen).toEqual(['columnVisible', 'columnPinned', 'sortChanged']);
    expect(m.api.getDisplayedRowAtIndex(0)!.id).toBe('c');
    seen.length = 0;
    m.api.applyColumnState({ state: m.api.getColumnState(), applyOrder: true });
    expect(seen).toEqual([]);
    m.grid.destroy();
  });

  it('defaultState applies to the columns that state does not list', () => {
    const m = mountGrid<Row>({ columnDefs: [{ field: 'id', sort: 'asc' }, { field: 'g' }, { field: 'v' }], rowData });
    m.api.applyColumnState({ state: [{ colId: 'v', sort: 'desc' }, { colId: 'g', pinned: 'left' }], defaultState: { sort: null, width: 150 } });
    const state = new Map(m.api.getColumnState().map((s) => [s.colId, s]));
    expect(m.api.getSortModel()).toEqual([{ colId: 'v', sort: 'desc' }]);
    expect([...state.values()].map((s) => s.width)).toEqual([150, 150, 150]);
    m.grid.destroy();
  });

  it('getState() then applyState() keeps a function aggFunc', () => {
    const range = (p: { values: unknown[] }) => Math.max(...(p.values as number[])) - Math.min(...(p.values as number[]));
    const m = mountGrid<Row>({ columnDefs: [{ field: 'g', rowGroup: true }, { field: 'v', aggFunc: range }], rowData, getRowId });
    const state = JSON.parse(JSON.stringify(m.api.getState()));
    expect(state.columns[1]).not.toHaveProperty('aggFunc');
    m.api.applyState(state);
    m.paint();
    expect(m.text(0, 'v')).toBe('1');
    m.api.applyColumnState({ state: [{ colId: 'v', aggFunc: null }] });
    m.paint();
    expect(m.text(0, 'v')).toBe('');
    m.grid.destroy();
  });

  it('resetColumnState() restores everything the definitions say', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'id', width: 111 }, { field: 'g', pinned: 'left' }, { field: 'v', sort: 'asc' }],
      rowData,
    });
    const before = m.api.getColumnState();
    m.api.applyColumnState({
      state: [{ colId: 'v', sort: null, width: 300 }, { colId: 'g', pinned: null, rowGroup: true }, { colId: 'id', hide: true, width: 50 }],
      applyOrder: true,
    });
    m.api.resetColumnState();
    expect(m.api.getColumnState()).toEqual(before);
    m.grid.destroy();
  });
});

describe('initialState', () => {
  it('applies everything getState() returns, also when the rows arrive later', () => {
    const base = {
      columnDefs: [{ field: 'id' as const }, { field: 'g' as const, rowGroup: true }, { field: 'v' as const, aggFunc: 'sum' }],
      getRowId,
      pagination: true,
      paginationPageSize: 2,
    };
    const a = mountGrid<Row>({ ...base, rowData });
    a.api.getDisplayedRowAtIndex(0)!.setExpanded(true);
    a.api.paginationGoToPage(1);
    const state = a.api.getState();
    expect(state.expandedGroups!.length).toBe(1);
    a.grid.destroy();

    const b = mountGrid<Row>({ ...base, groupDefaultExpanded: -1, initialState: state });
    // Not lost if saved again before there are rows.
    expect(b.api.getState()).toMatchObject({ expandedGroups: state.expandedGroups, pagination: { page: 1 } });
    b.api.setGridOption('rowData', rowData);
    expect(b.api.getState()).toEqual(state);
    b.grid.destroy();

    const c = mountGrid<Row>({ ...base, rowData, initialState: { ...state, quickFilter: 'y', pivotMode: true } });
    expect(c.api.getGridOption('quickFilterText')).toBe('y');
    expect(c.api.getGridOption('pivotMode')).toBe(true);
    c.grid.destroy();
  });
});

describe('autoGroupColumnDef', () => {
  it('can change at runtime', () => {
    const m = mountGrid<Row>({ columnDefs: [{ field: 'g', rowGroup: true }, { field: 'v' }], rowData });
    const id = m.api.getDisplayedColumns()[0]!.getColId();
    m.api.setGridOption('autoGroupColumnDef', { headerName: 'Changed', width: 333 });
    m.paint();
    expect(m.header(id).textContent).toContain('Changed');
    expect(m.header(id).style.width).toBe('333px');
    m.grid.destroy();
  });
});

describe('lockPosition', () => {
  it("'left' and 'right' stay at their edge, and locked columns don't start a drag", () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'g' }, { field: 'v', lockPosition: 'right' }, { field: 'id', lockPosition: 'left' }],
      rowData,
    });
    expect(order(m)).toEqual(['id', 'g', 'v']);
    m.api.moveColumns(['g'], 2);
    expect(order(m)).toEqual(['id', 'g', 'v']);
    m.header('id').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 10, clientY: 5 }));
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 300, clientY: 5 }));
    expect(document.querySelector('.au-drag-ghost')).toBeNull();
    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 300, clientY: 5 }));
    m.grid.destroy();
  });
});

describe('column menu', () => {
  it('offers the columns panel only when the side bar has one', () => {
    const items = (sideBar?: boolean) => {
      const m = mountGrid<Row>({ columnDefs: [{ field: 'g' }], rowData, sideBar });
      const btn = m.header('g').querySelector<HTMLElement>('[data-au-col-menu]')!;
      m.click(btn);
      const found = [...m.host.querySelectorAll('.au-menu-item')].some((i) => i.textContent!.includes('Choose columns'));
      m.grid.destroy();
      return found;
    };
    expect([items(true), items()]).toEqual([true, false]);
  });
});
