import { describe, expect, it } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { RowDragEvent } from '../types/events.js';

interface Row { id: string; g: string; h: string; v: number; t?: number }
const make = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: `r${i}`, g: `G${i % 3}`, h: i < 2 ? 'early' : 'late', v: i, t: 100 }));
const getRowId = (p: { data: Row }) => p.data.id;

describe('full-width rows', () => {
  it('cover the pinned regions too', () => {
    const m = mountGrid<Row>({
      columnDefs: [
        { field: 'id', pinned: 'left', width: 120 },
        { field: 'g', width: 400 },
        { field: 'v', pinned: 'right', width: 80 },
      ],
      rowData: make(3),
      getRowId,
      isFullWidthRow: (p) => p.rowNode.id === 'r1',
      fullWidthCellRenderer: () => 'wide',
    });
    m.paint();
    const row = m.host.querySelector<HTMLElement>('.au-fullwidth-row')!;
    expect(row.style.width).toBe('1000px'); // 120 + the 800px center viewport + 80
    m.grid.destroy();
  });
});

describe('scrolling to a row that was just added to the view', () => {
  it('extends the scroll height before it scrolls', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'g', rowGroup: true, hide: true }, { field: 'v' }],
      rowData: make(300),
      getRowId,
    });
    m.paint();
    const vp = m.host.querySelector<HTMLElement>('.au-body-center-vp')!;
    const spacer = vp.firstElementChild as HTMLElement;
    let heightAtScroll = '';
    let top = 0;
    Object.defineProperty(vp, 'scrollTop', {
      get: () => top,
      set: (v: number) => { top = v; heightAtScroll = spacer.style.height; },
    });
    const group = m.api.getDisplayedRowAtIndex(2)!;
    group.setExpanded(true);
    m.api.ensureNodeVisible(m.api.getRowNode('r299')!, 'bottom');
    expect(heightAtScroll).toBe(`${103 * 32}px`);
    expect(top).toBe(103 * 32 - 300);
    m.grid.destroy();
  });
});

describe('quick filter', () => {
  const shown = (m: ReturnType<typeof mountGrid<Row>>) => {
    const ids: string[] = [];
    m.api.forEachNodeAfterFilter((n) => { if (n.data) ids.push(n.data.id); });
    return ids;
  };
  it('finds the columns that grouping and pivoting replace', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'g', rowGroup: true, hide: true }, { field: 'h', pivot: true }, { field: 'v', aggFunc: 'sum' }],
      rowData: make(6),
      getRowId,
      quickFilterText: 'g1',
    });
    expect(shown(m)).toEqual(['r1', 'r4']);
    m.api.setGridOption('pivotMode', true);
    expect(shown(m)).toEqual(['r1', 'r4']);
    m.api.setGridOption('quickFilterText', 'early');
    expect(shown(m).sort()).toEqual(['r0', 'r1']);
    m.grid.destroy();
  });
  it('leaves other hidden columns out', () => {
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'h', hide: true }, { field: 'v' }], rowData: make(4), getRowId, quickFilterText: 'early',
    });
    expect(shown(m)).toEqual([]);
    m.grid.destroy();
  });
});

describe('bullet scale', () => {
  it.each(['shared', 'group'] as const)('covers the target (%s)', (domain) => {
    const m = mountGrid<Row>({
      columnDefs: [
        { field: 'g', rowGroup: true, hide: true },
        { field: 'v', sparkline: { type: 'bullet', target: (p) => (p.data as Row).t, domain } },
      ],
      rowData: make(6),
      getRowId,
      groupDefaultExpanded: -1,
    });
    const node = m.api.getRowNode('r1')! as never;
    const r = m.ctx.renderer;
    expect(domain === 'group' ? r.getSparklineDomain('v', node) : r.getSparklineDomain('v')).toEqual({ min: 0, max: 100 });
    m.grid.destroy();
  });
});

describe('row drag events', () => {
  it('tell a drop before the last row from one after it', () => {
    const seen: [string, number, string | null][] = [];
    const log = (e: RowDragEvent<Row>) => seen.push([e.type, e.overIndex, e.dropPosition]);
    const m = mountGrid<Row>({
      columnDefs: [{ field: 'id', rowDrag: true }], rowData: make(4), getRowId, onRowDragEnd: log, onRowDragLeave: log,
    });
    m.paint();
    const drag = (y: number, end: () => void) => {
      m.host.querySelector('[data-au-row-drag]')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientY: 5 }));
      document.dispatchEvent(new MouseEvent('mousemove', { clientY: y }));
      end();
    };
    const up = (y: number) => () => document.dispatchEvent(new MouseEvent('mouseup', { clientY: y }));
    drag(100, up(100)); // upper half of row 3 (96..128)
    drag(125, up(125)); // lower half
    drag(100, () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(seen).toEqual([['rowDragEnd', 3, 'before'], ['rowDragEnd', 3, 'after'], ['rowDragLeave', -1, null]]);
    m.grid.destroy();
  });
});

describe('a flex column that resizes with the grid', () => {
  it('takes the group headings and floating filters along', () => {
    const m = mountGrid<Row>({
      columnDefs: [
        { headerName: 'G1', children: [{ field: 'g', flex: 1 }] },
        { headerName: 'G2', children: [{ field: 'h', width: 150 }, { field: 'v', width: 100, filter: true }] },
      ],
      rowData: make(2), getRowId, floatingFilter: true,
    });
    m.paint();
    const at = () => {
      const [g1, g2] = [...m.host.querySelectorAll<HTMLElement>('.au-header-group-cell')];
      const f = m.host.querySelector<HTMLElement>('[data-au-float-col="v"]')!;
      return [g1!.style.width, g2!.style.left, g2!.style.width, f.style.left];
    };
    expect(at()).toEqual(['550px', '550px', '250px', '700px']);
    m.ctx.renderer.setViewportSizeForTesting(600, 300);
    m.paint();
    expect(at()).toEqual(['350px', '350px', '250px', '500px']);
    m.grid.destroy();
  });
});
