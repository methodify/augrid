import { createGrid, type ColDef, type GridApi } from '@augrid/core';
import { random } from '../data/orders';

interface Buoy {
  id: string;
  bay: string;
  [reading: `h${number}`]: number;
}

const HOURS = 24;
const next = random(5);
const buoys = Array.from({ length: 20_000 }, (_, i): Buoy => {
  const row: Buoy = { id: `B-${10_001 + i}`, bay: ['Selkie', 'Tern', 'Cormorant', 'Petrel'][i % 4]! };
  for (let h = 0; h < HOURS; h++) row[`h${h}`] = Math.round(next() * 400) / 100;
  return row;
});

export default function (host: HTMLElement): GridApi<Buoy> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  bar.innerHTML = '<button type="button" aria-pressed="false">Live updates</button><output></output>';
  const el = document.createElement('div');
  el.style.cssText = 'flex: 1; min-height: 0';
  host.append(bar, el);
  const output = bar.querySelector('output')!;

  const hours = Array.from({ length: HOURS }, (_, h): ColDef<Buoy> => ({
    field: `h${h}`,
    headerName: `${String(h).padStart(2, '0')}:00`,
    width: 80,
    suppressHeaderMenuButton: true,
    cellState: (p) => (Number(p.value) > 3.6 ? 'high' : null),
    valueFormatter: (p) => Number(p.value).toFixed(2),
  }));
  const api = createGrid<Buoy>(el, {
    rowData: buoys,
    getRowId: (p) => p.data.id,
    cellStates: { high: { ground: 'light-dark(#ffe3d3, #5a2a14)', label: 'High wave' } },
    columnDefs: [{ field: 'id', headerName: 'Buoy', pinned: 'left', width: 110 }, { field: 'bay', width: 120 }, ...hours],
  });

  // Count what the browser holds. Scroll to see that the number stays small.
  const total = (buoys.length * (HOURS + 2)).toLocaleString('en-US');
  const count = () => {
    output.textContent = `${total} cells in the data, ${el.querySelectorAll('.au-cell').length} in the page`;
  };
  setInterval(count, 250);

  // Each tick changes 200 rows. applyTransactionAsync() joins ticks that arrive close together.
  const button = bar.querySelector('button')!;
  let timer: ReturnType<typeof setInterval> | undefined;
  button.onclick = () => {
    clearInterval(timer);
    timer = timer ? undefined : setInterval(tick, 100);
    button.setAttribute('aria-pressed', String(!!timer));
  };
  const tick = () => {
    const update = Array.from({ length: 200 }, () => {
      const row = api.getRowNode(`B-${10_001 + Math.floor(next() * buoys.length)}`)!.data!;
      const changed: Buoy = { ...row };
      for (let h = 0; h < HOURS; h++) changed[`h${h}`] = Math.round(next() * 400) / 100;
      return changed;
    });
    api.applyTransactionAsync({ update });
  };
  return api;
}
