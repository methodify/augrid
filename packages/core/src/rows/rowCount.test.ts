import { describe, expect, it } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { ServerSideDatasource } from '../types/serverSide.js';
import { countBlock, type RowCount } from './rowCount.js';

const unknown = (): RowCount => ({ known: null, inferred: false, virtual: 1 });
const shown = (c: RowCount) => c.known ?? c.virtual;

describe('countBlock', () => {
  it('finds the end at a short block and moves it when that block is loaded again', () => {
    const c = unknown();
    countBlock(c, 0, 50, 40);
    expect(shown(c)).toBe(40);
    countBlock(c, 0, 50, 30);
    expect(shown(c)).toBe(30);
    countBlock(c, 0, 50, 45);
    expect(shown(c)).toBe(45);
    countBlock(c, 0, 50, 50); // full: there may be more
    expect(c.known).toBeNull();
    expect(shown(c)).toBe(100);
    countBlock(c, 50, 50, 10);
    expect(shown(c)).toBe(60);
  });

  it('is not moved up again by an empty block beyond the end', () => {
    const c = unknown();
    countBlock(c, 0, 10, 10);
    countBlock(c, 10, 10, 4);
    countBlock(c, 20, 10, 0);
    expect(shown(c)).toBe(14);
  });

  it('keeps the total that the datasource reported', () => {
    const c = unknown();
    countBlock(c, 0, 10, 10, 35);
    countBlock(c, 30, 10, 3);
    expect(shown(c)).toBe(35);
  });
});

describe('server-side stores without a reported rowCount', () => {
  it('follow the rows through refreshes, and so does the count of the group', async () => {
    let children = 3;
    const datasource: ServerSideDatasource<{ g: string; v?: number }> = {
      getRows: (p) =>
        p.groupKeys.length === 0
          ? p.success({ rowData: [{ g: 'a' }], rowCount: 1 })
          : p.success({
              rowData: Array.from({ length: Math.max(0, Math.min(p.endRow, children) - p.startRow) }, (_, i) => ({ g: 'a', v: p.startRow + i })),
            }),
    };
    const { api, ctx, grid } = mountGrid<{ g: string; v?: number }>({
      columnDefs: [{ field: 'g', rowGroup: true }, { field: 'v' }],
      rowModelType: 'serverSide',
      serverSideDatasource: datasource,
      cacheBlockSize: 10,
    });
    api.setRowNodeExpanded(ctx.rowModel.getRow(0)!, true);
    const count = () => ctx.rowModel.getRowCount();
    expect(count()).toBe(4);
    expect(ctx.rowModel.getRow(0)!.allChildrenCount).toBe(3);
    children = 7;
    api.refreshServerSideStore({ groupKeys: ['a'] });
    expect(count()).toBe(8);
    expect(ctx.rowModel.getRow(0)!.allChildrenCount).toBe(7);
    children = 2;
    api.refreshServerSideStore({ groupKeys: ['a'] });
    expect(count()).toBe(3);
    expect(ctx.rowModel.getRow(0)!.allChildrenCount).toBe(2);
    grid.destroy();
  });
});
