import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { CellEditRequestEvent, CellEditRejectedEvent, FillEndEvent } from '../types/events.js';
import type { GridOptions, SuppressKeyboardEventParams } from '../types/gridOptions.js';

interface Row { id: string; a: number; b: number; c: number; d: number }
const rows = (n = 6): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: `r${i}`, a: 10 + i, b: 20 + i, c: 30 + i, d: 40 + i }));

let m: ReturnType<typeof mountGrid<Row>>;
const mount = (o: GridOptions<Row> = {}) =>
  (m = mountGrid<Row>({
    columnDefs: (['a', 'b', 'c', 'd'] as const).map((field) => ({ field, editable: true })),
    rowData: rows(),
    getRowId: (p) => p.data.id,
    ...o,
  }));
const input = () => m.host.querySelector<HTMLInputElement>('.au-editor-input');
const message = () => m.host.querySelector<HTMLElement>('.au-editor-message');
const type = (value: string) => {
  input()!.value = value;
  input()!.dispatchEvent(new Event('input', { bubbles: true }));
};
afterEach(() => {
  m.api.destroy();
  m.host.remove();
});

describe('suppressKeyboardEvent', () => {
  it('leaves a key to the app, and gets the focused cell and editor state', () => {
    let preview = true;
    const seen: SuppressKeyboardEventParams<Row>[] = [];
    mount({
      suppressKeyboardEvent: (p) => {
        seen.push(p);
        return preview && p.event.key === 'Enter';
      },
    });
    m.api.setFocusedCell(1, 'b');
    m.paint();
    const outside = vi.fn();
    m.host.addEventListener('keydown', outside);
    const e = m.key(m.cell(1, 'b'), 'Enter');
    expect(m.api.getEditingCells()).toEqual([]);
    expect(outside).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented).toBe(false);
    expect(seen[0]).toMatchObject({ colId: 'b', editing: false });
    expect(seen[0]!.node!.id).toBe('r1');

    preview = false;
    m.key(m.cell(1, 'b'), 'Enter');
    expect(m.api.getEditingCells()).toHaveLength(1);
    m.key(input()!, 'Escape');
    expect(seen.at(-1)).toMatchObject({ colId: 'b', editing: true });
  });

  it('reports null when no cell is focused', () => {
    let p: SuppressKeyboardEventParams<Row> | undefined;
    mount({ suppressKeyboardEvent: (x) => ((p = x), true) });
    m.key(m.ctx.renderer.eRoot, 'ArrowDown');
    expect(p).toMatchObject({ node: null, colId: null, editing: false });
    expect(m.api.getFocusedCell()).toBeNull();
  });
});

describe("undoRedoCellEditing: 'host'", () => {
  it('asks the app and changes nothing', () => {
    const asked: string[] = [];
    mount({
      undoRedoCellEditing: 'host',
      onUndoRequested: () => asked.push('undo'),
      onRedoRequested: () => asked.push('redo'),
    });
    m.api.setFocusedCell(0, 'a');
    m.api.startEditingCell({ rowIndex: 0, colId: 'a' });
    type('99');
    m.api.stopEditing();
    const root = m.ctx.renderer.eRoot;
    m.key(root, 'z', { ctrlKey: true });
    m.key(root, 'y', { ctrlKey: true });
    m.key(root, 'Z', { ctrlKey: true, shiftKey: true });
    m.api.undoCellEditing();
    expect(asked).toEqual(['undo', 'redo', 'redo', 'undo']);
    expect(m.api.getRowNode('r0')!.data!.a).toBe(99);
    expect(m.api.getCurrentUndoSize()).toBe(0);
  });
});

describe('fill down and fill right', () => {
  const range = (r0: number, r1: number, colIds: string[]) =>
    m.api.addCellRange({ startRowIndex: r0, endRowIndex: r1, colIds });

  it('Ctrl+D requests the top row for the rows below, as one batch', () => {
    const asked: CellEditRequestEvent<Row>[] = [];
    const ends: FillEndEvent<Row>[] = [];
    mount({
      cellSelection: true,
      readOnlyEdit: true,
      onCellEditRequest: (e) => asked.push(e),
      onFillEnd: (e) => ends.push(e),
    });
    range(1, 3, ['a', 'b', 'c', 'd']);
    const e = m.key(m.ctx.renderer.eRoot, 'd', { ctrlKey: true });
    expect(e.defaultPrevented).toBe(true);
    expect(asked).toHaveLength(8);
    expect(asked.every((x) => x.source === 'fill' && x.batchId === asked[0]!.batchId)).toBe(true);
    expect(asked.filter((x) => x.colId === 'b').map((x) => [x.node.id, x.newValue])).toEqual([['r2', 21], ['r3', 21]]);
    expect(ends).toHaveLength(1);
    expect(ends[0]).toMatchObject({
      batchId: asked[0]!.batchId,
      initialRange: { startRowIndex: 1, endRowIndex: 1 },
      finalRange: { startRowIndex: 1, endRowIndex: 3 },
    });
    expect(m.api.getRowNode('r2')!.data!.b).toBe(22);

    m.api.fillDown();
    expect(asked.at(-1)!.batchId).not.toBe(asked[0]!.batchId);
  });

  it('Ctrl+R fills to the right, and one undo reverts it', async () => {
    mount({ cellSelection: true, undoRedoCellEditing: true });
    range(0, 1, ['b', 'c', 'd']);
    m.key(m.ctx.renderer.eRoot, 'r', { ctrlKey: true });
    expect(m.api.getRowNode('r1')!.data).toMatchObject({ a: 11, b: 21, c: 21, d: 21 });
    await Promise.resolve();
    expect(m.api.getCurrentUndoSize()).toBe(1);
    m.api.undoCellEditing();
    expect(m.api.getRowNode('r1')!.data).toMatchObject({ c: 31, d: 41 });
  });

  it('copies the neighbor into a range one cell deep', () => {
    mount({ cellSelection: true });
    range(2, 2, ['a', 'b']);
    expect(m.api.fillDown()).toBe(true);
    expect(m.api.getRowNode('r2')!.data).toMatchObject({ a: 11, b: 21 });
    m.api.clearCellSelection();
    range(4, 5, ['c']);
    expect(m.api.fillRight()).toBe(true);
    expect(m.api.getRowNode('r5')!.data!.c).toBe(25);
  });

  it('runs fillOperation', () => {
    mount({ cellSelection: true, fillOperation: (p) => (p.initialValues[0] as number) * 10 + p.fillIndex });
    range(0, 2, ['a']);
    m.api.fillDown();
    expect([1, 2].map((i) => m.api.getRowNode(`r${i}`)!.data!.a)).toEqual([100, 101]);
  });

  it('leaves the browser its shortcuts when there is nothing to fill', () => {
    mount({ cellSelection: true, columnDefs: [{ field: 'a' }, { field: 'b' }] });
    range(0, 2, ['a', 'b']);
    const root = m.ctx.renderer.eRoot;
    expect(m.key(root, 'r', { ctrlKey: true }).defaultPrevented).toBe(false);
    m.api.updateGridOptions({ defaultColDef: { editable: true } });
    expect(m.key(root, 'R', { ctrlKey: true, shiftKey: true }).defaultPrevented).toBe(false);
    expect(m.api.getRowNode('r0')!.data!.b).toBe(20);
    m.api.clearCellSelection();
    range(0, 0, ['a', 'b']);
    expect(m.api.fillDown()).toBe(false); // no row above
  });
});

describe('batchId', () => {
  it('is shared by one delete and differs between edits', () => {
    const ids: (number | undefined)[] = [];
    mount({ cellSelection: true, onCellValueChanged: (e) => ids.push(e.batchId) });
    m.api.setFocusedCell(0, 'a');
    m.api.addCellRange({ startRowIndex: 0, endRowIndex: 1, colIds: ['a', 'b'] });
    m.key(m.ctx.renderer.eRoot, 'Delete');
    expect(new Set(ids).size).toBe(1);
    expect(ids).toHaveLength(4);
    m.api.startEditingCell({ rowIndex: 0, colId: 'c' });
    type('1');
    m.api.stopEditing();
    expect(ids[4]).not.toBe(ids[0]);
    m.api.getRowNode('r0')!.setDataValue('c', 5);
    expect(ids[5]).toBeUndefined();
  });
});

describe('validateEdit verdicts', () => {
  const warnOver = (max: number) =>
    vi.fn((p: { newValue: unknown }) =>
      (p.newValue as number) > max ? { level: 'warn' as const, message: `Over ${max}` } : null,
    );
  const open = (row: number, colId: string, value: string) => {
    m.api.setFocusedCell(row, colId);
    m.api.startEditingCell({ rowIndex: row, colId });
    type(value);
  };

  it('warn holds the editor, and Enter again commits once without asking again', () => {
    const asked: CellEditRequestEvent<Row>[] = [];
    const validateEdit = warnOver(900);
    mount({ readOnlyEdit: true, validateEdit, onCellEditRequest: (e) => asked.push(e) });
    open(0, 'a', '9000');
    m.key(input()!, 'Enter');
    expect(m.api.getEditingCells()).toHaveLength(1);
    expect(m.api.getFocusedCell()).toMatchObject({ rowIndex: 0, colId: 'a' });
    expect(message()!.textContent).toBe('Over 900');
    expect(message()!.className).toContain('au-editor-message-warn');
    expect(asked).toHaveLength(0);

    m.key(input()!, 'Enter');
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ newValue: 9000, confirmedWarning: true, warning: 'Over 900' });
    expect(validateEdit).toHaveBeenCalledTimes(1);
    expect(message()).toBeNull();
    expect(m.host.querySelector('.au-editor-warn')).toBeNull();
    expect(m.api.getFocusedCell()).toMatchObject({ rowIndex: 1 });
  });

  it('checks a changed value again', () => {
    const asked: CellEditRequestEvent<Row>[] = [];
    const validateEdit = warnOver(900);
    mount({ readOnlyEdit: true, validateEdit, onCellEditRequest: (e) => asked.push(e) });
    open(0, 'a', '9000');
    m.key(input()!, 'Enter');
    type('9500');
    expect(message()).toBeNull();
    m.key(input()!, 'Enter');
    expect(m.api.getEditingCells()).toHaveLength(1);
    expect(validateEdit).toHaveBeenCalledTimes(2);
    type('800');
    m.key(input()!, 'Tab');
    expect(asked).toHaveLength(1);
    expect(asked[0]!.confirmedWarning).toBeUndefined();
    expect(asked[0]!.warning).toBeUndefined();
  });

  it('a click elsewhere never confirms a warning', () => {
    const changed = vi.fn();
    mount({ validateEdit: warnOver(900), onCellValueChanged: changed });
    open(0, 'a', '9000');
    m.click(m.cell(2, 'c'));
    m.click(m.cell(2, 'c'));
    m.cell(2, 'c').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(m.api.getEditingCells()).toEqual([{ rowIndex: 0, colId: 'a', rowPinned: null }]);
    expect(m.api.getFocusedCell()).toMatchObject({ rowIndex: 0, colId: 'a' });
    expect(changed).not.toHaveBeenCalled();
    m.key(input()!, 'Escape');
    expect(message()).toBeNull();
    expect(m.api.getRowNode('r0')!.data!.a).toBe(10);
  });

  it('stop holds until the value changes; a string still closes the editor', () => {
    const rejected: CellEditRejectedEvent<Row>[] = [];
    mount({
      validateEdit: ({ newValue, colId }) =>
        (newValue as number) < 0 ? (colId === 'a' ? { level: 'stop', message: 'Negative' } : 'Negative') : null,
      onCellEditRejected: (e) => rejected.push(e),
    });
    open(0, 'a', '-1');
    m.key(input()!, 'Enter');
    m.key(input()!, 'Enter');
    expect(m.api.getEditingCells()).toHaveLength(1);
    expect(message()!.className).toContain('au-editor-message-stop');
    expect(input()!.getAttribute('aria-invalid')).toBe('true');
    expect(rejected[0]).toMatchObject({ level: 'stop', error: 'Negative', newValue: -1 });
    type('5');
    expect(input()!.hasAttribute('aria-invalid')).toBe(false);
    m.key(input()!, 'Enter');
    expect(m.api.getRowNode('r0')!.data!.a).toBe(5);

    rejected.length = 0;
    open(0, 'b', '-1');
    m.key(input()!, 'Enter');
    expect(m.api.getEditingCells()).toEqual([]);
    expect(rejected).toHaveLength(1);
  });

  it('applies a warned fill with the message, and refuses a stopped one', () => {
    const changes: CellEditRequestEvent<Row>[] = [];
    const rejected = vi.fn();
    let level: 'warn' | 'stop' = 'warn';
    mount({
      cellSelection: true,
      validateEdit: () => ({ level, message: 'Hm' }),
      onCellValueChanged: (e) => changes.push(e),
      onCellEditRejected: rejected,
    });
    m.api.addCellRange({ startRowIndex: 0, endRowIndex: 1, colIds: ['a'] });
    m.api.fillDown();
    expect(changes[0]).toMatchObject({ newValue: 10, warning: 'Hm' });
    expect(changes[0]!.confirmedWarning).toBeUndefined();
    level = 'stop';
    m.api.fillRight(); // one column wide with nothing to its left
    m.api.addCellRange({ startRowIndex: 0, endRowIndex: 1, colIds: ['a', 'b'] });
    m.api.fillRight();
    expect(rejected).toHaveBeenCalledTimes(2);
  });

  it('rejects an unconfirmed warning when the row goes away', () => {
    const rejected: CellEditRejectedEvent<Row>[] = [];
    const changed = vi.fn();
    mount({ validateEdit: warnOver(900), onCellEditRejected: (e) => rejected.push(e), onCellValueChanged: changed });
    open(0, 'a', '9000');
    m.key(input()!, 'Enter');
    m.api.applyTransaction({ remove: [{ id: 'r0' } as Row] });
    m.paint();
    expect(m.api.getEditingCells()).toEqual([]);
    expect(message()).toBeNull();
    expect(changed).not.toHaveBeenCalled();
    expect(rejected[0]).toMatchObject({ level: 'warn', newValue: 9000 });
  });

  it('asks about each editor of a full row in turn', () => {
    const changed: CellEditRequestEvent<Row>[] = [];
    mount({ editType: 'fullRow', validateEdit: warnOver(900), onCellValueChanged: (e) => changed.push(e) });
    m.api.setFocusedCell(0, 'a');
    m.api.startEditingCell({ rowIndex: 0, colId: 'a' });
    const inputs = m.host.querySelectorAll<HTMLInputElement>('.au-editor-input');
    inputs[0]!.value = '9000';
    inputs[1]!.value = '9001';
    m.key(inputs[0]!, 'Enter');
    m.key(inputs[0]!, 'Enter');
    expect(changed).toHaveLength(0);
    m.key(inputs[1]!, 'Enter');
    expect(changed.map((e) => [e.colId, e.newValue, e.confirmedWarning])).toEqual([
      ['a', 9000, true],
      ['b', 9001, true],
    ]);
    expect(changed[0]!.batchId).toBe(changed[1]!.batchId);
  });
});
