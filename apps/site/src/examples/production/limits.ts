import { createGrid, type GridApi } from '@augrid/core';
import { portCalls, type PortCall } from '../data/port-calls';

const number = new Intl.NumberFormat('de-DE');
const date = new Intl.DateTimeFormat('de-DE');

export default function (host: HTMLElement): GridApi<PortCall> {
  const api = createGrid<PortCall>(host, {
    rowData: portCalls,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'vessel', headerName: 'Schiff', flex: 1, minWidth: 170, filter: 'text' },
      { field: 'terminal', headerName: 'Liegeplatz', width: 150, filter: 'text' },
      { field: 'tonnes', headerName: 'Tonnen', width: 140, aggFunc: 'sum', filter: 'number', valueFormatter: (p) => number.format(Number(p.value)) },
      { field: 'arrives', headerName: 'Ankunft', width: 150, filter: 'date', valueFormatter: (p) => (p.value ? date.format(p.value as Date) : '') },
    ],
    floatingFilter: true,
    pagination: true,
    paginationPageSize: 50,
    cellSelection: true,
    // These are yours to translate.
    statusBar: { labels: { sum: 'Summe', avg: 'Mittelwert', count: 'Anzahl' } },
    overlayNoRowsTemplate: 'Keine Zeilen',
    getContextMenuItems: () => [{ name: 'Kopieren', shortcut: 'Strg+C', action: () => api.copyToClipboard() }],
  });
  api.addCellRange({ startRowIndex: 0, endRowIndex: 3, colIds: ['tonnes'] });
  return api;
}
