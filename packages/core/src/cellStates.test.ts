import { describe, expect, it, vi } from 'vitest';
import { Grid } from './grid.js';
import { markImage } from './features/cellStates.js';
import type { GridOptions } from './types/gridOptions.js';
import type { ColDef } from './types/colDef.js';
import type { StatusBarOptions } from './types/statusBar.js';

interface Row {
  id: string;
  parent?: string;
  aug: number;
  sep: number;
  oct: number;
}
const DATA: Row[] = [
  { id: 'bags', aug: 900, sep: 10, oct: 1 },
  { id: 'belts', aug: 200, sep: 20, oct: 2 },
  { id: 'hats', aug: 300, sep: 30, oct: 3 },
];
const cols = (extra: ColDef<Row> = {}): ColDef<Row>[] =>
  ['aug', 'sep', 'oct'].map((f) => ({ field: f, cellDataType: 'number' as const, ...extra }));

function mount(options: GridOptions<Row> = {}) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const grid = new Grid<Row>(host, {
    rowData: DATA.map((d) => ({ ...d })),
    columnDefs: cols(),
    getRowId: (p) => p.data.id,
    ...options,
  });
  const ctx = grid.getContext();
  ctx.renderer.setViewportSizeForTesting(900, 300);
  ctx.renderer.renderNow();
  const cell = (row: string, col: string) =>
    host.querySelector<HTMLElement>(`[data-au-row-id="${row}"] [data-au-col="${col}"]`)!;
  return { grid, api: grid.api, ctx, host, cell, render: () => ctx.renderer.renderNow() };
}

describe('cell states', () => {
  const states: GridOptions<Row>['cellStates'] = {
    over: { mark: 'M0 0 H16 V16 Z', markColor: 'red', label: 'Over limit', underline: 'red' },
    pinned: { mark: '<svg></svg>', foreground: 'blue', ground: 'yellow' },
    na: { hatch: true },
    note: { flag: true },
  };

  it('keeps every state in the DOM while key order decides the mark', () => {
    const m = mount({ cellStates: states, columnDefs: cols({ cellState: () => ['note', 'pinned', 'over', 'custom'] }) });
    const c = m.cell('bags', 'aug');
    expect(c.dataset.auState).toBe('note pinned over custom');
    const marks = c.querySelectorAll('.au-cell-mark');
    expect(marks).toHaveLength(1);
    expect(marks[0]!.getAttribute('aria-label')).toBe('Over limit');
    // Losing states still style the cell.
    expect(c.className).toMatch(/au-state-fg.*au-cell-decor/);
    expect(c.style.getPropertyValue('--au-i-ground')).toBe('yellow');
    expect(c.style.getPropertyValue('--au-i-underline')).toBe('red');
    expect(c.style.getPropertyValue('--au-i-flag')).toContain('--au-cell-flag-color');
    m.grid.destroy();
  });

  it('refreshes exactly the named cells and clears what no longer applies', () => {
    const on = new Set(['bags:aug', 'hats:oct']);
    const cellState = vi.fn((p: { node: { id: string }; colDef: ColDef<Row> }) =>
      on.has(`${p.node.id}:${p.colDef.field}`) ? 'pinned' : null,
    );
    const m = mount({ cellStates: states, columnDefs: cols({ cellState: cellState as never }) });
    expect(m.host.querySelectorAll('.au-cell-mark')).toHaveLength(2);
    on.clear();
    on.add('belts:sep');
    cellState.mockClear();
    m.api.refreshCells({ cells: [
      { rowId: 'bags', colId: 'aug' }, { rowId: 'hats', colId: 'oct' }, { rowId: 'belts', colId: 'sep' },
      { rowId: 'not-loaded', colId: 'aug' },
    ] });
    m.render();
    expect(cellState).toHaveBeenCalledTimes(3);
    expect(m.host.querySelectorAll('.au-cell-mark')).toHaveLength(1);
    const cleared = m.cell('bags', 'aug');
    expect(cleared.hasAttribute('data-au-state')).toBe(false);
    expect(cleared.style.getPropertyValue('--au-i-ground')).toBe('');
    expect(m.cell('belts', 'sep').dataset.auState).toBe('pinned');
    m.grid.destroy();
  });

  it('accepts path data, svg, and css images as marks', () => {
    expect(markImage('M8 3 L14 13 Z')).toMatch(/^url\("data:image\/svg\+xml,.*path/);
    expect(markImage('<svg/>')).toBe('url("data:image/svg+xml,%3Csvg%2F%3E")');
    expect(markImage('url(x.png)')).toBe('url(x.png)');
  });

  it('meter clamps to 0..1 and disappears without a value', () => {
    const m = mount({ columnDefs: cols({ cellMeter: (p) => (p.data!.id === 'bags' ? 1.5 : null) }) });
    expect(m.cell('bags', 'aug').style.getPropertyValue('--au-i-meter')).toBe('100%');
    expect(m.cell('belts', 'aug').className).not.toContain('au-cell-decor');
    m.grid.destroy();
  });
});

describe('pending values', () => {
  it("an app-defined 'pending-up' foreground wins over the built-in pending color", () => {
    const m = mount({ cellStates: { 'pending-up': { foreground: 'green' } } });
    m.api.setPendingValues([
      { rowId: 'bags', colId: 'aug', value: 990, from: 900 },
      { rowId: 'belts', colId: 'aug', value: 110, from: 200 },
    ]);
    m.render();
    expect(m.cell('bags', 'aug').style.getPropertyValue('--au-i-fg')).toBe('green');
    expect(m.cell('belts', 'aug').style.getPropertyValue('--au-i-fg')).toContain('--au-pending-color');
  });

  it('shows previews without touching stored values, then restores them', () => {
    const m = mount({
      columnDefs: cols({
        valueFormatter: (p) => (p.pending ? `${String(p.pending.from)}→${String(p.value)}` : String(p.value)),
      }),
      cellSelection: true,
    });
    const events = vi.fn();
    m.api.addEventListener('pendingValuesChanged', (e) => events(e.summary));
    m.api.setPendingValues([
      { rowId: 'bags', colId: 'aug', value: 990, from: 900 },
      { rowId: 'belts', colId: 'aug', value: 110, from: 200 },
      { rowId: 'hats', colId: 'aug', value: 300, from: 300 },
      { rowId: 'hidden', colId: 'aug', value: 5 },
    ]);
    m.render();
    expect(m.cell('bags', 'aug').textContent).toBe('900→990');
    expect(m.cell('bags', 'aug').dataset.auState).toBe('pending pending-up');
    expect(m.cell('belts', 'aug').dataset.auState).toBe('pending pending-down');
    expect(m.cell('hats', 'aug').dataset.auState).toBe('pending pending-same');
    const summary = { count: 3, up: 1, down: 1, unknown: 1 };
    expect(m.api.getPendingSummary()).toEqual(summary);
    expect(events).toHaveBeenLastCalledWith(summary);
    // Everything that reads data still sees the stored value.
    const bags = m.api.getRowNode('bags')!;
    expect(m.api.getCellValue(bags, 'aug')).toBe(900);
    expect(m.api.getDataAsCsv()).toContain('900');
    expect(m.api.getDataAsCsv()).not.toContain('990');
    expect(JSON.stringify(m.api.getState())).not.toContain('990');
    expect(m.api.getRangeSummary([{ startRowIndex: 0, endRowIndex: 0, colIds: ['aug'] }]).sum).toBe(900);

    m.api.clearPendingValues();
    m.render();
    expect([...m.host.querySelectorAll('[data-au-col="aug"]')].map((c) => c.textContent)).toEqual(['900', '200', '300']);
    expect(m.host.querySelector('[data-au-state]')).toBeNull();
    m.grid.destroy();
  });

  it('replacing the overlay repaints only the cells that differ', () => {
    const fmt = vi.fn((p: { value: unknown }) => String(p.value));
    const m = mount({ columnDefs: cols({ valueFormatter: fmt }) });
    const keep = { rowId: 'bags', colId: 'aug', value: 1, from: 900 };
    m.api.setPendingValues([keep, { rowId: 'belts', colId: 'aug', value: 2, from: 200 }]);
    m.render();
    fmt.mockClear();
    m.api.setPendingValues([keep, { rowId: 'hats', colId: 'sep', value: 3, from: 30 }]);
    m.render();
    expect(fmt).toHaveBeenCalledTimes(2); // belts/aug restored, hats/sep shown
    m.grid.destroy();
  });

  it('reaches server-side rows that load after the overlay is set', () => {
    const m = mount({
      rowData: undefined,
      rowModelType: 'serverSide',
      columnDefs: [{ field: 'parent', rowGroup: true }, ...cols()],
      isServerSideGroup: (d) => d.id === 'bags',
      getServerSideGroupKey: (d) => d.id,
      serverSideDatasource: {
        getRows: (p) => p.success({ rowData: p.groupKeys.length ? [DATA[1]!] : [DATA[0]!], rowCount: 1 }),
      },
    });
    m.api.setPendingValues([{ rowId: 'belts', colId: 'aug', value: 777, from: 200 }]);
    m.render();
    expect(m.cell('belts', 'aug')).toBeNull();
    m.api.setRowNodeExpanded(m.api.getRowNode('bags')!, true);
    m.render();
    expect(m.cell('belts', 'aug').textContent).toBe('777');
    // A refresh replaces the row nodes; the preview stays until cleared.
    m.api.refreshServerSideStore();
    m.render();
    expect(m.cell('belts', 'aug').textContent).toBe('777');
    m.grid.destroy();
  });

  it('the editor opens on the previewed value', () => {
    const m = mount({ columnDefs: cols({ editable: true }) });
    m.api.setPendingValues([{ rowId: 'bags', colId: 'aug', value: 990, from: 900 }]);
    m.api.startEditingCell({ rowIndex: 0, colId: 'aug' });
    expect(m.cell('bags', 'aug').querySelector('input')!.value).toBe('990');
    m.grid.destroy();
  });
});

describe('range frames and column rules', () => {
  const shown = (host: HTMLElement, sel: string) =>
    [...host.querySelectorAll<HTMLElement>(sel)].filter((e) => e.style.display !== 'none');

  it('draws one frame per range, split only at pinned edges', () => {
    const defs = cols();
    defs[0]!.pinned = 'left';
    const m = mount({ columnDefs: defs, cellSelection: { handle: true } });
    m.api.addCellRange({ startRowIndex: 0, endRowIndex: 1, colIds: ['aug', 'sep'] });
    m.render();
    const [left, center] = shown(m.host, '.au-range-frame');
    expect(left!.className).toBe('au-range-frame au-frame-top au-frame-bottom au-frame-left');
    expect(center!.className).toBe('au-range-frame au-frame-top au-frame-bottom au-frame-right');
    expect(center!.style.height).toBe('64px');
    expect(center!.querySelector('.au-fill-handle')).toBeTruthy();

    m.api.addCellRange({ startRowIndex: 2, endRowIndex: 2, colIds: ['oct'] });
    m.render();
    expect(shown(m.host, '.au-range-frame')).toHaveLength(3);
    expect(m.host.querySelectorAll('.au-fill-handle')).toHaveLength(1);
    m.api.clearCellSelection();
    m.render();
    expect(shown(m.host, '.au-range-frame')).toHaveLength(0);
    expect(m.host.querySelector('.au-fill-handle')).toBeNull();
    m.grid.destroy();
  });

  it('omits edges that lie outside the rendered rows', () => {
    const rowData = Array.from({ length: 500 }, (_, i) => ({ ...DATA[0]!, id: `r${i}` }));
    const m = mount({ rowData, cellSelection: true });
    m.api.addCellRange({ startRowIndex: 0, endRowIndex: 499, colIds: ['aug'] });
    m.render();
    const frame = shown(m.host, '.au-range-frame')[0]!;
    expect(frame.className).toContain('au-frame-top');
    expect(frame.className).not.toContain('au-frame-bottom');
    expect(parseFloat(frame.style.height)).toBeLessThan(1000);
    m.grid.destroy();
  });

  it('rules start at the leaf header and cover body and pinned rows', () => {
    const m = mount({
      columnDefs: [{ headerName: 'Q3', children: cols({ columnRule: (p) => (p.colDef.field === 'sep' ? { style: 'double' } : null) }) }],
      pinnedTopRowData: [DATA[0]!],
      pinnedBottomRowData: [DATA[1]!, DATA[2]!],
    });
    const rules = shown(m.host, '.au-column-rule');
    expect(rules).toHaveLength(3); // header strip, body, pinned bottom
    for (const r of rules) expect([r.style.left, r.style.width]).toEqual(['200px', '3px']);
    const strips = [...m.host.querySelectorAll<HTMLElement>('.au-rule-strip')];
    // Top strip: below the group row; one 36px leaf level + one 32px pinned row.
    expect(strips.map((s) => [s.style.top, s.style.height])).toEqual([['36px', '68px'], ['0px', '64px']]);
    expect(m.host.querySelector<HTMLElement>('.au-center-spacer .au-column-rule')!.style.height).toBe('96px');
    m.grid.destroy();
  });
});

describe('header overline and column ground', () => {
  it('grows the leaf level once and re-evaluates on refreshHeader', () => {
    let now = 'sep';
    const m = mount({
      columnDefs: [{ headerName: 'Q3', children: cols({
        headerOverline: (p) => (p.colDef.field === now ? 'now' : null),
        columnGround: (p) => (p.colDef.field === now ? 'pink' : null),
      }) }],
    });
    const text = () => [...m.host.querySelectorAll('.au-header-overline')].map((e) => e.textContent);
    expect(m.host.querySelector<HTMLElement>('.au-header')!.style.height).toBe('84px'); // 36 + 36 + 12
    expect(text()).toEqual(['', 'now', '']);
    expect(m.cell('bags', 'sep').style.getPropertyValue('--au-i-column-ground')).toBe('pink');
    expect(m.host.querySelectorAll('.au-header-cell.au-column-ground')).toHaveLength(1);
    now = 'oct';
    m.api.refreshHeader();
    m.render();
    expect(text()).toEqual(['', '', 'now']);
    expect(m.cell('bags', 'sep').className).not.toContain('au-column-ground');
    expect(m.cell('bags', 'oct').className).toContain('au-column-ground');
    m.grid.destroy();
  });

  it('costs nothing when no column asks for it', () => {
    const m = mount();
    expect(m.host.querySelector<HTMLElement>('.au-header')!.style.height).toBe('36px');
    expect(m.host.querySelector('.au-header-overline, .au-overlay-layer, .au-rule-band')).toBeNull();
    m.grid.destroy();
  });
});

describe('range summary and status bar', () => {
  it('counts overlapping cells once', () => {
    const m = mount({ cellSelection: true });
    const s = m.api.getRangeSummary([
      { startRowIndex: 0, endRowIndex: 1, colIds: ['aug', 'sep'] },
      { startRowIndex: 1, endRowIndex: 2, colIds: ['sep', 'oct'] },
    ]);
    expect(s).toEqual({
      cellCount: 7, numericCount: 7, sum: 900 + 10 + 200 + 20 + 2 + 30 + 3, avg: 1165 / 7, min: 2, max: 900,
      unloadedRows: 0, partial: false,
    });
    m.grid.destroy();
  });

  it('reports unloaded server rows as partial without requesting them', () => {
    const getRows = vi.fn((p: { startRow: number; success(r: object): void }) => {
      if (p.startRow === 0) p.success({ rowData: DATA.slice(0, 2), rowCount: 500 });
    });
    const m = mount({
      rowData: undefined, rowModelType: 'serverSide', cacheBlockSize: 2, rowBuffer: 0,
      serverSideDatasource: { getRows: getRows as never },
    });
    const calls = getRows.mock.calls.length;
    const s = m.api.getRangeSummary([{ startRowIndex: 0, endRowIndex: 499, colIds: ['aug'] }]);
    expect(s).toMatchObject({ cellCount: 500, numericCount: 2, sum: 1100, unloadedRows: 498, partial: true });
    expect(getRows).toHaveBeenCalledTimes(calls);
    m.grid.destroy();
  });

  it('shows names, aggregates and host slots', async () => {
    const legend = document.createElement('b');
    const m = mount({
      columnDefs: [{ field: 'id' }, ...cols({ valueFormatter: (p) => `$${String(p.value)}` })],
      cellSelection: true,
      statusBar: { aggregates: ['sum', 'count'], left: () => 'Plan A', right: legend },
    });
    const bar = m.host.querySelector('.au-status-bar')!;
    expect(bar.contains(legend)).toBe(true);
    m.api.addCellRange({ startRowIndex: 0, endRowIndex: 1, colIds: ['aug', 'sep'] });
    await vi.waitFor(() =>
      expect(bar.querySelector('.au-status-summary')!.textContent).toBe('bags : belts, Aug : SepSum$1130Count4'),
    );
    m.api.setGridOption('statusBar', false);
    expect(m.host.querySelector('.au-status-bar')).toBeNull();
    m.grid.destroy();
  });

  describe('aggregateFor', () => {
    const summary = async (statusBar: StatusBarOptions<Row>, colIds = ['aug', 'sep'], last = 1) => {
      const m = mount({ cellSelection: true, statusBar: { selection: false, ...statusBar } });
      m.api.addCellRange({ startRowIndex: 0, endRowIndex: last, colIds });
      let text = '';
      await vi.waitFor(() => {
        text = m.host.querySelector('.au-status-summary')!.textContent!;
        expect(text).not.toBe('');
      });
      m.grid.destroy();
      return text;
    };

    it('shows one figure under the rule the cells share', async () => {
      // bags 900, 10; belts 200, 20
      expect(await summary({ aggregateFor: () => 'avg' })).toBe('Average282.5Count4');
      expect(await summary({ aggregateFor: () => 'first' })).toBe('First900Count4');
      expect(await summary({ aggregateFor: () => 'last' })).toBe('Last20Count4');
      expect(await summary({ aggregateFor: () => 'max', aggregates: ['sum'] })).toBe('Max900');
      expect(await summary({ aggregateFor: () => 'none' })).toBe('Count4');
    });

    it('shows the count for mixed rules, or one figure for each', async () => {
      const closing = {
        label: 'Closing',
        // The last selected month of each row, added up over the rows.
        compute: (cells: { node: { id: string }; value: number }[]) =>
          [...new Map(cells.map((c) => [c.node.id, c.value])).values()].reduce((a, b) => a + b, 0),
      };
      const aggregateFor: StatusBarOptions<Row>['aggregateFor'] = ({ colId }) => (colId === 'aug' ? 'sum' : closing);
      expect(await summary({ aggregateFor })).toBe('Count4');
      expect(await summary({ aggregateFor, mixedAggregates: 'each' })).toBe(`Sum${(1100).toLocaleString()}Closing30Count4`);
      expect(await summary({ aggregateFor: ({ colId }) => (colId === 'aug' ? 'sum' : 'none') })).toBe('Count4');
    });

    it('gives formatValue the rows behind a figure', async () => {
      const seen: [string, string[]][] = [];
      const text = await summary({
        aggregateFor: ({ node }) => (node.id === 'bags' ? 'sum' : 'avg'),
        mixedAggregates: 'each',
        formatValue: (p) => (seen.push([p.aggregate, p.nodes.map((n) => n.id)]), `<${p.value}>`),
      });
      expect(text).toBe('Sum<910>Average<110>Count<4>');
      expect(seen.slice(0, 3)).toEqual([['sum', ['bags']], ['avg', ['belts']], ['count', ['bags', 'belts']]]);
    });
  });
});

describe('theming', () => {
  it('applies fontWeight with the same priority as the other properties', () => {
    const m = mount({
      cellStates: { locked: { fontWeight: 700 }, edited: { fontWeight: 'normal', foreground: 'red' } },
      columnDefs: cols({ cellState: () => ['edited', 'locked'] }),
    });
    const c = m.cell('bags', 'aug');
    expect(c.className).toContain('au-state-weight');
    expect(c.style.getPropertyValue('--au-i-weight')).toBe('700');
    expect(c.style.getPropertyValue('--au-i-fg')).toBe('red');
    m.grid.destroy();
  });

  it('gives each state its own underline style and width', () => {
    const m = mount({
      cellStates: {
        assumed: { underline: { color: 'gray', style: 'dotted', width: 1 } },
        edited: { underline: 'blue' },
        draft: { underline: { style: 'dashed' } },
      },
      columnDefs: [
        { field: 'aug', cellState: () => ['edited', 'assumed'] },
        { field: 'sep', cellState: () => 'edited' },
        { field: 'oct', cellState: () => 'draft' },
      ],
    });
    const v = (col: string, name: string) => m.cell('bags', col).style.getPropertyValue(`--au-i-underline${name}`);
    expect(v('aug', '')).toBe('gray'); // the first listed state wins with its whole underline
    expect(v('aug', '-width')).toBe('1px');
    expect(v('aug', '-on')).toContain('calc(1 *');
    expect(v('sep', '')).toBe('blue');
    expect(v('sep', '-width') + v('sep', '-on')).toBe('');
    expect(v('oct', '')).toContain('--au-cell-underline-color');
    expect(v('oct', '-period')).toContain('calc(5 *');
    m.grid.destroy();
  });

  it('takes the hatch pitch and width from the theme', () => {
    const m = mount({ cellStates: { x: { hatch: 'red' } }, columnDefs: cols({ cellState: () => 'x' }) });
    const hatch = m.cell('bags', 'aug').style.getPropertyValue('--au-i-hatch');
    expect(hatch).toContain('--au-cell-hatch-pitch');
    expect(hatch).toContain('--au-cell-hatch-width');
    m.grid.destroy();
  });

  it('leaves the child count out of group cells and full-width group rows', () => {
    for (const groupDisplayType of ['singleColumn', 'groupRows'] as const) {
      for (const showChildCount of [undefined, false]) {
        const m = mount({
          columnDefs: [{ field: 'id', rowGroup: true }, ...cols({})],
          groupDisplayType,
          autoGroupColumnDef: { cellRendererParams: { showChildCount } },
        });
        expect(!!m.host.querySelector('.au-group-count')).toBe(showChildCount !== false);
        expect(m.host.querySelector('.au-group-key')!.textContent).toBe('bags');
        m.grid.destroy();
      }
    }
  });
});
