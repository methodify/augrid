import { createGrid, type ColDef, type GridApi } from '@augrid/core';
import { makeDepartments, WEEKS, type Department } from '../data/crew';

export default function (host: HTMLElement): GridApi<Department> {
  const api = createGrid<Department>(host, {
    rowData: makeDepartments(),
    getRowId: (p) => p.data.id,
    suppressHeaderMenuButton: true,
    columnDefs: [
      { field: 'department', pinned: 'left', width: 160 },
      ...WEEKS.map((week, i): ColDef<Department> => ({ field: week, headerName: `Week ${i + 1}`, width: 90, editable: true })),
    ],
    cellSelection: { handle: true },
    statusBar: { aggregates: ['sum', 'avg', 'min', 'max', 'count'] },
    undoRedoCellEditing: true,
  });

  api.addCellRange({ startRowIndex: 1, endRowIndex: 3, colIds: ['w1', 'w2'] });
  api.addCellRange({ startRowIndex: 5, endRowIndex: 7, colIds: ['w3', 'w4', 'w5'] });
  return api;
}
