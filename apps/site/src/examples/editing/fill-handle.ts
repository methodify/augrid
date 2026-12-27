import { createGrid, type ColDef, type FillOperationParams, type GridApi } from '@augrid/core';
import { makeDepartments, WEEKS, type Department } from '../data/crew';

type FillMode = 'series' | 'copy' | 'gaps';

export default function (host: HTMLElement): GridApi<Department> {
  host.innerHTML = `
    <div class="example-bar">
      <label>When filling
        <select>
          <option value="series">continue the series (default)</option>
          <option value="copy">always copy</option>
          <option value="gaps">only fill empty cells</option>
        </select>
      </label>
      <button type="button">Undo</button>
    </div>
    <div style="flex: 1; min-height: 0"></div>`;
  const mode = host.querySelector('select')!;

  const fillOperation = (p: FillOperationParams<Department>): unknown => {
    switch (mode.value as FillMode) {
      case 'copy':
        return p.initialValues[p.fillIndex % p.initialValues.length];
      case 'gaps':
        return p.currentValue ?? undefined; // undefined: use the default for this cell
      default:
        return undefined;
    }
  };

  const rowData = makeDepartments();
  for (const week of ['w4', 'w5', 'w7'] as const) rowData[2]![week] = null;
  Object.assign(rowData[2]!, { w1: 20, w2: 24 });

  const api = createGrid<Department>(host.lastElementChild as HTMLElement, {
    rowData,
    getRowId: (p) => p.data.id,
    suppressHeaderMenuButton: true,
    columnDefs: [
      { field: 'department', pinned: 'left', width: 160 },
      ...WEEKS.map((week, i): ColDef<Department> => ({ field: week, headerName: `Week ${i + 1}`, width: 90, editable: true })),
    ],
    cellSelection: { handle: true },
    fillOperation,
    undoRedoCellEditing: true,
    enableCellChangeFlash: true,
  });

  host.querySelector('button')!.addEventListener('click', () => api.undoCellEditing());
  api.addCellRange({ startRowIndex: 2, endRowIndex: 2, colIds: ['w1', 'w2'] });
  return api;
}
