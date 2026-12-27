import { createGrid, type GridApi } from '@augrid/core';
import { formatDay, makeShifts, type Shift } from '../data/crew';

export default function (host: HTMLElement): GridApi<Shift> {
  host.innerHTML = `
    <div class="example-bar">
      <button type="button" data-do="all">Select all bookable</button>
      <button type="button" data-do="none">Clear</button>
      <output></output>
    </div>
    <div style="flex: 1; min-height: 0"></div>`;

  const api = createGrid<Shift>(host.lastElementChild as HTMLElement, {
    rowData: makeShifts(),
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'person', width: 190 },
      { field: 'role', width: 150 },
      { field: 'day', width: 130, valueFormatter: (p) => formatDay(p.value) },
      { field: 'hours', width: 100 },
      { field: 'confirmed', headerName: 'Status', width: 140, valueFormatter: (p) => (p.value ? 'Already booked' : 'Open') },
    ],
    rowSelection: {
      mode: 'multiRow',
      checkboxes: false,
      isRowSelectable: (node) => !node.data!.confirmed,
    },
    onSelectionChanged: (e) => {
      const hours = e.api.getSelectedRows().reduce((sum, shift) => sum + shift.hours, 0);
      host.querySelector('output')!.textContent = `${e.selectedNodes.length} shifts selected, ${hours} hours`;
    },
  });

  host.querySelector('[data-do=all]')!.addEventListener('click', () => api.selectAll());
  host.querySelector('[data-do=none]')!.addEventListener('click', () => api.deselectAll());

  const open: string[] = [];
  api.forEachLeafNode((node) => { if (!node.data!.confirmed) open.push(node.id); });
  api.setNodesSelected({ nodes: open.slice(0, 3).map((id) => api.getRowNode(id)!), newValue: true });
  return api;
}
