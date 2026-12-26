import { describe, expect, it, vi } from 'vitest';
import { Grid } from './grid.js';
import type { GridOptions } from './types/gridOptions.js';

interface Row {
  id: number;
  g: string;
  m: string;
  v: number;
}
const rows: Row[] = [
  { id: 0, g: 'x', m: 'Aug', v: 1 },
  { id: 1, g: 'x', m: 'Sep', v: 5 },
  { id: 2, g: 'y', m: 'Aug', v: 3 },
];

function mount(options: GridOptions<Row>) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const grid = new Grid<Row>(host, { columnDefs: [{ field: 'g' }, { field: 'v' }], ...options });
  const { renderer } = grid.getContext();
  renderer.setViewportSizeForTesting(800, 300);
  renderer.renderNow();
  const px = (sel: string) => (host.querySelector(sel) as HTMLElement).style.height;
  return { grid, host, renderer, row: () => px('.au-center-spacer .au-row'), header: () => px('.au-header') };
}

describe('theme geometry drives real row and header height', () => {
  it('resolves explicit option > theme param > density > default', () => {
    const cases: [GridOptions<Row>, string, string][] = [
      [{}, '32px', '36px'],
      [{ theme: { density: 'compact' } }, '26px', '29px'],
      [{ theme: { density: 'comfortable' } }, '40px', '45px'],
      [{ theme: { density: 'compact', params: { rowHeight: '28px', headerHeight: 30 } } }, '28px', '30px'],
      [{ theme: { density: 'compact', params: { rowHeight: '2rem' } } }, '26px', '29px'],
      [{ theme: { density: 'compact' }, rowHeight: 50, headerHeight: 60 }, '50px', '60px'],
    ];
    for (const [options, row, header] of cases) {
      const m = mount({ rowData: rows, ...options });
      expect([m.row(), m.header()]).toEqual([row, header]);
      m.grid.destroy();
    }
  });

  it('applies theme changes at runtime, including pinned rows', () => {
    const m = mount({ rowData: rows, pinnedTopRowData: [rows[0]!] });
    m.grid.api.setGridOption('theme', { density: 'compact' });
    m.renderer.renderNow();
    expect([m.row(), m.header()]).toEqual(['26px', '29px']);
    expect((m.host.querySelector('.au-pinned-top') as HTMLElement).style.height).toBe('26px');
    expect(m.grid.getContext().rowModel.getTotalHeight()).toBe(78);
    m.grid.destroy();
  });

  it('getRowHeight returning null follows the new base height', () => {
    const m = mount({ rowData: rows, getRowHeight: ({ data }) => (data?.id === 0 ? 100 : null) });
    m.grid.api.setGridOption('theme', { density: 'compact' });
    expect(m.grid.getContext().rowModel.getTotalHeight()).toBe(100 + 26 * 2);
    m.grid.destroy();
  });

  it('a new theme object with the same geometry does not rebuild the model', () => {
    const m = mount({ rowData: rows, theme: { density: 'compact' } });
    const updated = vi.fn();
    m.grid.api.addEventListener('modelUpdated', updated);
    m.grid.api.setGridOption('theme', { density: 'compact' });
    expect(updated).not.toHaveBeenCalled();
    m.grid.destroy();
  });

  it.each(['serverSide', 'infinite'] as const)('%s rows already loaded take the new height', (rowModelType) => {
    const m = mount({
      rowModelType,
      datasource: { getRows: (p) => p.success({ rowData: rows, lastRow: 3 }) },
      serverSideDatasource: { getRows: (p) => p.success({ rowData: rows, rowCount: 3 }) },
    });
    expect(m.row()).toBe('32px');
    m.grid.api.setGridOption('theme', { density: 'compact' });
    m.renderer.renderNow();
    expect(m.row()).toBe('26px');
    expect(m.grid.getContext().rowModel.getRow(2)!.rowTop).toBe(52);
    m.grid.destroy();
  });
});

describe('pivot result columns inherit presentation from the source column', () => {
  const pivot = (threshold: number): GridOptions<Row>['columnDefs'] => [
    { field: 'g', rowGroup: true },
    { field: 'm', pivot: true },
    {
      field: 'v',
      aggFunc: 'sum',
      headerClass: 'hdr',
      cellStyle: { color: 'red' },
      cellClassRules: { moved: (p) => (p.value as number) >= threshold },
      tooltipValueGetter: (p) => `was ${String(p.value)}`,
    },
  ];

  it('applies class rules, style, header class and tooltip config', () => {
    const m = mount({ rowData: rows, pivotMode: true, columnDefs: pivot(5) });
    const moved = [...m.host.querySelectorAll<HTMLElement>('.au-cell.moved')];
    expect(moved.map((c) => c.textContent)).toEqual(['5']);
    expect(moved[0]!.style.color).toBe('red');
    expect(m.host.querySelectorAll('.au-header-cell.hdr')).toHaveLength(2);
    expect(m.grid.api.getPivotResultColumns()[0]!.getColDef().tooltipValueGetter).toBeTypeOf('function');
    m.grid.destroy();
  });

  it('picks up edited source definitions without losing column width', () => {
    const m = mount({ rowData: rows, pivotMode: true, columnDefs: pivot(5) });
    const id = m.grid.api.getPivotResultColumns()[0]!.getColId();
    m.grid.api.setColumnWidths([{ colId: id, width: 111 }]);
    m.grid.api.setGridOption('columnDefs', pivot(3));
    m.renderer.renderNow();
    expect(m.host.querySelectorAll('.au-cell.moved')).toHaveLength(2);
    expect(m.grid.api.getPivotResultColumns()[0]!.getActualWidth()).toBe(111);
    m.grid.destroy();
  });
});

describe('declared cellDataType', () => {
  it.each(['serverSide', 'infinite', 'clientSide'] as const)('applies on the %s row model', (rowModelType) => {
    const m = mount({
      rowModelType,
      rowData: rows,
      columnDefs: [{ field: 'v', cellDataType: 'number' }],
      datasource: { getRows: (p) => p.success({ rowData: rows, lastRow: 3 }) },
      serverSideDatasource: { getRows: (p) => p.success({ rowData: rows, rowCount: 3 }) },
    });
    expect(m.host.querySelector('.au-center-spacer .au-cell')!.className).toContain('au-cell-number');
    m.grid.destroy();
  });
});
