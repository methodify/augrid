import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import { insertArray } from '../utils/general.js';

interface Row { id: string; v: number }
const columnDefs = [{ field: 'id' }, { field: 'v' }];
const getRowId = (p: { data: Row }) => p.data.id;

describe('one row per id', () => {
  const warn = vi.spyOn(console, 'warn');
  beforeEach(() => void warn.mockReset());
  afterEach(() => (document.body.textContent = ''));
  const twins: Row[] = [{ id: 'a', v: 1 }, { id: 'b', v: 2 }, { id: 'a', v: 3 }];

  const shown = (api: ReturnType<typeof mountGrid<Row>>['api']) =>
    Array.from({ length: api.getDisplayedRowCount() }, (_, i) => api.getDisplayedRowAtIndex(i)!.data);
  const merged = [{ id: 'a', v: 3 }, { id: 'b', v: 2 }];

  it('on a first load', () => {
    const { api } = mountGrid<Row>({ columnDefs, getRowId, rowData: twins });
    expect(shown(api)).toEqual(merged);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain("'a'");
  });

  it('when rowData is replaced, said once per grid', () => {
    const { api } = mountGrid<Row>({ columnDefs, getRowId, rowData: [{ id: 'a', v: 0 }] });
    api.setGridOption('rowData', twins);
    api.setGridOption('rowData', [...twins]);
    expect(shown(api)).toEqual(merged);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('in a transaction, where adding a known id is an update and not a mistake', () => {
    const { api } = mountGrid<Row>({ columnDefs, getRowId, rowData: [{ id: 'b', v: 0 }] });
    api.applyTransaction({ add: [{ id: 'b', v: 2 }] });
    expect(warn).not.toHaveBeenCalled();
    api.applyTransaction({ add: [{ id: 'c', v: 1 }, { id: 'c', v: 2 }] });
    expect(shown(api)).toEqual([{ id: 'b', v: 2 }, { id: 'c', v: 2 }]);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('very large transactions', () => {
  it('add 200,000 rows, in the middle or queued', () => {
    const rows = (prefix: string): Row[] => Array.from({ length: 200_000 }, (_, v) => ({ id: prefix + v, v }));
    const { api } = mountGrid<Row>({ columnDefs, getRowId, rowData: [{ id: 'first', v: 0 }, { id: 'last', v: 0 }] });
    api.applyTransaction({ add: rows('a'), addIndex: 1 });
    expect(api.getDisplayedRowAtIndex(200_001)!.id).toBe('last');
    const done = vi.fn();
    api.applyTransactionAsync({ add: rows('b') }, done);
    api.flushAsyncTransactions();
    expect(done).toHaveBeenCalledTimes(1);
    expect(api.getDisplayedRowCount()).toBe(400_002);
  });

  it('insertArray puts items where splice would', () => {
    for (const at of [undefined, -1, 0, 1, 3, 9]) {
      const a = [1, 2, 3];
      insertArray(a, [8, 9], at);
      const b = [1, 2, 3];
      b.splice(at == null || at < 0 ? 3 : at, 0, 8, 9);
      expect(a).toEqual(b);
    }
  });
});

describe('an equal date', () => {
  it('is no change, but is still a request with readOnlyEdit', () => {
    for (const readOnlyEdit of [false, true]) {
      const changed = vi.fn();
      const asked = vi.fn();
      const { api } = mountGrid<{ d: Date }>({
        columnDefs: [{ field: 'd', editable: true }],
        rowData: [{ d: new Date(5) }],
        readOnlyEdit,
        undoRedoCellEditing: true,
        onCellValueChanged: changed,
        onCellEditRequest: asked,
      });
      const node = api.getDisplayedRowAtIndex(0)!;
      node.setDataValue('d', new Date(5));
      expect(changed).not.toHaveBeenCalled();
      expect(asked).toHaveBeenCalledTimes(readOnlyEdit ? 1 : 0);
      node.setDataValue('d', new Date(6));
      expect(changed).toHaveBeenCalledTimes(readOnlyEdit ? 0 : 1);
    }
  });
});
