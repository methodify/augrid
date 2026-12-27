import { createGrid, type GridApi } from '@augrid/core';
import { stations, type Station } from '../data/stations';

export default function (host: HTMLElement): GridApi<Station> {
  return createGrid<Station>(host, {
    rowData: stations,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'district', rowGroup: true },
      { field: 'power', pivot: true },
      { field: 'trips', aggFunc: 'sum' },
      { field: 'docks' },
      { field: 'fees', valueFormatter: (p) => Number(p.value ?? 0).toFixed(2) },
      { field: 'status' },
      { field: 'steward' },
    ],
    defaultColDef: { width: 130, filter: true },
    autoGroupColumnDef: { headerName: 'District', width: 160 },
    pivotMode: true,
    sideBar: { defaultOpen: 'columns' },
  });
}
