import { createGrid, type CellRendererParams, type GridApi } from '@augrid/core';
import { sites, type Site } from '../data/energy';

export default function (host: HTMLElement): GridApi<Site> {
  return createGrid<Site>(host, {
    rowData: sites,
    getRowId: (p) => p.data.id,
    rowHeight: 32,
    groupDefaultExpanded: -1,
    autoGroupColumnDef: {
      headerName: 'Site',
      width: 180,
      cellRendererParams: { innerRenderer: (p: CellRendererParams<Site>) => (p.node.group ? null : p.data!.name) },
    },
    columnDefs: [
      { field: 'kind', rowGroup: true, hide: true },
      { colId: 'group', headerName: 'One scale per group', field: 'daily', flex: 1, sparkline: { type: 'area', domain: 'group' } },
      { colId: 'shared', headerName: 'One scale for the column', field: 'daily', flex: 1, sparkline: { type: 'area', domain: 'shared' } },
    ],
  });
}
