import { describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { CellRendererParams } from '../types/colDef.js';

interface Row {
  id: string;
  g: string;
  v: number;
  w?: number;
}
const rows = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: `r${i}`, g: i % 2 ? 'B' : 'A', v: i + 1, w: 1 }));
const getRowId = (p: { data: Row }) => p.data.id;

describe('stale totals', () => {
  it('group, grand total and pivot cells repaint after an edit, undo and redo', async () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'g', rowGroup: true, hide: true }, { field: 'v', aggFunc: 'sum', editable: true }],
      rowData: rows(4),
      getRowId,
      groupDefaultExpanded: -1,
      grandTotalRow: 'bottom',
      undoRedoCellEditing: true,
    });
    m.paint();
    // A: 1 + 3, B: 2 + 4
    const totals = () => {
      m.paint();
      return [m.text(0, 'v'), m.text(3, 'v'), m.text(6, 'v')];
    };
    expect(totals()).toEqual(['4', '6', '10']);
    m.api.startEditingCell({ rowIndex: 1, colId: 'v' });
    const input = m.cell(1, 'v').querySelector('input')!;
    input.value = '11';
    m.key(input, 'Enter');
    expect(totals()).toEqual(['14', '6', '20']);
    await Promise.resolve(); // edits are recorded per microtask
    m.api.undoCellEditing();
    expect(totals()).toEqual(['4', '6', '10']);
    m.api.redoCellEditing();
    expect(totals()).toEqual(['14', '6', '20']);
    m.grid.destroy();
  });

  it('group and pivot cells repaint after a filter change', () => {
    const m = mountGrid<Row>({
      columnDefs: [
        { field: 'id' },
        { field: 'g', rowGroup: true, hide: true },
        { field: 'v', aggFunc: 'sum', filter: 'number' },
        { field: 'w', pivot: true },
      ],
      rowData: [
        { id: 'a', g: 'A', v: 1, w: 1 },
        { id: 'b', g: 'A', v: 5, w: 1 },
        { id: 'c', g: 'B', v: 7, w: 1 },
      ],
      getRowId,
    });
    m.paint();
    expect(m.text(0, 'v')).toBe('6');
    m.api.setGridOption('quickFilterText', 'b');
    m.paint();
    // 'b' matches row b's id and group B
    expect(m.text(0, 'v')).toBe('5');
    m.api.updateGridOptions({ quickFilterText: '', pivotMode: true });
    m.api.setFilterModel(null);
    m.paint();
    const pivotCol = m.api.getDisplayedColumns().find((c) => c.getColId().startsWith('pivot'))!.getColId();
    expect(m.text(0, pivotCol)).toBe('6');
    m.api.setFilterModel({ v: { filterType: 'number', conditions: [{ type: 'greaterThan', filter: 1 }] } });
    m.paint();
    expect(m.text(0, pivotCol)).toBe('5');
    m.grid.destroy();
  });
});

describe('cell flash', () => {
  const flashing = (host: HTMLElement) =>
    [...host.querySelectorAll('.au-cell-flash')].map((c) => c.getAttribute('data-au-col'));

  it('survives the repaint that shows the new value', () => {
    const m = mountGrid<Row>({ columnDefs: [{ field: 'g' }, { field: 'v' }], rowData: rows(3), getRowId, enableCellChangeFlash: true });
    m.api.getDisplayedRowAtIndex(0)!.setDataValue('v', 50);
    m.paint();
    expect(m.text(0, 'v')).toBe('50');
    expect(flashing(m.host)).toEqual(['v']);
    m.grid.destroy();
  });

  it('transactions flash changed cells only, also when the row object was mutated', () => {
    const data = rows(3);
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'g' }, { field: 'v' }, { field: 'w', enableCellChangeFlash: false }],
      rowData: data,
      getRowId,
      enableCellChangeFlash: true,
    });
    m.api.applyTransaction({ update: [{ ...data[0]!, v: 9, w: 9 }, { ...data[1]! }] });
    m.paint();
    expect(flashing(m.host)).toEqual(['v']);
    data[2]!.g = 'C';
    m.api.applyTransactionAsync({ update: [data[2]!] });
    m.api.flushAsyncTransactions();
    m.paint();
    expect(flashing(m.host)).toEqual(['v', 'g']);
    m.grid.destroy();
  });

  it('a second flash outlives the timer of the first; an explicit duration sets the animation length', () => {
    vi.useFakeTimers();
    try {
      const m = mountGrid<Row>({ columnDefs: [{ field: 'v' }], rowData: rows(1), getRowId, cellFlashDuration: 1000 });
      m.api.flashCells();
      expect(m.host.querySelector<HTMLElement>('.au-main')!.style.getPropertyValue('--au-cell-flash-duration')).toBe('1000ms');
      vi.advanceTimersByTime(800);
      m.api.flashCells();
      vi.advanceTimersByTime(800);
      expect(flashing(m.host)).toEqual(['v']);
      vi.advanceTimersByTime(300);
      expect(flashing(m.host)).toEqual([]);
      m.grid.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('cell content', () => {
  it('cellStyle properties are removed when the function stops returning them', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'v', width: 120, cellStyle: (p) => (Number(p.value) > 5 ? { color: 'red', width: '50px' } : { color: undefined }) }],
      rowData: rows(1),
      getRowId,
    });
    const node = m.api.getDisplayedRowAtIndex(0)!;
    node.setDataValue('v', 10);
    m.paint();
    expect(m.cell(0, 'v').style.color).toBe('red');
    node.setDataValue('v', 1);
    m.paint();
    expect(m.cell(0, 'v').style.color).toBe('');
    expect(m.cell(0, 'v').style.width).toBe('120px');
    m.grid.destroy();
  });

  it('focusing a cell keeps its renderer content, so the first click on a button in it counts', () => {
    const clicked = vi.fn();
    const m = mountGrid<Row>({
      columnDefs: [
        {
          field: 'v',
          cellRenderer: () => {
            const b = document.createElement('button');
            b.addEventListener('click', clicked);
            return b;
          },
        },
      ],
      rowData: rows(2),
      getRowId,
      cellSelection: true,
    });
    const button = m.cell(0, 'v').querySelector('button')!;
    button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    m.paint();
    expect(m.cell(0, 'v').className).toContain('au-cell-focus');
    expect(m.cell(0, 'v').querySelector('button')).toBe(button);
    button.click();
    expect(clicked).toHaveBeenCalledTimes(1);
    m.grid.destroy();
  });

  it('refreshCell() runs the renderer of an unchanged cell again', () => {
    let calls = 0;
    let params!: CellRendererParams<Row>;
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'v', cellRenderer: (p: CellRendererParams<Row>) => ((params = p), String(++calls)) }],
      rowData: rows(1),
      getRowId,
    });
    const before = calls;
    m.paint();
    expect(calls).toBe(before);
    params.refreshCell();
    m.paint();
    expect(calls).toBe(before + 1);
    m.grid.destroy();
  });

  it('refreshCells({ force: false }) redraws only changed values; redrawRows({ rowNodes }) only those rows', () => {
    const drawn: string[] = [];
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'v', cellRenderer: (p: CellRendererParams<Row>) => (drawn.push(p.node.id), String(p.value)) }],
      rowData: rows(3),
      getRowId,
    });
    drawn.length = 0;
    m.api.getRowNode('r1')!.data!.v = 99;
    m.api.refreshCells({ force: false });
    m.paint();
    expect(drawn).toEqual(['r1']);
    expect(m.text(1, 'v')).toBe('99');
    drawn.length = 0;
    m.api.refreshCells();
    m.paint();
    expect(drawn).toEqual(['r0', 'r1', 'r2']);
    const keep = m.cell(0, 'v');
    const drop = m.cell(1, 'v');
    m.api.redrawRows({ rowNodes: [m.api.getRowNode('r1')!] });
    m.paint();
    expect(m.cell(0, 'v')).toBe(keep);
    expect(m.cell(1, 'v')).not.toBe(drop);
    m.grid.destroy();
  });

  it('unchanged rows follow a shared sparkline scale that moved, and are left alone otherwise', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'v', sparkline: { type: 'bar' } }, { field: 'g' }],
      rowData: rows(2),
      getRowId,
    });
    const width = () => m.cell(0, 'v').querySelector('rect')!.getAttribute('width');
    const before = width();
    const set = vi.spyOn(m.cell(0, 'v').querySelector('rect')!, 'setAttribute');
    m.api.applyTransaction({ update: [{ id: 'r1', g: 'Z', v: 2 }] }); // same scale
    m.paint();
    expect(set).not.toHaveBeenCalled();
    m.api.applyTransaction({ update: [{ id: 'r1', g: 'Z', v: 200 }] });
    m.paint();
    expect(Number(width())).toBeLessThan(Number(before));
    m.grid.destroy();
  });

  it('pinned rows and total rows have no checkbox', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'g', rowGroup: true, hide: true }, { field: 'v', aggFunc: 'sum' }],
      rowData: rows(2),
      pinnedTopRowData: rows(1),
      grandTotalRow: 'bottom',
      rowSelection: { mode: 'multiRow' },
    });
    expect(m.cell(0, 'au-selection-col').querySelector('input')).not.toBeNull();
    expect(m.cell(0, 'au-selection-col', '.au-pinned-top').querySelector('input')).toBeNull();
    expect(m.cell(2, 'au-selection-col').querySelector('input')).toBeNull();
    m.grid.destroy();
  });

  it("'groupRows' total rows carry a label in the first column without a total", () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'v', aggFunc: 'sum' }, { field: 'id' }, { field: 'g', rowGroup: true, hide: true }],
      rowData: rows(2),
      groupDisplayType: 'groupRows',
      groupDefaultExpanded: -1,
      groupTotalRow: 'bottom',
      grandTotalRow: 'bottom',
    });
    m.paint();
    expect([m.text(2, 'id'), m.text(6, 'id')]).toEqual(['Total A', 'Grand Total']);
    m.api.setColumnsVisible(['id'], false);
    m.paint();
    expect(m.text(6, 'v')).toBe('Grand Total: 3');
    m.grid.destroy();
  });
});

describe('row geometry', () => {
  it('a rowSpan row is not paint-contained, sits above the rows it covers, and stays while its span shows', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'v', rowSpan: (p) => (p.rowIndex === 0 ? 40 : 1) }, { field: 'g' }],
      rowData: rows(200),
      getRowId,
    });
    const row = m.cell(0, 'v').parentElement!;
    expect(row.style.contain).toBe('layout');
    expect(Number(row.style.zIndex)).toBeGreaterThan(0);
    expect(m.cell(1, 'v').parentElement!.style.contain).toBe('');
    m.api.ensureIndexVisible(30, 'top');
    m.paint();
    expect(m.cell(0, 'v')).not.toBeNull();
    m.api.ensureIndexVisible(80, 'top');
    m.paint();
    expect(m.cell(0, 'v')).toBeNull();
    for (const r of m.host.querySelectorAll<HTMLElement>('.au-center-spacer .au-row')) expect(r.style.zIndex).toBe('');
    m.grid.destroy();
  });

  it('autoHeight rows shrink again when their content does', () => {
    let natural = 90;
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight')!;
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get(this: HTMLElement) {
        // Like a browser: a cell that fills its row is never shorter than it.
        const fills = this.style.height !== 'auto';
        return Math.max(natural, fills ? parseFloat(this.parentElement!.style.height) : 0);
      },
    });
    try {
      const m = mountGrid<Row>({ columnDefs: [{ field: 'g', autoHeight: true }], rowData: rows(2), getRowId });
      const heights = () => [0, 1].map((i) => m.ctx.rowModel.getRowHeightAt(i));
      expect(heights()).toEqual([90, 90]);
      natural = 50;
      m.paint(); // unchanged rows are not measured again
      expect(heights()).toEqual([90, 90]);
      m.api.getDisplayedRowAtIndex(0)!.setDataValue('g', 'short');
      m.paint();
      expect(heights()).toEqual([50, 90]);
      natural = 10;
      m.api.setColumnWidths([{ colId: 'g', width: 400 }]); // wraps differently
      m.paint();
      expect(heights()).toEqual([32, 32]);
      expect(m.cell(0, 'g').style.height).toBe('');
      m.grid.destroy();
    } finally {
      delete (HTMLElement.prototype as { scrollHeight?: unknown }).scrollHeight;
      expect(Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight')).toEqual(original);
    }
  });
});

describe('header', () => {
  it('repaints after applyColumnState() and when pivot values change', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'g', rowGroup: true }, { field: 'w', pivot: true }, { field: 'v', aggFunc: 'sum' }],
      rowData: rows(2),
      getRowId,
    });
    m.api.applyColumnState({ state: [{ colId: 'v', hide: true }] });
    m.paint();
    expect(m.header('v')).toBeNull();
    m.api.setGridOption('pivotMode', true);
    m.paint();
    const groups = () => [...m.host.querySelectorAll('.au-header-group-cell')].map((c) => c.textContent);
    expect(groups()).toEqual(['1']);
    m.api.applyTransaction({ add: [{ id: 'x', g: 'A', v: 1, w: 2 }] });
    m.paint();
    expect(groups()).toEqual(['1', '2']);
    m.grid.destroy();
  });

  it('a group whose columns were moved apart gets one heading per run', () => {
    const m = mountGrid<Row>({
      columnDefs: [
        { headerName: 'Pair', children: [{ field: 'g', width: 100 }, { field: 'v', width: 110 }] },
        { field: 'w', width: 120 },
      ],
      rowData: rows(1),
    });
    m.api.moveColumns(['g'], 2);
    m.paint();
    const groups = [...m.host.querySelectorAll<HTMLElement>('.au-header-group-cell')];
    expect(groups.map((c) => [c.textContent, c.style.left, c.style.width])).toEqual([
      ['Pair', '0px', '110px'],
      ['Pair', '230px', '100px'],
    ]);
    m.api.moveColumns(['g'], 0);
    m.paint();
    expect(m.host.querySelectorAll('.au-header-group-cell').length).toBe(1);
    m.grid.destroy();
  });

  it('autosize counts everything in the header cell, with room for a sort arrow', () => {
    const m = mountGrid<Row>({ columnDefs: [{ field: 'g', headerName: 'Long name' }], rowData: rows(1) });
    const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const isCopy = this.classList.contains('au-header-cell') && (this as HTMLElement).style.left === '-9999px';
      const full = isCopy && !!this.querySelector('[data-au-col-menu]') && this.querySelector('.au-sort-indicator')!.textContent !== '';
      return { width: full ? 187.4 : 0 } as DOMRect;
    });
    m.api.autoSizeColumns(['g']);
    spy.mockRestore();
    expect(m.api.getColumn('g')!.getActualWidth()).toBe(188);
    expect(m.host.querySelectorAll('[data-au-header-col="g"]').length).toBe(1);
    m.grid.destroy();
  });
});

describe('detail panels', () => {
  const mountDetail = (made: string[]) =>
    mountGrid<Row>({
      columnDefs: [{ field: 'g' }, { field: 'v' }],
      rowData: rows(200),
      getRowId,
      masterDetail: true,
      rowSelection: { mode: 'singleRow', enableClickSelection: true },
      detailRowHeight: 100,
      detailCellRenderer: (p: CellRendererParams<Row>) => {
        made.push(`${p.data!.id}:${p.data!.v}`);
        const d = document.createElement('div');
        d.className = 'my-detail';
        return d;
      },
    });

  it("rebuild when their master's data changes, and only then", () => {
    const made: string[] = [];
    const m = mountDetail(made);
    m.api.getRowNode('r0')!.setExpanded(true);
    m.paint();
    expect(made).toEqual(['r0:1']);
    m.api.applyTransaction({ update: [{ id: 'r1', g: 'x', v: 5 }] });
    m.paint();
    m.api.ensureIndexVisible(100, 'top'); // far out of the window and back
    m.paint();
    m.api.ensureIndexVisible(0, 'top');
    m.paint();
    expect(made).toEqual(['r0:1']);
    m.api.applyTransaction({ update: [{ id: 'r0', g: 'x', v: 7 }] });
    m.paint();
    expect(made).toEqual(['r0:1', 'r0:7']);
    m.grid.destroy();
  });

  it('a click inside does not select the panel', () => {
    const m = mountDetail([]);
    m.api.getRowNode('r0')!.setExpanded(true);
    m.paint();
    m.click(m.host.querySelector('.my-detail')!);
    expect(m.api.getSelectedNodes()).toEqual([]);
    m.grid.destroy();
  });
});
