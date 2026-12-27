import { createGrid, type GridApi, type GridEventName } from '@augrid/core';
import { stations, type Station } from '../data/stations';

const KEY = 'stations-layout';
const LAYOUT_EVENTS: GridEventName[] = [
  'columnMoved', 'columnResized', 'columnPinned', 'columnVisible',
  'columnRowGroupChanged', 'columnPivotChanged', 'columnValueChanged', 'pivotModeChanged',
  'sortChanged', 'filterChanged', 'rowGroupOpened', 'expandOrCollapseAll',
];

export default function (host: HTMLElement): GridApi<Station> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  bar.innerHTML = `
    <button type="button" data-do="reload">Reload the page</button>
    <button type="button" data-do="reset">Reset the layout</button>
    <output></output>`;
  const el = document.createElement('div');
  el.style.cssText = 'flex: 1; min-height: 0';
  host.append(bar, el);
  const message = bar.querySelector('output')!;

  const api = createGrid<Station>(el, {
    rowData: stations,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'district', width: 130 },
      { field: 'name', headerName: 'Station', width: 170 },
      { field: 'status', width: 120 },
      { field: 'docks', width: 110, aggFunc: 'sum' },
      { field: 'trips', width: 110, aggFunc: 'sum' },
      { field: 'steward', width: 160 },
    ],
    defaultColDef: { filter: true },
    floatingFilter: true,
    sideBar: 'columns',
  });

  // Take the defaults first, then put the saved layout on top.
  const defaults = api.getState();
  const saved = localStorage.getItem(KEY);
  if (saved) api.applyState(JSON.parse(saved));
  message.textContent = saved ? 'Restored your layout.' : 'Change something: it is saved as you go.';

  const save = () => {
    localStorage.setItem(KEY, JSON.stringify(api.getState()));
    message.textContent = 'Saved.';
  };
  for (const name of LAYOUT_EVENTS) api.addEventListener(name, save);

  bar.addEventListener('click', (e) => {
    const action = (e.target as HTMLElement).dataset.do;
    if (action === 'reload') location.reload();
    if (action === 'reset') {
      api.applyState(defaults);
      localStorage.removeItem(KEY);
      message.textContent = 'Back to the defaults.';
    }
  });
  return api;
}
