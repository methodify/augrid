import { createGrid, type ColDef, type GridApi } from '@augrid/core';
import { makeDepartments, WEEKS, type Department } from '../data/crew';

export default function (host: HTMLElement): GridApi<Department> {
  host.innerHTML = `
    <div class="example-bar">
      <button type="button" data-do="copy">Copy with headers</button>
      <button type="button" data-do="paste">Paste into the grid</button>
      <button type="button" data-do="undo">Undo</button>
      <output>Lead is read-only. Hours are editable.</output>
    </div>
    <div style="flex: 1; min-height: 0"></div>
    <label style="padding-top: 8px">A place to paste, and some text to copy
      <textarea rows="3" spellcheck="false" style="display: block; box-sizing: border-box; width: 100%; font: 13px/1.4 monospace"></textarea>
    </label>`;
  const say = (text: string) => { host.querySelector('output')!.textContent = text; };
  host.querySelector('textarea')!.value = '1,040.5\t12\t14\n30\t12\t14';

  let pasted = 0;
  const api = createGrid<Department>(host.children[1] as HTMLElement, {
    rowData: makeDepartments(),
    getRowId: (p) => p.data.id,
    suppressHeaderMenuButton: true,
    columnDefs: [
      { field: 'department', pinned: 'left', width: 160 },
      { field: 'lead', width: 150 },
      ...WEEKS.map((week, i): ColDef<Department> => ({
        field: week,
        headerName: `Week ${i + 1}`,
        width: 90,
        editable: true,
        // Runs for typing and for paste, so "1,040.5" becomes a number either way.
        valueParser: (p) => {
          const text = String(p.newValue ?? '').replace(/[,\s]/g, '');
          return text === '' ? null : Number.isNaN(Number(text)) ? p.oldValue : Number(text);
        },
      })),
    ],
    cellSelection: true,
    undoRedoCellEditing: true,
    enableCellChangeFlash: true,
    onPasteStart: () => { pasted = 0; },
    onCellValueChanged: (e) => { if (e.source === 'paste') pasted++; },
    onPasteEnd: () => say(`Paste changed ${pasted} cells.`),
  });

  host.querySelector('[data-do=copy]')!.addEventListener('click', () => {
    api.copyToClipboard({ includeHeaders: true });
    say('Copied. Paste it into a spreadsheet, or into the box below.');
  });
  host.querySelector('[data-do=paste]')!.addEventListener('click', () => api.pasteFromClipboard());
  host.querySelector('[data-do=undo]')!.addEventListener('click', () => api.undoCellEditing());

  api.addCellRange({ startRowIndex: 1, endRowIndex: 3, colIds: ['lead', 'w1', 'w2'] });
  return api;
}
