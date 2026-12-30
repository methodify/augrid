import { describe, expect, it } from 'vitest';
import { mountGrid } from './test/mountGrid.js';

interface Row { g: string; p: string; v: number }
const rowData: Row[] = [
  { g: 'a', p: 'x', v: 1 },
  { g: 'a', p: 'y', v: 2 },
  { g: 'b', p: 'x', v: 4 },
];

describe('options changed on a live grid', () => {
  it('row classes: change with the option, and an equal object changes nothing', () => {
    const { api, host, paint, ctx, grid } = mountGrid<Row>({ columnDefs: [{ field: 'v' }], rowData });
    const has = (c: string) => !!host.querySelector(`.au-body .au-row.${c}`);
    const rule = () => true;
    api.updateGridOptions({ rowClass: 'one', rowClassRules: { two: rule } });
    paint();
    expect(has('one') && has('two')).toBe(true);
    const seen: string[] = [];
    const before = ctx.options.onChanged!;
    ctx.options.onChanged = (keys) => {
      seen.push(...keys);
      before(keys);
    };
    api.updateGridOptions({ rowClassRules: { two: rule } });
    expect(seen).toEqual([]);
    api.updateGridOptions({ rowClassRules: undefined, getRowClass: () => 'three' });
    paint();
    expect(has('two')).toBe(false);
    expect(has('three')).toBe(true);
    grid.destroy();
  });

  it('suppressAggFuncInHeader renames plain and pivot value headers', () => {
    const { api, host, paint, grid } = mountGrid<Row>({
      columnDefs: [{ field: 'g', rowGroup: true }, { field: 'p', pivot: true }, { field: 'v', aggFunc: 'sum' }, { colId: 'w', field: 'v', aggFunc: 'max' }],
      rowData,
      pivotMode: true,
    });
    const headers = () => host.querySelector('.au-header')!.textContent!;
    expect(headers()).toContain('sum(');
    api.updateGridOptions({ suppressAggFuncInHeader: true });
    paint();
    expect(headers()).not.toContain('sum(');
    grid.destroy();
  });

  it('aggFuncs recompute the totals', () => {
    const { api, paint, text, grid } = mountGrid<Row>({
      columnDefs: [{ field: 'g', rowGroup: true }, { field: 'v', aggFunc: 'mine' }],
      rowData,
      aggFuncs: { mine: () => 10 },
    });
    expect(text(0, 'v')).toBe('10');
    api.updateGridOptions({ aggFuncs: { mine: () => 20 } });
    paint();
    expect(text(0, 'v')).toBe('20');
    grid.destroy();
  });

  it('masterDetail closes the panels when it goes off', () => {
    const { api, ctx, host, paint, grid } = mountGrid<Row>({ columnDefs: [{ field: 'v' }], rowData, masterDetail: true, detailCellRenderer: () => 'detail' });
    api.setRowNodeExpanded(ctx.rowModel.getRow(0)!, true);
    paint();
    expect(host.querySelector('.au-detail-row')).not.toBeNull();
    api.updateGridOptions({ masterDetail: false });
    paint();
    expect(host.querySelector('.au-detail-row')).toBeNull();
    expect(ctx.rowModel.getRowCount()).toBe(3);
    grid.destroy();
  });

  it('quickFilterMatchesFormatted filters again', () => {
    const { api, ctx, grid } = mountGrid<Row>({
      columnDefs: [{ field: 'v', valueFormatter: (p) => `#${p.value}` }],
      rowData,
      quickFilterText: '#1',
    });
    expect(ctx.rowModel.getRowCount()).toBe(1);
    api.updateGridOptions({ quickFilterMatchesFormatted: false });
    expect(ctx.rowModel.getRowCount()).toBe(0);
    grid.destroy();
  });
});

describe('pivot result columns', () => {
  const setup = () =>
    mountGrid<Row>({
      columnDefs: [
        { field: 'g', rowGroup: true },
        { field: 'p', pivot: true },
        { field: 'v', aggFunc: 'sum', cellClass: 'money', maxWidth: 300, headerTooltip: 'tip', tooltipField: 'g', filter: 'number', editable: true },
      ],
      rowData,
      pivotMode: true,
    });
  const results = (m: ReturnType<typeof setup>) => m.ctx.columnModel.getDisplayedColumns().filter((c) => c.secondary);

  it('take over the value column, without what needs a row of data', () => {
    const m = setup();
    const def = results(m)[0].getColDef();
    expect(def).toMatchObject({ cellClass: 'money', maxWidth: 300, headerTooltip: 'tip' });
    for (const k of ['field', 'tooltipField', 'filter', 'aggFunc']) expect(def).not.toHaveProperty(k);
    expect(m.host.querySelector('.au-body .au-cell.money')).not.toBeNull();
    m.grid.destroy();
  });

  it('stay pinned when the columns are rebuilt, and are released by a reset', () => {
    const m = setup();
    const id = results(m)[0].colId;
    m.api.setColumnsPinned([id], 'left');
    expect(m.ctx.columnModel.getColumn(id)!.pinned).toBe('left');
    m.api.applyTransaction({ add: [{ g: 'a', p: 'z', v: 9 }] });
    expect(results(m)).toHaveLength(3);
    expect(m.ctx.columnModel.getColumn(id)!.pinned).toBe('left');
    m.api.resetColumnState();
    expect(m.ctx.columnModel.getColumn(id)!.pinned ?? null).toBeNull();
    m.grid.destroy();
  });
});
