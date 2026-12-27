import { createGrid, type GridApi } from '@augrid/core';
import { formatDay, makeShifts, ROLES, type Shift } from '../data/crew';

export default function (host: HTMLElement): GridApi<Shift> {
  host.innerHTML = `
    <div class="example-bar">
      <label><input type="checkbox"> Edit the whole row at once</label>
      <output>Hours are locked once a shift is confirmed.</output>
    </div>
    <div style="flex: 1; min-height: 0"></div>`;

  const api = createGrid<Shift>(host.lastElementChild as HTMLElement, {
    rowData: makeShifts(),
    getRowId: (p) => p.data.id,
    suppressHeaderMenuButton: true,
    columnDefs: [
      { field: 'person', width: 160, editable: true }, // text
      { field: 'role', width: 130, editable: true, cellEditor: 'select', cellEditorParams: { values: ROLES } },
      { field: 'day', width: 135, editable: true, valueFormatter: (p) => formatDay(p.value) }, // date
      {
        field: 'hours', // number
        width: 80,
        editable: (p) => !p.data?.confirmed,
        cellStyle: (p) => ({ opacity: p.data?.confirmed ? '0.5' : '' }),
      },
      { field: 'confirmed', width: 105, editable: true, valueFormatter: (p) => (p.value ? 'Yes' : 'No') }, // checkbox
      { field: 'notes', width: 145, editable: true, cellEditor: 'largeText' },
    ],
    onCellValueChanged: (e) => {
      host.querySelector('output')!.textContent = `${e.data!.person}: ${e.column.getHeaderName()} changed`;
      if (e.colId === 'confirmed') e.api.refreshCells({ rowNodes: [e.node], colIds: ['hours'] });
    },
  });

  const fullRow = host.querySelector('input')!;
  fullRow.addEventListener('change', () => api.setGridOption('editType', fullRow.checked ? 'fullRow' : undefined));
  return api;
}
