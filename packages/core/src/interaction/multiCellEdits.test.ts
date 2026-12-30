// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ClipboardService } from './clipboardService.js';
import { mountGrid } from '../test/mountGrid.js';
import type { GridOptions } from '../types/gridOptions.js';

interface Row {
  id: string;
  v: number | null;
  w: number;
}

const over = (filter: number) => ({
  v: { filterType: 'number' as const, conditions: [{ type: 'greaterThan' as const, filter }] },
});

/** Rows r0..r9, where v runs from 10 to 100. */
function setup(options: Partial<GridOptions<Row>> = {}) {
  const m = mountGrid<Row>({
    getRowId: ({ data }) => data.id,
    rowData: Array.from({ length: 10 }, (_, i) => ({ id: `r${i}`, v: (i + 1) * 10, w: i })),
    columnDefs: [
      { field: 'id' },
      { field: 'v', editable: true, filter: 'number', cellDataType: 'number' },
      { field: 'w', editable: true, cellDataType: 'number' },
    ],
    cellSelection: true,
    undoRedoCellEditing: true,
    ...options,
  });
  const select = (from: number, to: number, colIds = ['v']): void => {
    m.api.setFocusedCell(from, colIds[0]);
    m.api.clearCellSelection();
    m.api.addCellRange({ startRowIndex: from, endRowIndex: to, colIds });
  };
  const values = (): (number | null)[] =>
    Array.from({ length: 10 }, (_, i) => m.api.getRowNode(`r${i}`)!.data!.v);
  const paste = (text: string): Promise<void> => {
    vi.stubGlobal('navigator', { clipboard: { readText: () => Promise.resolve(text) } });
    return (m.ctx.clipboard as ClipboardService<Row>).pasteAsync();
  };
  const press = (key: string, init?: KeyboardEventInit) => m.key(m.host.querySelector('.au-root')!, key, init);
  return { ...m, select, values, paste, press };
}

afterEach(() => vi.unstubAllGlobals());

describe('edits of several cells while the column is sorted or filtered', () => {
  it('Delete clears the selected rows under a filter that the cleared cells fail', () => {
    const m = setup();
    m.api.setFilterModel(over(15));
    m.select(0, 3);
    m.press('Delete');
    expect(m.values()).toEqual([10, null, null, null, null, 60, 70, 80, 90, 100]);
    expect(m.api.getDisplayedRowCount()).toBe(5);
  });

  it('paste writes to the rows shown when it started, then sorts', async () => {
    const m = setup();
    m.api.applyColumnState({ state: [{ colId: 'v', sort: 'asc' }] });
    m.select(0, 0);
    await m.paste('500\n400\n300');
    expect(m.values()).toEqual([500, 400, 300, 40, 50, 60, 70, 80, 90, 100]);
    expect(m.api.getDisplayedRowAtIndex(9)!.data!.id).toBe('r0');
  });

  it('fill down writes to the selected rows', () => {
    const m = setup();
    m.api.applyColumnState({ state: [{ colId: 'v', sort: 'desc' }] });
    m.api.setFilterModel(over(35));
    m.api.getRowNode('r9')!.setDataValue('v', 36); // now the last row of 7
    m.select(0, 2);
    m.api.fillDown();
    expect(m.values()).toEqual([10, 20, 30, 40, 50, 60, 90, 90, 90, 36]);
  });

  it('a transaction applied by a listener does not move the rows mid-paste', async () => {
    const m = setup({ readOnlyEdit: true });
    m.api.applyColumnState({ state: [{ colId: 'v', sort: 'asc' }] });
    const shown: number[] = [];
    m.api.addEventListener('rowDataUpdated', () => shown.push(m.api.getDisplayedRowAtIndex(9)!.data!.v!));
    m.api.addEventListener('cellEditRequest', (e) => {
      m.api.applyTransaction({ update: [{ ...e.data!, v: e.newValue as number }] });
    });
    m.select(0, 0);
    await m.paste('500\n400\n300');
    expect(m.values().slice(0, 4)).toEqual([500, 400, 300, 40]);
    // The event promises rows that are up to date.
    expect(shown).toEqual([500, 500, 500]);
  });

  it('refreshes once per action, and still reports every cell', async () => {
    const m = setup();
    const updated = vi.fn();
    const changed = vi.fn();
    m.api.addEventListener('modelUpdated', updated);
    m.api.addEventListener('cellValueChanged', changed);
    const before = m.values();
    const counts = (): number[] => {
      const n = [updated.mock.calls.length, changed.mock.calls.length];
      updated.mockClear();
      changed.mockClear();
      return n;
    };
    m.select(0, 0);
    await m.paste('1\n2\n3\n4');
    expect(counts()).toEqual([1, 4]);
    m.api.undoCellEditing();
    expect(counts()).toEqual([1, 4]);
    expect(m.values()).toEqual(before);
    m.api.redoCellEditing();
    expect(counts()).toEqual([1, 4]);
    expect(m.values().slice(0, 4)).toEqual([1, 2, 3, 4]);
  });

  it('refreshes when a listener throws part way', () => {
    const m = setup();
    m.api.applyColumnState({ state: [{ colId: 'v', sort: 'asc' }] });
    expect(() =>
      m.ctx.editing.batch(() => {
        m.api.getRowNode('r0')!.setDataValue('v', 999);
        throw new Error('stop');
      }),
    ).toThrow('stop');
    expect(m.api.getDisplayedRowAtIndex(9)!.data!.id).toBe('r0');
    m.api.applyColumnState({ state: [{ colId: 'v', sort: 'desc' }] });
    expect(m.api.getDisplayedRowAtIndex(0)!.data!.id).toBe('r0');
  });
});
