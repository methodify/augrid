import { createGrid, type GridApi } from '@augrid/core';
import { windFarm, type Turbine } from '../data/turbines';

export default function (host: HTMLElement): GridApi<Turbine> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  const element = document.createElement('div');
  element.style.cssText = 'flex: 1; min-height: 0';
  host.append(bar, element);

  const start = windFarm(8).rows();
  let added = 0;
  const api = createGrid<Turbine>(element, {
    rowData: start,
    getRowId: (p) => p.data.id,
    rowSelection: 'multiRow',
    columnDefs: [
      { field: 'id', headerName: 'Turbine', width: 120 },
      { field: 'site', width: 150 },
      { field: 'power', headerName: 'Power (MW)', width: 160, valueFormatter: (p) => Number(p.value).toFixed(2) },
      { field: 'status', width: 120 },
    ],
  });
  api.setNodesSelected({ nodes: [api.getRowNode('T03')!, api.getRowNode('T05')!], newValue: true });

  const button = (label: string, run: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.onclick = run;
    bar.append(b);
  };
  button('Add at the top', () => {
    const id = `N${String(++added).padStart(2, '0')}`;
    api.applyTransaction({ add: [{ id, site: 'Umbra Point', wind: 0, power: 0, rotor: 0, status: 'Idle' }], addIndex: 0 });
  });
  button('Stop the selected turbines', () => {
    api.applyTransaction({ update: api.getSelectedRows().map((t) => ({ ...t, power: 0, status: 'Idle' })) });
  });
  button('Remove the selected turbines', () => api.applyTransaction({ remove: api.getSelectedRows() }));
  button('Replace all rows', () => api.setGridOption('rowData', start.map((t) => ({ ...t }))));
  return api;
}
