import { createGrid, type GridApi } from '@augrid/core';
import { connect, type Sighting } from '../data/sightings';

export default function (host: HTMLElement): GridApi<Sighting> {
  const bar = host.appendChild(document.createElement('div'));
  bar.className = 'example-bar';
  const el = host.appendChild(document.createElement('div'));
  el.style.cssText = 'flex: 1; min-height: 0';
  const server = connect(500);

  return createGrid<Sighting>(el, {
    rowModelType: 'infinite',
    cacheBlockSize: 50,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'id', headerName: 'Entry', width: 110 },
      { field: 'seen', width: 120 },
      { field: 'species', width: 170, filter: 'text' },
      { field: 'birds', width: 110, cellDataType: 'number', filter: 'number' },
      { field: 'site', width: 150 },
      { field: 'country', width: 140 },
    ],
    datasource: {
      getRows: async (params) => {
        bar.textContent = `Asking for rows ${params.startRow} to ${params.endRow - 1}…`;
        try {
          const page = await server.list(params);
          params.success({ rowData: page.rows, lastRow: page.total });
          bar.textContent = `Received rows ${params.startRow} to ${params.startRow + page.rows.length - 1} of ${page.total}.`;
        } catch {
          params.fail();
        }
      },
    },
  });
}
