import { createGrid, type GridApi } from '@augrid/core';
import { makeStations, type Station } from '../data/stations';

const server = makeStations(400);

export default function (host: HTMLElement): GridApi<Station> {
  return createGrid<Station>(host, {
    rowModelType: 'infinite',
    cacheBlockSize: 50,
    datasource: {
      getRows: ({ startRow, endRow, success }) => {
        setTimeout(() => success({ rowData: server.slice(startRow, endRow), lastRow: server.length }), 150);
      },
    },
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'name', headerName: 'Station', width: 190 },
      { field: 'docks', width: 120, cellDataType: 'number' },
      { field: 'trips', width: 120, cellDataType: 'number' },
    ],
    cellSelection: true,
    statusBar: { aggregates: ['sum', 'count'], labels: { partial: 'only the loaded rows are counted' } },
    // Select 200 rows. The server has sent 50 of them.
    onFirstDataRendered: ({ api }) =>
      api.addCellRange({ startRowIndex: 0, endRowIndex: 199, colIds: ['trips'] }),
  });
}
