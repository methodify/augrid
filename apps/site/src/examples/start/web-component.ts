import { defineAuGridElement, type AuGridElement, type GridApi, type GridOptions } from '@augrid/core';
import { portCalls, type PortCall } from '../data/port-calls';

const options: GridOptions<PortCall> = {
  rowData: portCalls,
  getRowId: (p) => p.data.id,
  columnDefs: [
    { field: 'id', headerName: 'Call', width: 110 },
    { field: 'vessel', flex: 1, minWidth: 150 },
    { field: 'terminal', width: 140, filter: 'set' },
    { field: 'tonnes', width: 120, editable: true },
    { field: 'arrives', width: 130, valueFormatter: (p) => (p.value as Date).toLocaleDateString('en-CA') },
  ],
};

export default function (host: HTMLElement): GridApi<PortCall> {
  defineAuGridElement(); // Registers <au-grid>. Safe to call more than once.

  host.innerHTML = '<au-grid style="flex: 1; min-height: 0"></au-grid>';
  const el = host.querySelector<AuGridElement>('au-grid')!;
  el.gridOptions = options as GridOptions;
  return el.api as GridApi<PortCall>;
}
