import { describe, expect, it } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { Datasource } from '../types/gridOptions.js';

interface Row { id: number; a: number; b: number }

/** 60 rows, of which the first 10 load. The other blocks stay on their way. */
function setup() {
  const requested: number[] = [];
  const datasource: Datasource<Row> = {
    getRows(p) {
      requested.push(p.startRow);
      if (p.startRow > 0) return;
      p.success({
        rowData: Array.from({ length: p.endRow - p.startRow }, (_, i) => ({ id: p.startRow + i, a: p.startRow + i, b: 1 })),
        lastRow: 60,
      });
    },
  };
  const m = mountGrid<Row>({
    columnDefs: [{ field: 'a', editable: true }, { field: 'b', editable: true }],
    rowModelType: 'infinite',
    datasource,
    cacheBlockSize: 10,
    cellSelection: true,
    getRowId: (p) => String(p.data.id),
  });
  const missing: number[] = [];
  m.api.addEventListener('copyIncomplete', (e) => missing.push(e.unloadedRows));
  const edited: number[] = [];
  m.api.addEventListener('cellValueChanged', (e) => edited.push(e.node.rowIndex));
  requested.length = 0;
  return { ...m, requested, missing, edited };
}

describe('rows that have not loaded', () => {
  it('stay blank in copied text, keep their place, and are reported without a request', () => {
    const m = setup();
    m.ctx.range!.addCellRange({ startRowIndex: 0, endRowIndex: 59, colIds: ['a', 'b'] });
    const lines = m.ctx.clipboard.getCopyText().split('\n');
    expect(lines).toHaveLength(60);
    expect(lines[3]).toBe('3\t1');
    expect(lines[59]).toBe('\t');
    expect(m.missing).toEqual([]); // reading the text is not a copy
    m.ctx.clipboard.copy();
    expect(m.missing).toEqual([50]);
    expect(m.requested).toEqual([]);
    m.grid.destroy();
  });

  it('say nothing when every copied row is there', () => {
    const m = setup();
    m.ctx.range!.addCellRange({ startRowIndex: 0, endRowIndex: 2, colIds: ['a'] });
    m.ctx.clipboard.copy();
    expect(m.missing).toEqual([]);
    m.grid.destroy();
  });

  it('are skipped by cut, paste, Delete, and fill', async () => {
    const m = setup();
    const range = { startRowIndex: 8, endRowIndex: 15, colIds: ['a'] };
    m.ctx.range!.addCellRange(range);
    m.ctx.clipboard.cut();
    expect(m.edited).toEqual([8, 9]);
    m.edited.length = 0;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: async () => '7', writeText: async () => {} } });
    m.ctx.clipboard.paste();
    await m.frame();
    expect(m.edited).toEqual([8, 9]);
    m.edited.length = 0;
    m.api.setFocusedCell(8, 'a');
    m.ctx.range!.clearCellSelection();
    m.ctx.range!.addCellRange(range);
    m.key(m.cell(8, 'a'), 'Delete');
    expect(m.edited).toEqual([8, 9]);
    m.edited.length = 0;
    m.ctx.range!.clearCellSelection();
    m.ctx.range!.addCellRange({ ...range, startRowIndex: 7 });
    m.ctx.range!.fill('down');
    expect(m.edited).toEqual([8, 9]);
    expect(m.requested).toEqual([]);
    m.grid.destroy();
  });

  it('cannot be edited', () => {
    const m = setup();
    m.api.startEditingCell({ rowIndex: 55, colId: 'a' });
    expect(m.api.getEditingCells?.() ?? []).toEqual([]);
    m.grid.destroy();
  });
});
