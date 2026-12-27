import { createGrid, type GridApi } from '@augrid/core';
import { reservoirs, type Reservoir } from '../data/reservoirs';

export default function (host: HTMLElement): GridApi<Reservoir> {
  return createGrid<Reservoir>(host, {
    rowData: reservoirs,
    columnDefs: [
      { field: 'name', headerName: 'flex: 2', flex: 2, minWidth: 110 },
      { field: 'river', headerName: 'flex: 1', flex: 1, minWidth: 80 },
      { field: 'capacity', headerName: 'width: 150', width: 150 },
    ],
  });
}
