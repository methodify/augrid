import { createGrid, type ColumnStateItem, type GridApi } from '@augrid/core';
import { readings, type Reading } from '../data/power';

const LAYOUTS: Record<string, ColumnStateItem[]> = {
  'Country by quarter': [
    { colId: 'country', rowGroup: true, pivot: false },
    { colId: 'source', rowGroup: false, pivot: false },
    { colId: 'year', pivot: true, pivotIndex: 0 },
    { colId: 'quarter', pivot: true, pivotIndex: 1 },
  ],
  'Source by country': [
    { colId: 'source', rowGroup: true, pivot: false },
    { colId: 'country', rowGroup: false, pivot: true, pivotIndex: 0 },
    { colId: 'year', pivot: false },
    { colId: 'quarter', pivot: false },
  ],
};

export default function (host: HTMLElement): GridApi<Reading> {
  const bar = host.appendChild(document.createElement('div'));
  bar.className = 'example-bar';
  const el = host.appendChild(document.createElement('div'));
  el.style.cssText = 'flex: 1; min-height: 0';

  const api = createGrid<Reading>(el, {
    rowData: readings,
    getRowId: (p) => p.data.id,
    pivotMode: true,
    columnDefs: [
      { field: 'country', rowGroup: true },
      { field: 'source' },
      { field: 'site', width: 150 },
      { field: 'year', pivot: true, pivotIndex: 0 },
      { field: 'quarter', pivot: true, pivotIndex: 1 },
      { field: 'output', headerName: 'GWh', width: 92, aggFunc: 'sum' },
    ],
    autoGroupColumnDef: { width: 170, pinned: 'left' },
    grandTotalRow: 'bottom',
  });

  for (const [name, state] of Object.entries(LAYOUTS)) {
    const button = bar.appendChild(document.createElement('button'));
    button.textContent = name;
    button.onclick = () => {
      api.applyColumnState({ state });
      api.refreshHeader();
    };
  }
  const label = bar.appendChild(document.createElement('label'));
  const box = label.appendChild(document.createElement('input'));
  box.type = 'checkbox';
  box.checked = true;
  box.onchange = () => api.setGridOption('pivotMode', box.checked);
  label.append(' Pivot mode');
  return api;
}
