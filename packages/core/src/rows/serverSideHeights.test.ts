import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { GridOptions } from '../types/gridOptions.js';
import type { ServerSideRowsParams } from '../types/serverSide.js';

interface Row { id: string; g?: string; tall?: boolean; n: number }
let m: ReturnType<typeof mountGrid<Row>>;
let asked: ServerSideRowsParams<Row>[] = [];
const block = (start: number, tall: (i: number) => boolean): Row[] =>
  Array.from({ length: 10 }, (_, k) => ({ id: `r${start + k}`, n: start + k, tall: tall(start + k) }));
const answer = (start: number, tall: (i: number) => boolean = () => false): void => {
  const i = asked.findIndex((p) => p.startRow === start);
  asked.splice(i, 1)[0]!.success({ rowData: block(start, tall), rowCount: 100 });
  m.paint();
};
const mount = (o: GridOptions<Row> = {}) => {
  asked = [];
  m = mountGrid<Row>({
    columnDefs: [{ field: 'n', editable: true }],
    rowModelType: 'serverSide',
    cacheBlockSize: 10,
    rowHeight: 30,
    getRowId: (p) => p.data.id,
    serverSideDatasource: { getRows: (p) => void asked.push(p) },
    getRowHeight: ({ data }) => (data?.tall ? 50 : null),
    ...o,
  });
};
const top = () => m.ctx.renderer.getScroll().top;
const model = () => m.ctx.rowModel;
afterEach(() => {
  m.api.destroy();
  m.host.remove();
});

describe('getRowHeight on the server-side row model', () => {
  it('lays loaded rows out by their own height and the rest by the estimate', () => {
    mount();
    answer(0, (i) => i % 2 === 0);
    expect([0, 1, 2, 10, 11].map((i) => model().getRowTop(i))).toEqual([0, 50, 80, 400, 430]);
    expect(model().getTotalHeight()).toBe(400 + 90 * 30);
    expect([0, 49, 50, 79, 80, 415].map((y) => model().getRowIndexAtPixel(y))).toEqual([0, 0, 1, 1, 2, 10]);
    const row = m.cell(1, 'n').parentElement!;
    expect([row.style.height, row.style.transform]).toEqual(['30px', 'translateY(50px)']);
  });

  it('asks once about the rows of a parent that have not loaded', () => {
    const getRowHeight = vi.fn(({ data }: { data?: Row }) => (data ? null : 44));
    mount({ getRowHeight });
    answer(0);
    getRowHeight.mockClear();
    m.api.resetRowHeights();
    expect(model().getTotalHeight()).toBe(10 * 30 + 90 * 44);
    expect(getRowHeight.mock.calls.filter(([p]) => !p.data)).toHaveLength(1);
  });

  it('keeps the rows in view when a block above them loads with other heights', () => {
    mount();
    answer(0);
    m.ctx.renderer.ensureIndexVisible(15, 'top');
    m.paint();
    expect(top()).toBe(450);
    answer(10, (i) => i < 13); // three rows above the first one in view, 20px taller each
    expect(model().getRowTop(15)).toBe(510);
    expect(top()).toBe(510);
  });

  it('keeps the focused row in place when rows between it and the top edge change', () => {
    mount();
    answer(0);
    m.ctx.renderer.ensureIndexVisible(12, 'top');
    m.paint();
    m.api.setFocusedCell(16, 'n');
    const before = model().getRowTop(16) - top();
    answer(10, (i) => i === 14);
    expect(model().getRowTop(16) - top()).toBe(before);
  });

  it('follows the data, resetRowHeights(), and a new callback', () => {
    mount();
    answer(0);
    const node = m.api.getRowNode('r3')!;
    node.setData({ ...node.data!, tall: true });
    expect(model().getRowTop(4)).toBe(3 * 30 + 50);
    let base = 30;
    m.api.setGridOption('getRowHeight', () => base);
    expect(model().getTotalHeight()).toBe(3000);
    base = 40;
    m.api.resetRowHeights();
    expect(model().getTotalHeight()).toBe(4000);
    m.api.setGridOption('getRowHeight', undefined);
    expect(model().getTotalHeight()).toBe(3000);
  });

  it('gives group rows and their children different heights', () => {
    mount({
      columnDefs: [{ field: 'g', rowGroup: true }, { field: 'n' }],
      getRowHeight: ({ node }) => (node.group ? 40 : 25),
      serverSideDatasource: {
        getRows: (p) =>
          p.groupKeys.length === 0
            ? p.success({ rowData: [{ id: 'A', g: 'A', n: 0 }, { id: 'B', g: 'B', n: 0 }], rowCount: 2 })
            : p.success({ rowData: [{ id: 'a1', n: 1 }, { id: 'a2', n: 2 }], rowCount: 2 }),
      },
    });
    expect(model().getTotalHeight()).toBe(80);
    m.api.getRowNode('A')!.setExpanded(true);
    expect([0, 1, 2, 3].map((i) => model().getRowTop(i))).toEqual([0, 40, 65, 90]);
  });
});
