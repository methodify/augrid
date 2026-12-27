import { createGrid, type GridApi } from '@augrid/core';
import { reservoirs, type Reservoir } from '../data/reservoirs';

export default function (host: HTMLElement): GridApi<Reservoir> {
  return createGrid<Reservoir>(host, {
    rowData: reservoirs,
    getRowId: (p) => p.data.id,
    // Every column starts from these settings.
    defaultColDef: { width: 130 },
    // Named settings that a column can opt in to.
    columnTypes: {
      volume: { cellDataType: 'number', valueFormatter: (p) => `${p.value} GL` },
    },
    columnDefs: [
      { field: 'name', headerName: 'Reservoir', width: 150 },
      { field: 'dam.type', headerName: 'Dam' },
      { field: 'dam.height', headerName: 'Height (m)' },
      { field: 'capacity', type: 'volume' },
      { field: 'stored', type: 'volume' },
      {
        colId: 'percentFull',
        headerName: 'Full',
        width: 100,
        cellDataType: 'number',
        valueGetter: (p) => (p.data ? p.data.stored / p.data.capacity : null),
        valueFormatter: (p) => (p.value == null ? '' : `${Math.round(Number(p.value) * 100)}%`),
      },
    ],
  });
}
