import { createGrid, type GridApi } from '@augrid/core';
import { runners, type Runner } from '../data/runners';

const clock = (seconds: number) =>
  [seconds / 3600, (seconds / 60) % 60, seconds % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');

/** Averages whatever passes the filter, on every page. */
function average(api: GridApi<Runner>): Partial<Runner> {
  const times: number[] = [];
  api.forEachNodeAfterFilter((node) => node.data && times.push(node.data.seconds));
  return {
    name: `Average of ${times.length}`,
    seconds: times.length ? times.reduce((a, b) => a + b) / times.length : undefined,
  };
}

export default function (host: HTMLElement): GridApi<Runner> {
  const api = createGrid<Runner>(host, {
    rowData: runners,
    getRowId: (p) => String(p.data.bib),
    columnDefs: [
      { field: 'bib', width: 90 },
      { field: 'name', width: 200 },
      { field: 'club', width: 180, filter: 'set' },
      { field: 'age', width: 90, filter: 'number' },
      {
        field: 'seconds',
        headerName: 'Finish',
        width: 120,
        sort: 'asc',
        valueFormatter: (p) => (p.value == null ? '' : clock(Number(p.value))),
      },
    ],
    pinnedTopRowData: [{ name: 'Course record (2019)', seconds: 8042 } as Runner],
    pagination: true,
    paginationPageSize: 20,
    paginationPageSizeSelector: [20, 50, 100],
    onFilterChanged: (e) => showAverage(e.api),
  });
  const showAverage = (grid: GridApi<Runner>) =>
    grid.setGridOption('pinnedBottomRowData', [average(grid) as Runner]);
  showAverage(api);
  return api;
}
