import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';

interface Row { id: string; g?: string; v: number; path?: string[]; name?: string }
const getRowId = (p: { data: Row }) => p.data.id;

describe('an open detail row', () => {
  const mount = () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'id' }, { field: 'v', editable: true }],
      rowData: [{ id: 'a', v: 1 }, { id: 'b', v: 2 }, { id: 'c', v: 3 }],
      getRowId,
      masterDetail: true,
      detailCellRenderer: () => 'panel',
      cellSelection: true,
      rowSelection: 'multiRow',
    });
    m.api.getRowNode('a')!.setExpanded(true);
    m.paint();
    expect(m.api.getDisplayedRowAtIndex(1)!.detail).toBe(true);
    return m;
  };
  const values = (m: ReturnType<typeof mount>) => ['a', 'b', 'c'].map((id) => m.api.getRowNode(id)!.data!.v);

  it('has no cells that Delete, typing or Space could change', () => {
    const m = mount();
    m.api.setFocusedCell(1, 'v');
    m.key(m.host.querySelector('.au-root')!, 'Delete');
    m.key(m.host.querySelector('.au-root')!, '7');
    expect(m.api.getEditingCells()).toEqual([]);
    m.key(m.host.querySelector('.au-root')!, ' ');
    expect(values(m)).toEqual([1, 2, 3]);
    expect(m.api.getSelectedNodes()).toEqual([]);
    m.grid.destroy();
  });

  it('is passed over by copy, paste, fill and find', async () => {
    const m = mount();
    const range = m.ctx.range!;
    m.api.addCellRange({ startRowIndex: 0, endRowIndex: 3, colIds: ['v'] });
    let text = '';
    vi.stubGlobal('navigator', {
      clipboard: { writeText: async (t: string) => void (text = t), readText: async () => '10\n20\n30' },
    });
    m.ctx.clipboard.copy();
    await m.frame();
    expect(text.split('\n')).toEqual(['1', '2', '3']);

    m.api.clearCellSelection();
    m.api.setFocusedCell(0, 'v');
    await (m.ctx.clipboard as unknown as { pasteAsync(): Promise<void> }).pasteAsync();
    expect(values(m)).toEqual([10, 20, 30]);
    expect(m.api.getCellRanges()!.at(-1)).toMatchObject({ startRowIndex: 0, endRowIndex: 3 });

    m.api.getRowNode('b')!.setExpanded(true); // a, detail, b, detail, c
    m.api.getRowNode('c')!.setDataValue('v', 0);
    (range as unknown as { _executeFill(s: object, d: string, n: number): void })._executeFill(
      { minRow: 0, maxRow: 2, colIds: ['v'] }, 'down', 2,
    );
    expect(values(m)).toEqual([10, 20, 30]); // 10, 20 goes on with 30
    m.grid.destroy();
  });
  afterEach(() => vi.unstubAllGlobals());
});

describe('filters in tree data', () => {
  it("test a parent's own value, never its total", () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'v', aggFunc: 'sum', filter: 'number' }],
      rowData: [{ id: 'p', v: 1, path: ['p'] }, { id: 'c', v: 10, path: ['p', 'c'] }],
      getRowId, treeData: true, getDataPath: (d) => d.path!,
    });
    const count = () => m.api.getDisplayedRowCount();
    m.api.setFilterModel({ v: { filterType: 'number', conditions: [{ type: 'greaterThan', filter: 10.5 }] } });
    expect(count()).toBe(0);
    m.api.onFilterChanged();
    expect(count()).toBe(0);
    m.api.setFilterModel(null);
    m.api.setGridOption('quickFilterText', '11');
    expect(count()).toBe(0);
    m.grid.destroy();
  });
});

describe('group rows', () => {
  it('stay selected when their data updates', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'g', rowGroup: true, hide: true }, { field: 'v', aggFunc: 'sum' }],
      rowData: [{ id: 'a', g: 'A', v: 1 }, { id: 'b', g: 'B', v: 2 }],
      getRowId, rowSelection: { mode: 'multiRow', groupSelects: 'self' },
    });
    m.api.getDisplayedRowAtIndex(1)!.setSelected(true);
    m.api.applyTransaction({ update: [{ id: 'b', g: 'B', v: 5 }] });
    expect(m.api.getSelectedNodes().map((n) => n.key)).toEqual(['B']);
    expect(m.api.getSelectedNodes()[0]).toBe(m.api.getDisplayedRowAtIndex(1));
    m.api.applyTransaction({ remove: [{ id: 'b', v: 0 }] });
    expect(m.api.getSelectedNodes()).toEqual([]);
    m.grid.destroy();
  });

  it("the group column follows the first data column's value", () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'g', rowGroup: true, hide: true }, { field: 'name' }, { field: 'v' }],
      rowData: [{ id: 'a', g: 'A', v: 1, name: 'Ann' }],
      getRowId, groupDefaultExpanded: -1,
    });
    m.paint();
    const group = m.ctx.columnModel.getDisplayedColumns().find((c) => c.isAutoGroupCol)!.colId;
    const key = () => m.cell(1, group).querySelector('.au-group-key')!.textContent;
    expect(key()).toBe('Ann');
    m.api.moveColumns(['v'], 0);
    m.paint();
    expect(key()).toBe('1');
    m.grid.destroy();
  });
});
