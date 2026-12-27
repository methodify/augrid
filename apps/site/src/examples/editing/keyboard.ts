import { createGrid, type GridApi } from '@augrid/core';
import { formatDay, makeShifts, ROLES, type Shift } from '../data/crew';

export default function (host: HTMLElement): GridApi<Shift> {
  host.innerHTML = `
    <div class="example-bar">
      <label><input type="checkbox" checked> Tab skips read-only columns</label>
      <output>Click a cell, then use the keyboard.</output>
    </div>
    <div style="flex: 1; min-height: 0"></div>`;
  const skip = host.querySelector('input')!;
  const gridEl = host.lastElementChild as HTMLElement;
  const editable = ['role', 'hours', 'notes'];

  const api: GridApi<Shift> = createGrid<Shift>(gridEl, {
    rowData: makeShifts(),
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'person', width: 180 },
      { field: 'role', width: 150, editable: true, cellEditor: 'select', cellEditorParams: { values: ROLES } },
      { field: 'day', width: 130, valueFormatter: (p) => formatDay(p.value) },
      { field: 'hours', width: 90, editable: true },
      { field: 'notes', width: 220, editable: true },
    ],
    cellSelection: true,
    undoRedoCellEditing: true,
    tabToNextCell: ({ backwards, previousCellPosition: from, nextCellPosition: next }) => {
      if (!skip.checked || !next) return next;
      const order = api.getDisplayedColumns().map((c) => c.getColId());
      const step = backwards ? -1 : 1;
      let row = from.rowIndex;
      let i = order.indexOf(from.colId) + step;
      while (!editable.includes(order[i] ?? '')) {
        if (i < 0 || i >= order.length) {
          row += step;
          i = backwards ? order.length : -1;
          if (row < 0 || row >= api.getDisplayedRowCount()) return null; // leave the grid
        }
        i += step;
      }
      return { rowIndex: row, colId: order[i]!, rowPinned: null };
    },
  });

  // Capture phase: read the key before the grid acts on it.
  gridEl.addEventListener('keydown', (e) => {
    const keys = [e.ctrlKey && 'Ctrl', e.metaKey && 'Cmd', e.shiftKey && 'Shift', e.key === ' ' ? 'Space' : e.key];
    requestAnimationFrame(() => {
      const cell = api.getFocusedCell();
      const where = cell ? `row ${cell.rowIndex + 1}, ${api.getColumn(cell.colId)!.getHeaderName()}` : 'no cell';
      host.querySelector('output')!.textContent = `${keys.filter(Boolean).join('+')}: ${where}${api.getEditingCells().length ? ', editing' : ''}`;
    });
  }, true);
  return api;
}
