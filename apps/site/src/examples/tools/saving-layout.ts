import { createGrid, type GridApi } from '@augrid/core';
import { stations, type Station } from '../data/stations';

const KEY = 'stations-layout';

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
  message.textContent = 'Change something: it is saved as you go.';

  api.addEventListener('stateUpdated', () => {
    localStorage.setItem(KEY, JSON.stringify(api.getState()));
    message.textContent = 'Saved in this browser.';
  });

  bar.addEventListener('click', (e) => {
    const action = (e.target as HTMLElement).dataset.do;
    if (action === 'reload') location.reload();
    if (action === 'reset') api.applyState(defaults);
  });
  return api;
}
