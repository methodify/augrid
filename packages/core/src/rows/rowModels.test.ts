import { describe, expect, it, vi } from 'vitest';
import type { GridState } from '../types/base.js';
import { mountGrid } from '../test/mountGrid.js';
import type { Datasource, GetRowsParams } from '../types/gridOptions.js';
import type { ServerSideDatasource, ServerSideRowsParams } from '../types/serverSide.js';

interface Row {
  id: string;
  g: string;
  v: number;
  path?: string[];
}
const make = (n: number, from = 0): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: `r${from + i}`, g: (from + i) % 2 ? 'B' : 'A', v: from + i }));
const getRowId = (p: { data: Row }) => p.data.id;
const ids = (m: ReturnType<typeof mountGrid<Row>>) => {
  const out: string[] = [];
  for (let i = 0; i < m.api.getDisplayedRowCount(); i++) out.push(m.api.getDisplayedRowAtIndex(i)!.id);
  return out;
};

describe('client-side model', () => {
  it('expanding a group updates the page count, and find follows its match', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'g', rowGroup: true, hide: true }, { field: 'id' }],
      rowData: make(8),
      getRowId,
      pagination: true,
      paginationPageSize: 5,
    });
    expect(m.api.paginationGetTotalPages()).toBe(1);
    m.api.getDisplayedRowAtIndex(1)!.setExpanded(true); // group B
    expect(m.api.paginationGetTotalPages()).toBe(2);
    m.api.setFindText('r1');
    m.api.findNext();
    m.paint();
    expect(m.cell(2, 'id').className).toContain('au-find-active');
    m.api.getDisplayedRowAtIndex(0)!.setExpanded(true); // group A: r1 moves to the next page
    expect(m.api.getFindState().totalMatches).toBe(0);
    m.api.getDisplayedRowAtIndex(0)!.setExpanded(false);
    m.paint();
    expect(m.host.querySelectorAll('.au-find-match').length).toBe(1);
    expect(m.cell(2, 'id').className).toContain('au-find-match');
    m.grid.destroy();
  });

  it('find keeps the active match when rows move, and searches again after a page change', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'id' }, { field: 'g', rowGroup: true, hide: true }],
      rowData: make(6),
      getRowId,
      groupDefaultExpanded: -1,
    });
    m.api.setFindText('r');
    for (let i = 0; i < 4; i++) m.api.findNext(); // r0 r2 r4 r1
    m.api.getDisplayedRowAtIndex(0)!.setExpanded(false);
    expect(m.api.getFindState()).toMatchObject({ totalMatches: 3, activeIndex: 0 }); // still r1
    m.api.setGridOption('pagination', true);
    m.api.paginationSetPageSize(2);
    m.api.paginationGoToPage(1);
    expect(m.api.getFindState().totalMatches).toBe(2);
    // Collapsing leaves one page: the grid moves to it and find follows.
    m.api.collapseAll();
    expect(m.api.getFindState().totalMatches).toBe(0);
    m.grid.destroy();
  });

  it('managed row drag drops where the row was let go, on a later page and with a filter', () => {
    const m = mountGrid<Row>({ columnDefs: [{ field: 'id' }, { field: 'v', filter: 'number' }], rowData: make(8), getRowId, pagination: true, paginationPageSize: 2 });
    // rows with v > 1: r2..r7; page 1: r4 r5
    m.api.setFilterModel({ v: { filterType: 'number', conditions: [{ type: 'greaterThan', filter: 1 }] } });
    m.api.paginationGoToPage(1);
    expect(ids(m)).toEqual(['r4', 'r5']);
    const model = m.ctx.rowModel as unknown as { moveRowToIndex(node: unknown, slot: number): void };
    model.moveRowToIndex(m.api.getRowNode('r5')!, 0);
    expect(ids(m)).toEqual(['r5', 'r4']);
    m.api.setFilterModel(null);
    m.api.paginationSetPageSize(100);
    expect(ids(m)).toEqual(['r0', 'r1', 'r2', 'r3', 'r5', 'r4', 'r6', 'r7']);
    m.grid.destroy();
  });

  it('adding a row whose id exists updates that row instead of duplicating it', () => {
    const m = mountGrid<Row>({ columnDefs: [{ field: 'v' }], rowData: make(3), getRowId });
    const node = m.api.getRowNode('r1')!;
    const res = m.api.applyTransaction({ add: [{ id: 'r1', g: 'Z', v: 50 }, { id: 'n', g: 'Z', v: 1 }, { id: 'n', g: 'Z', v: 2 }] })!;
    expect(ids(m)).toEqual(['r0', 'r1', 'r2', 'n']);
    expect(m.api.getRowNode('r1')).toBe(node);
    expect(node.data!.v).toBe(50);
    expect(m.api.getRowNode('n')!.data!.v).toBe(2);
    expect([res.add.map((n) => n.id), res.update.map((n) => n.id)]).toEqual([['n'], ['r1']]);
    m.grid.destroy();
  });

  it('exports displayed group rows in pivot mode, and leaf rows when only grouped', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'id', pivot: true }, { field: 'g', rowGroup: true }, { field: 'v', aggFunc: 'sum' }],
      rowData: make(4),
      getRowId,
    });
    expect(m.api.getDataAsCsv({ skipHeaders: true }).split('\n').length).toBe(4);
    m.api.setGridOption('pivotMode', true);
    expect(m.api.getDataAsCsv({ skipHeaders: true })).toBe('A,0,,2,\nB,,1,,3');
    const cells = m.api.getSheetDataForExcel({ skipHeaders: true }).sheet.rows.map((r) => r.map((c) => c.value));
    expect(cells).toEqual([['A', 0, null, 2, null], ['B', null, 1, null, 3]]);
    m.grid.destroy();
  });
});

describe('tree data with data on the parents', () => {
  const tree = (rowData: Row[]) =>
    mountGrid<Row>({
      columnDefs: [{ field: 'v', aggFunc: 'sum', editable: true }],
      rowData,
      getRowId,
      treeData: true,
      getDataPath: (d) => d.path!,
      groupDefaultExpanded: -1,
      grandTotalRow: 'bottom',
      undoRedoCellEditing: true,
    });
  const data = (): Row[] => [
    { id: 'a', g: '', v: 5, path: ['a'] },
    { id: 'b', g: '', v: 8, path: ['a', 'b'] },
    { id: 'c', g: '', v: 4, path: ['a', 'b', 'c'] },
  ];

  it('regrouping does not repeat the children', () => {
    const m = tree(data());
    const before = ids(m);
    expect(before.length).toBe(4);
    m.api.refreshClientSideRowModel('group');
    m.api.setGridOption('columnDefs', [{ field: 'v', aggFunc: 'sum' }]);
    expect(ids(m)).toEqual(before);
    // A parent that loses its children is a plain row again.
    m.api.applyTransaction({ remove: [{ id: 'c' } as Row] });
    m.paint();
    expect(m.api.getRowNode('b')!.group).toBe(false);
    expect(m.text(1, 'v')).toBe('8');
    m.grid.destroy();
  });

  it("a total is the row's own value plus its descendants', each once", () => {
    const m = tree(data());
    m.paint();
    const shown = () => {
      m.paint();
      return [0, 1, 2, 3].map((i) => m.text(i, 'v'));
    };
    expect(shown()).toEqual(['17', '12', '4', '17']);
    m.grid.destroy();
  });

  it('editing a parent edits its own value, and undo puts that back', async () => {
    const m = tree(data());
    m.api.startEditingCell({ rowIndex: 1, colId: 'v' });
    const input = m.cell(1, 'v').querySelector('input')!;
    expect(input.value).toBe('8');
    input.value = '9';
    m.key(input, 'Enter');
    m.paint();
    expect(m.text(0, 'v')).toBe('18');
    await Promise.resolve();
    m.api.undoCellEditing();
    expect(m.api.getRowNode('b')!.data!.v).toBe(8);
    m.grid.destroy();
  });

  it('managed row drag is off: the order comes from the paths', () => {
    const m = tree(data());
    m.api.setGridOption('rowDragManaged', true);
    expect((m.ctx.rowDragService as unknown as { canManageReorder(): boolean }).canManageReorder()).toBe(false);
    m.grid.destroy();
  });
});

describe('infinite model', () => {
  const setup = (total: number | null, extra: object = {}) => {
    const requests: GetRowsParams<Row>[] = [];
    const datasource: Datasource<Row> = {
      getRows: (p) => {
        requests.push(p);
        if (total !== null) p.success({ rowData: make(Math.max(0, Math.min(total, p.endRow) - p.startRow), p.startRow), ...(total > 40 && { lastRow: total }) });
      },
      destroy: vi.fn(),
    };
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'id' }, { field: 'v' }],
      rowModelType: 'infinite',
      datasource,
      cacheBlockSize: 20,
      getRowId,
      ...extra,
    });
    return { ...m, requests, datasource };
  };

  it('a short block without lastRow is the end', () => {
    const m = setup(7);
    expect(m.api.getDisplayedRowCount()).toBe(7);
    m.grid.destroy();
  });

  it('an inferred end follows later answers', () => {
    const m = setup(null);
    m.requests[0]!.success({ rowData: make(5) });
    expect(m.api.getDisplayedRowCount()).toBe(5);
    m.api.refreshInfiniteCache();
    m.requests[1]!.success({ rowData: make(9) });
    expect(m.api.getDisplayedRowCount()).toBe(9);
    m.api.refreshInfiniteCache();
    m.requests[2]!.success({ rowData: make(20) });
    expect(m.api.getDisplayedRowCount()).toBe(40);
    m.grid.destroy();
  });

  it('find and exports use the loaded rows and request nothing', () => {
    const m = setup(100000);
    m.paint();
    const before = m.requests.length;
    m.api.setFindText('r1');
    m.api.findNext();
    expect(m.api.getFindState().totalMatches).toBeGreaterThan(1);
    const csv = m.api.getDataAsCsv({ skipHeaders: true }).split('\n');
    expect(csv.length).toBe(before * 20);
    expect(csv[1]).toBe('r1,1');
    expect(m.api.getSheetDataForExcel({ skipHeaders: true }).sheet.rows.length).toBe(before * 20);
    expect(m.requests.length).toBe(before);
    m.grid.destroy();
  });

  it('refreshInfiniteCache() retries failed blocks, a failed refresh keeps rows, and the last request wins', () => {
    const m = setup(null);
    m.requests[0]!.fail();
    m.api.refreshInfiniteCache();
    expect(m.requests.length).toBe(2);
    m.requests[1]!.success({ rowData: make(20) });
    m.api.refreshInfiniteCache();
    m.requests[2]!.fail();
    m.paint();
    expect(m.text(0, 'id')).toBe('r0');
    const n = m.requests.length;
    m.api.refreshInfiniteCache({ fromRow: 0, toRow: 5 });
    m.api.refreshInfiniteCache({ fromRow: 0, toRow: 5 });
    m.requests[n + 1]!.success({ rowData: make(20, 500) });
    m.requests[n]!.success({ rowData: make(20, 900) });
    expect(m.api.getDisplayedRowAtIndex(0)!.id).toBe('r500');
    m.grid.destroy();
  });

  it('destroys the datasource when it is replaced and with the grid', () => {
    const m = setup(100);
    const next: Datasource<Row> = { getRows: vi.fn(), destroy: vi.fn() };
    m.api.setGridOption('datasource', next);
    expect(m.datasource.destroy).toHaveBeenCalledTimes(1);
    expect(next.getRows).toHaveBeenCalled();
    m.grid.destroy();
    expect(m.datasource.destroy).toHaveBeenCalledTimes(1);
    expect(next.destroy).toHaveBeenCalledTimes(1);
  });

  it('has no select-all box: it could only select part of the rows', () => {
    const m = setup(100, { rowSelection: { mode: 'multiRow' } });
    expect(m.host.querySelector('[data-au-header-checkbox]')).toBeNull();
    expect(m.cell(0, 'au-selection-col').querySelector('input')).not.toBeNull();
    m.grid.destroy();
  });
});

describe('server-side model', () => {
  const setup = (hold = false) => {
    const requests: ServerSideRowsParams<Row>[] = [];
    const serverSideDatasource: ServerSideDatasource<Row> = {
      getRows: (p) => {
        requests.push(p);
        if (p.groupKeys.length > 0 && hold) return;
        const n = p.groupKeys.length < p.rowGroupCols.length ? 2 : 3;
        p.success({ rowData: make(n), rowCount: n });
      },
      destroy: vi.fn(),
    };
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'g', rowGroup: true }, { field: 'id' }, { field: 'v', aggFunc: 'sum' }],
      rowModelType: 'serverSide',
      serverSideDatasource,
    });
    return { ...m, requests, serverSideDatasource };
  };

  it('a grouping change reloads the rows with the new columns', () => {
    const m = setup();
    m.ctx.columnModel.setRowGroupColumns(['id'], 'ui'); // what the menu and the columns panel do
    expect(m.requests.at(-1)!.rowGroupCols.map((c) => c.colId)).toEqual(['id']);
    const n = m.requests.length;
    m.api.setColumnsVisible(['v'], false);
    expect(m.requests.length).toBe(n);
    m.grid.destroy();
    expect(m.serverSideDatasource.destroy).toHaveBeenCalledTimes(1);
  });

  it('shows the child count of a group as soon as it is known; find requests nothing', () => {
    const m = setup(true);
    m.paint();
    m.api.getDisplayedRowAtIndex(0)!.setExpanded(true);
    m.paint(); // still loading
    m.requests.at(-1)!.success({ rowData: make(3) }); // a short block tells the count as well
    m.paint();
    expect(m.host.querySelector('.au-group-count')!.textContent).toBe('(3)');
    const n = m.requests.length;
    m.api.setFindText('r0');
    expect(m.requests.length).toBe(n);
    m.grid.destroy();
  });

  describe('expanded groups in the state', () => {
    const levels = ['a', 'b', 'c', 'd'];
    type Tree = Record<string, string | number>;
    /** Two groups on each of four levels, then two leaves. Answers wait for `answer()` unless `sync`. */
    const tree = (sync: boolean, initialState?: GridState) => {
      let waiting: ServerSideRowsParams<Tree>[] = [];
      const reply = (p: ServerSideRowsParams<Tree>): void => {
        const depth = p.groupKeys.length;
        const rowData = [1, 2].map((n) => ({
          ...Object.fromEntries(p.groupKeys.map((k, i) => [levels[i]!, k as string])),
          ...(depth < 4 ? { [levels[depth]!]: `${levels[depth]}${n}` } : { v: n }),
          id: [...p.groupKeys, n].join('/'),
        }));
        p.success({ rowData, rowCount: 2 });
      };
      const g = mountGrid<Tree>({
        columnDefs: [...levels.map((field) => ({ field, rowGroup: true })), { field: 'v' }],
        rowModelType: 'serverSide',
        getRowId: (p) => String(p.data.id),
        serverSideDatasource: { getRows: (p) => (sync ? reply(p) : void waiting.push(p)) },
        initialState,
      });
      return {
        ...g,
        /** Answer everything that waits, and say which parents it was for. */
        answer: () => {
          const now = waiting;
          waiting = [];
          now.forEach(reply);
          return now.map((p) => p.groupKeys.join('/'));
        },
        open: () => {
          const out: string[] = [];
          g.api.forEachNode((n) => n.expanded && out.push(n.id));
          return out.sort();
        },
        expand: (id: string) => g.api.getRowNode(id)!.setExpanded(true),
      };
    };
    const opened = () => {
      const g = tree(true);
      for (const id of ['1', 'a1/1', 'a1/b1/1', 'a1/b1/c1/1', '2', 'a2/2', 'a2/b2/2', 'a2/b2/c2/2']) g.expand(id);
      return g;
    };

    it('restores every level through initialState, a level per round trip', async () => {
      const g = opened();
      const state = JSON.parse(JSON.stringify(g.api.getState())) as GridState;
      const open = g.open();
      const count = g.api.getDisplayedRowCount();
      expect(open).toHaveLength(8);
      g.grid.destroy();

      const h = tree(false, state);
      expect(h.api.getState().expandedGroups).toEqual(state.expandedGroups); // still known while loading
      const trips: string[][] = [];
      for (let asked = h.answer(); asked.length > 0; asked = h.answer()) trips.push(asked);
      expect(trips).toEqual([[''], ['a1', 'a2'], ['a1/b1', 'a2/b2'], ['a1/b1/c1', 'a2/b2/c2'], ['a1/b1/c1/d1', 'a2/b2/c2/d2']]);
      expect(h.open()).toEqual(open);
      expect(h.api.getDisplayedRowCount()).toBe(count);
      h.grid.destroy();
      const s = tree(true, state); // a datasource that answers at once
      expect(s.open()).toEqual(open);
      s.grid.destroy();
    });

    it('applyState opens and closes loaded groups, and skips what is gone', () => {
      const g = opened();
      g.api.applyState({ expandedGroups: ['["a2"]', '["a2","gone"]', 'not a path'] });
      expect(g.open()).toEqual(['2']);
      expect(g.api.getDisplayedRowCount()).toBe(4);
      g.api.applyState({ expandedGroups: [] });
      expect(g.api.getDisplayedRowCount()).toBe(2);
      g.grid.destroy();
    });
  });
});
