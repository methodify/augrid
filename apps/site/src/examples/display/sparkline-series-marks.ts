import { createGrid, type GridApi } from '@augrid/core';
import { sites, type Site } from '../data/energy';

export default function (host: HTMLElement): GridApi<Site> {
  return createGrid<Site>(host, {
    rowData: sites.slice(0, 5),
    getRowId: (p) => p.data.id,
    rowHeight: 40,
    columnDefs: [
      { field: 'name', headerName: 'Site', width: 120 },
      { colId: 'line', headerName: 'line', field: 'daily', flex: 1, minWidth: 115, sparkline: { type: 'line' } },
      { colId: 'area', headerName: 'area', field: 'daily', flex: 1, minWidth: 115, sparkline: { type: 'area' } },
      { colId: 'column', headerName: 'column', field: 'miss', flex: 1, minWidth: 115, sparkline: { type: 'column' } },
      { colId: 'winLoss', headerName: 'winLoss', field: 'miss', flex: 1, minWidth: 115, sparkline: { type: 'winLoss' } },
      { colId: 'band', headerName: 'band', field: 'forecast', flex: 1, minWidth: 115, sparkline: { type: 'band' } },
    ],
  });
}
