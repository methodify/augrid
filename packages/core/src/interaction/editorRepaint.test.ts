import { afterEach, describe, expect, it } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';

interface Row { id: string; qty: number }
let m: ReturnType<typeof mountGrid<Row>>;
afterEach(() => {
  m.api.destroy();
  m.host.remove();
});

describe('repainting a cell that is being edited', () => {
  const open = (): HTMLInputElement => {
    m = mountGrid<Row>({
      columnDefs: [{ field: 'qty', editable: true }],
      rowData: [{ id: 'a', qty: 1 }, { id: 'b', qty: 2 }],
      getRowId: (p) => p.data.id,
      readOnlyEdit: true,
    });
    m.api.startEditingCell({ rowIndex: 0, colId: 'qty' });
    const input = m.cell(0, 'qty').querySelector('input')!;
    input.value = '1234';
    input.setSelectionRange(1, 3);
    expect(document.activeElement).toBe(input);
    return input;
  };

  it.each([
    ['a pending value', () => m.api.setPendingValues([{ rowId: 'a', colId: 'qty', value: 9, from: 1 }])],
    ['a forced refresh', () => m.api.refreshCells({ force: true })],
  ])('%s leaves the editor, its text, caret, and focus alone', (_name, repaint) => {
    const input = open();
    repaint();
    m.paint();
    expect(m.cell(0, 'qty').querySelector('input')).toBe(input);
    expect(document.activeElement).toBe(input);
    expect([input.value, input.selectionStart, input.selectionEnd]).toEqual(['1234', 1, 3]);
  });

  it('shows the pending value once the editor closes', () => {
    open();
    m.api.setPendingValues([{ rowId: 'a', colId: 'qty', value: 9, from: 1 }]);
    m.paint();
    m.api.stopEditing(true);
    m.paint();
    expect(m.cell(0, 'qty').querySelector('input')).toBeNull();
    expect(m.text(0, 'qty')).toBe('9');
  });
});
