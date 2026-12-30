import { describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { ColDef } from '../types/colDef.js';

interface Row { id: string; region: string; amount: number }

const rowData: Row[] = Array.from({ length: 40 }, (_, i) => ({
  id: `r${i}`,
  region: i % 2 ? 'North' : 'South',
  amount: i,
}));
const columnDefs: ColDef<Row>[] = [
  { field: 'id' },
  { field: 'region' },
  { field: 'amount', filter: 'number', aggFunc: 'sum' },
];
const over = (filter: number) => ({
  amount: { filterType: 'number' as const, conditions: [{ type: 'greaterThan' as const, filter }] },
});

function mount() {
  const m = mountGrid<Row>({ getRowId: (p) => p.data.id, rowData, columnDefs });
  const updated = vi.fn();
  m.api.addEventListener('modelUpdated', updated);
  return { ...m, updated };
}

describe('changes made together refresh the rows once', () => {
  it('a saved state comes back in one refresh, and its events see the final rows', () => {
    const saved = mount();
    saved.api.applyColumnState({
      state: [{ colId: 'region', rowGroup: true }, { colId: 'amount', sort: 'desc' }],
    });
    saved.api.setFilterModel(over(9));
    saved.api.getDisplayedRowAtIndex(1)!.setExpanded(true);
    saved.api.setGridOption('quickFilterText', '3');
    const state = saved.api.getState();
    const shown = (api: typeof saved.api): string[] =>
      Array.from({ length: api.getDisplayedRowCount() }, (_, i) => {
        const n = api.getDisplayedRowAtIndex(i)!;
        return `${n.key ?? n.data!.id} ${JSON.stringify(n.aggData ?? null)}`;
      });
    expect(shown(saved.api).length).toBeGreaterThan(3);

    const m = mount();
    const seen: number[] = [];
    m.api.addEventListener('sortChanged', () => seen.push(m.api.getDisplayedRowCount()));
    m.api.addEventListener('filterChanged', () => seen.push(m.api.getDisplayedRowCount()));
    m.api.applyState(state);
    expect(m.updated).toHaveBeenCalledTimes(1);
    expect(shown(m.api)).toEqual(shown(saved.api));
    const total = m.api.getDisplayedRowCount();
    expect(seen).toEqual([total, total]);
  });

  it('options changed in one call refresh once, and rowDataUpdated sees the new rows', () => {
    const m = mount();
    const seen: number[] = [];
    m.api.addEventListener('rowDataUpdated', () => seen.push(m.api.getDisplayedRowCount()));
    m.api.updateGridOptions({
      // A new column: existing ones keep their grouping when definitions change.
      columnDefs: [{ field: 'id' }, { field: 'region' }, { colId: 'by', field: 'region', rowGroup: true }],
      rowData: rowData.slice(0, 9),
      quickFilterText: 'North',
      groupDefaultExpanded: -1,
    });
    expect(m.updated).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([5]); // one group and its four rows
  });
});

describe('a row is read once', () => {
  it('for each sorted column, whatever the number of comparisons', () => {
    const m = mount();
    const read = vi.fn((p: { data?: Row }) => (p.data!.amount * 7) % 40);
    m.api.setGridOption('columnDefs', [{ field: 'id' }, { colId: 'x', valueGetter: read }]);
    read.mockClear();
    m.api.applyColumnState({ state: [{ colId: 'x', sort: 'asc' }] });
    expect(read).toHaveBeenCalledTimes(rowData.length);
  });

  it('for each total, whatever the number of group levels', () => {
    const m = mount();
    const read = vi.fn((p: { data?: Row }) => p.data!.amount);
    const defs: ColDef<Row>[] = [
      { field: 'region', rowGroup: true },
      { field: 'id', rowGroup: true },
      { colId: 'x', valueGetter: read, aggFunc: 'sum' },
    ];
    m.api.setGridOption('columnDefs', defs);
    read.mockClear();
    m.ctx.rowModel.refreshModel!('aggregate');
    expect(read).toHaveBeenCalledTimes(rowData.length);
  });

  it('and an app function that reorders its values does not disturb the group above', () => {
    const m = mount();
    const seen: string[] = [];
    m.api.updateGridOptions({
      rowData: rowData.slice(0, 4),
      columnDefs: [
        { colId: 'by', field: 'region', rowGroup: true },
        {
          colId: 'total',
          field: 'amount',
          aggFunc: ({ values }) => {
            seen.push(values.join());
            return values.reverse()[0];
          },
        },
      ],
    });
    expect(seen).toEqual(['0,2', '1,3', '0,2,1,3']);
  });
});
