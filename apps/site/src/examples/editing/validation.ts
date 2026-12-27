import { createGrid, type ColDef, type GridApi } from '@augrid/core';
import { makeDepartments, WEEKS, type Department } from '../data/crew';

export default function (host: HTMLElement): GridApi<Department> {
  host.innerHTML = `
    <div class="example-bar">
      <button type="button" data-do="undo">Undo</button>
      <button type="button" data-do="redo">Redo</button>
      <output role="status">A department can plan 0 to 60 hours a week, and more than 45 needs a second look.</output>
    </div>
    <div style="flex: 1; min-height: 0"></div>`;
  const undo = host.querySelector<HTMLButtonElement>('[data-do=undo]')!;
  const redo = host.querySelector<HTMLButtonElement>('[data-do=redo]')!;
  const say = (text: string) => { host.querySelector('output')!.textContent = text; };

  const api = createGrid<Department>(host.lastElementChild as HTMLElement, {
    rowData: makeDepartments(),
    getRowId: (p) => p.data.id,
    suppressHeaderMenuButton: true,
    columnDefs: [
      { field: 'department', pinned: 'left', width: 160 },
      ...WEEKS.map((week, i): ColDef<Department> => ({ field: week, headerName: `Week ${i + 1}`, width: 90, editable: true })),
    ],
    cellSelection: { handle: true },
    undoRedoCellEditing: true,
    validateEdit: ({ newValue }) => {
      if (newValue === null) return null; // cleared
      if (typeof newValue !== 'number') return { level: 'stop', message: `"${newValue}" is not a number.` };
      if (newValue < 0 || newValue > 60) return { level: 'stop', message: `${newValue} is outside 0 to 60 hours.` };
      if (newValue > 45) return { level: 'warn', message: `${newValue} hours means overtime. Press Enter again to keep it.` };
      return null;
    },
    onCellEditRejected: (e) => say(`${e.data!.department}, ${e.column.getHeaderName()}: ${e.error}`),
    onCellValueChanged: (e) => {
      say(`${e.data!.department}, ${e.column.getHeaderName()}: ${e.oldValue ?? 'empty'} → ${e.newValue ?? 'empty'} (${e.source}${e.confirmedWarning ? ', confirmed' : ''})`);
      setTimeout(showSteps); // the change joins the undo list right after this event
    },
  });

  function showSteps() {
    undo.textContent = `Undo (${api.getCurrentUndoSize()})`;
    redo.textContent = `Redo (${api.getCurrentRedoSize()})`;
    undo.disabled = api.getCurrentUndoSize() === 0;
    redo.disabled = api.getCurrentRedoSize() === 0;
  }
  undo.addEventListener('click', () => api.undoCellEditing());
  redo.addEventListener('click', () => api.redoCellEditing());
  showSteps();
  return api;
}
