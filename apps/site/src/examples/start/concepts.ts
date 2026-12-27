import { createGrid, type CellRendererParams, type GridApi } from '@augrid/core';
import { makePortCalls, type PortCall } from '../data/port-calls';

export default function (host: HTMLElement): GridApi<PortCall> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  const log = document.createElement('output');
  const el = document.createElement('div');
  el.style.cssText = 'flex: 1; min-height: 0';
  host.append(bar, el);

  let events: string[] = [];
  const api = createGrid<PortCall>(el, {
    rowData: makePortCalls(60),
    getRowId: (p) => p.data.id,
    groupDefaultExpanded: -1,
    autoGroupColumnDef: {
      headerName: 'Terminal and call',
      cellRendererParams: { innerRenderer: (p: CellRendererParams<PortCall>) => p.data?.id ?? null },
    },
    suppressAggFuncInHeader: true,
    columnDefs: [
      { field: 'terminal', rowGroup: true },
      { field: 'cargo', flex: 1, minWidth: 120 },
      { field: 'delay', headerName: 'Delay (h)', width: 120, filter: 'number' },
      { field: 'tonnes', width: 130, aggFunc: 'sum' },
    ],
    onModelUpdated: (e) => {
      events.push(`pipeline ran from ${e.step}`);
      e.api.refreshCells(); // Repaints group totals after an edit or a filter.
    },
    onSortChanged: () => events.push('sortChanged'),
    onFilterChanged: () => events.push('filterChanged'),
    onCellValueChanged: (e) => events.push(`cellValueChanged on ${e.node.id}`),
  });

  const add = (label: string, act: () => void) => {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => {
      events = [];
      act();
      log.textContent = events.join(', then ');
    };
    bar.append(button);
    return button;
  };
  add('Filter', () => {
    const on = api.isColumnFilterActive('delay');
    api.setColumnFilterModel('delay', on ? null : { filterType: 'number', conditions: [{ type: 'greaterThan', filter: 0 }] });
  });
  add('Sort', () => api.setSortModel(api.getSortModel().length ? [] : [{ colId: 'tonnes', sort: 'desc' }]));
  add('Change a value', () => {
    const node = api.getRowNode('PC-1001')!;
    node.setDataValue('tonnes', node.data!.tonnes + 500);
  });
  let added = 60;
  add('Add a row', () => {
    const row = { ...api.getRowNode('PC-1002')!.data!, id: `PC-${1001 + added++}` };
    api.applyTransaction({ add: [row] });
  });
  log.textContent = events.join(', then ');
  bar.append(log);
  return api;
}
