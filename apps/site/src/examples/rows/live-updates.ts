import { createGrid, type GridApi } from '@augrid/core';
import { windFarm, type Turbine } from '../data/turbines';

export default function (host: HTMLElement): GridApi<Turbine> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  const element = document.createElement('div');
  element.style.cssText = 'flex: 1; min-height: 0';
  host.append(bar, element);

  const farm = windFarm(24);
  const api = createGrid<Turbine>(element, {
    rowData: farm.rows(),
    getRowId: (p) => p.data.id,
    rowSelection: 'multiRow',
    columnDefs: [
      { field: 'id', headerName: 'Turbine', width: 120 },
      { field: 'site', width: 150 },
      { field: 'wind', headerName: 'Wind (m/s)', width: 140, valueFormatter: (p) => Number(p.value).toFixed(1) },
      { field: 'power', headerName: 'Power (MW)', width: 160, sort: 'desc', valueFormatter: (p) => Number(p.value).toFixed(2) },
      { field: 'status', width: 120 },
    ],
  });

  function tick() {
    api.applyTransactionAsync({ update: farm.next() }, (result) => {
      // Flash after the grid has painted the new values.
      requestAnimationFrame(() => {
        if (!api.isDestroyed()) api.flashCells({ rowNodes: result.update, colIds: ['wind', 'power'] });
      });
    });
  }

  const button = document.createElement('button');
  button.type = 'button';
  bar.append(button);
  let timer: ReturnType<typeof setInterval> | undefined;
  function run(on: boolean) {
    clearInterval(timer);
    timer = on ? setInterval(tick, 1500) : undefined;
    button.textContent = on ? 'Pause' : 'Resume';
  }
  button.onclick = () => run(timer === undefined);
  run(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  api.addEventListener('gridPreDestroyed', () => run(false));
  return api;
}
