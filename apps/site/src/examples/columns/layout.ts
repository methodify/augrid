import { createGrid, type GridApi } from '@augrid/core';
import { reservoirs, type Reservoir } from '../data/reservoirs';

export default function (host: HTMLElement): GridApi<Reservoir> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  const element = document.createElement('div');
  element.style.cssText = 'flex: 1; min-height: 0';
  host.append(bar, element);

  const api = createGrid<Reservoir>(element, {
    rowData: reservoirs,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'name', headerName: 'Reservoir', width: 150, pinned: 'left' },
      { field: 'region', width: 170 },
      { field: 'river', width: 130 },
      { field: 'dam.type', headerName: 'Dam', width: 150 },
      { field: 'dam.height', headerName: 'Height (m)', width: 140 },
      { field: 'commissioned', width: 160 },
      { field: 'capacity', headerName: 'Capacity (GL)', width: 160 },
      { field: 'stored', headerName: 'Stored (GL)', width: 150 },
    ],
  });

  const button = (label: string, run: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.onclick = run;
    bar.append(b);
  };
  button('Fit to contents', () => api.autoSizeAllColumns());
  button('Pin River left', () => api.setColumnsPinned(['river'], 'left'));
  button('Pin Stored right', () => api.setColumnsPinned(['stored'], 'right'));
  button('Unpin both', () => api.setColumnsPinned(['river', 'stored'], null));
  button('Move Capacity first', () => api.moveColumns(['capacity'], 0));
  button('Hide or show Dam', () => {
    const dam = api.getColumn('dam.type')!;
    api.setColumnsVisible(['dam.type'], !dam.isVisible());
  });
  return api;
}
