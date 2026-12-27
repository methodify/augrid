import { createGrid, type CellStateDefs, type GridApi } from '@augrid/core';

interface Flight {
  id: string;
  to: string;
  gate: string;
  states: string[];
}
const rowData: Flight[] = [
  { id: 'KL 204', to: 'Tromsø', gate: 'A4', states: ['late'] },
  { id: 'KL 377', to: 'Valparaíso', gate: 'B12', states: ['moved'] },
  { id: 'KL 518', to: 'Hobart', gate: 'C2', states: ['late', 'moved'] },
];

const late = { mark: 'M8 1a7 7 0 1 0 .01 0ZM7 4h2v4l3 2-1 1.5-4-2.7Z', markColor: '#c2410c', label: 'Delayed' };
const moved = { mark: 'M2 6H9V2L15 8L9 14V10H2Z', markColor: '#2563eb', label: 'Gate changed', underline: '#2563eb' };
const lateFirst: CellStateDefs = { late, moved };
const movedFirst: CellStateDefs = { moved, late };

export default function (host: HTMLElement): GridApi<Flight> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  bar.innerHTML = `<label>First in <code>cellStates</code>:
    <select><option value="late">late</option><option value="moved">moved</option></select></label>`;
  const el = document.createElement('div');
  el.style.cssText = 'flex: 1; min-height: 0';
  el.style.setProperty('--au-cell-mark-gutter', '14px');
  host.append(bar, el);

  const api = createGrid<Flight>(el, {
    rowData,
    getRowId: (p) => p.data.id,
    cellStates: lateFirst,
    columnDefs: [
      { field: 'id', headerName: 'Flight', width: 110 },
      { field: 'to', headerName: 'To', flex: 1 },
      { field: 'gate', width: 110, cellState: (p) => p.data?.states },
      { colId: 'names', headerName: 'States on the gate cell', flex: 1, valueGetter: (p) => p.data?.states.join(', ') },
    ],
  });
  bar.querySelector('select')!.addEventListener('change', (e) => {
    api.setGridOption('cellStates', (e.target as HTMLSelectElement).value === 'late' ? lateFirst : movedFirst);
  });
  return api;
}
