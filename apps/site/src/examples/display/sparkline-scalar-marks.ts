import { createGrid, type GridApi } from '@augrid/core';
import { sites, type Site } from '../data/energy';

const whole = (p: { value: unknown }) => Number(p.value).toLocaleString('en-US');

export default function (host: HTMLElement): GridApi<Site> {
  return createGrid<Site>(host, {
    rowData: sites.slice(0, 5),
    getRowId: (p) => p.data.id,
    rowHeight: 38,
    columnDefs: [
      { field: 'name', headerName: 'Site', width: 120 },
      { colId: 'bar', headerName: 'bar', field: 'total', flex: 1, valueFormatter: whole, sparkline: { type: 'bar', showValue: 'value' } },
      {
        colId: 'bullet',
        headerName: 'bullet',
        field: 'total',
        flex: 1,
        valueFormatter: whole,
        sparkline: { type: 'bullet', target: (p) => (p.data as Site).plan, domain: [0, 14000], showValue: 'value' },
      },
      {
        colId: 'delta',
        headerName: 'delta',
        field: 'total',
        flex: 1,
        valueFormatter: whole,
        sparkline: { type: 'delta', baseline: (p) => (p.data as Site).lastYear, showValue: 'value' },
      },
    ],
  });
}
