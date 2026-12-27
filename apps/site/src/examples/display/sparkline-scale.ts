import { createGrid, type GridApi } from '@augrid/core';
import { sites, type Site } from '../data/energy';

export default function (host: HTMLElement): GridApi<Site> {
  return createGrid<Site>(host, {
    rowData: sites,
    getRowId: (p) => p.data.id,
    rowHeight: 38,
    columnDefs: [
      { field: 'name', headerName: 'Site', width: 130 },
      // The same numbers in both columns. Only the scale differs.
      { colId: 'shape', headerName: 'Own scale: shape', field: 'daily', flex: 1, sparkline: { type: 'area', domain: 'auto' } },
      { colId: 'size', headerName: 'Shared scale: size', field: 'daily', flex: 1, sparkline: { type: 'area', domain: 'shared' } },
    ],
  });
}
