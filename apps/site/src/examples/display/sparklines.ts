import { createGrid, type GridApi } from '@augrid/core';
import { sites, type Site } from '../data/energy';

export default function (host: HTMLElement): GridApi<Site> {
  return createGrid<Site>(host, {
    rowData: sites,
    getRowId: (p) => p.data.id,
    rowHeight: 38,
    suppressHeaderMenuButton: true,
    columnDefs: [
      { field: 'name', headerName: 'Site', pinned: 'left', width: 112 },
      {
        field: 'daily',
        headerName: 'MWh a day, 30 days',
        width: 180,
        sparkline: { type: 'line', markers: { min: true, max: true, last: true }, showValue: 'last', valueWidth: 36 },
      },
      { field: 'miss', headerName: 'Against forecast', width: 142, sparkline: { type: 'winLoss' } },
      {
        colId: 'plan',
        headerName: 'Share of plan',
        width: 150,
        valueGetter: (p) => p.data && p.data.total / p.data.plan,
        valueFormatter: (p) => `${Math.round(Number(p.value) * 100)}%`,
        sparkline: { type: 'bullet', target: 1, bands: [0.6, 0.9], domain: [0, 1.25], showValue: 'value', valueWidth: 46 },
      },
      {
        field: 'total',
        headerName: 'Against last year',
        width: 148,
        valueFormatter: (p) => Number(p.value).toLocaleString('en-US'),
        sparkline: { type: 'delta', baseline: (p) => (p.data as Site).lastYear, showValue: 'value' },
      },
    ],
  });
}
