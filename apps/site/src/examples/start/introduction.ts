import { createGrid, type CellRendererParams, type GridApi } from '@augrid/core';
import { portCalls, type PortCall } from '../data/port-calls';

const whole = (value: unknown) => (value == null ? '' : Math.round(Number(value)).toLocaleString('en-US'));

export default function (host: HTMLElement): GridApi<PortCall> {
  const api = createGrid<PortCall>(host, {
    rowData: portCalls,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'terminal', rowGroup: true },
      { field: 'cargo', width: 105, filter: 'set' },
      { field: 'tonnes', width: 110, aggFunc: 'sum', editable: true, valueFormatter: (p) => whole(p.value) },
      { field: 'shifts', headerName: 'Last ten shifts', width: 150, sparkline: { type: 'line', markers: { last: true } } },
      { field: 'delay', headerName: 'Delay (h)', width: 125, aggFunc: 'max', cellState: (p) => (Number(p.value) > 8 ? 'late' : null) },
    ],
    autoGroupColumnDef: {
      headerName: 'Terminal and vessel',
      width: 195,
      pinned: 'left',
      cellRendererParams: { innerRenderer: (p: CellRendererParams<PortCall>) => p.data?.vessel ?? null },
    },
    suppressAggFuncInHeader: true,
    cellStates: { late: { flag: '#d9480f', label: 'More than eight hours late' } },
    cellSelection: { handle: true },
    undoRedoCellEditing: true,
    statusBar: true,
    sideBar: true,
    // Repaint group totals after an edit or a filter.
    onModelUpdated: (e) => e.api.refreshCells(),
  });
  api.setRowNodeExpanded(api.getDisplayedRowAtIndex(0)!, true);
  api.addCellRange({ startRowIndex: 1, endRowIndex: 4, colIds: ['tonnes'] });
  return api;
}
