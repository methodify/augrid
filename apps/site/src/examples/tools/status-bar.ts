import { createGrid, type GridApi } from '@augrid/core';
import { stations, type Station } from '../data/stations';

export default function (host: HTMLElement): GridApi<Station> {
  const api = createGrid<Station>(host, {
    rowData: stations,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'name', headerName: 'Station', width: 170 },
      { field: 'district', width: 130 },
      { field: 'docks', width: 100 },
      { field: 'trips', width: 110 },
      { field: 'fees', width: 120, valueFormatter: (p) => Number(p.value).toFixed(2) },
      { field: 'steward', width: 160 },
    ],
    cellSelection: true,
    statusBar: {
      aggregates: ['sum', 'avg', 'min', 'max', 'count'],
      formatValue: ({ value }) => value.toLocaleString('en-US', { maximumFractionDigits: 1 }),
      left: ({ api }) => {
        const total = document.createElement('span');
        const show = () => (total.textContent = `${api.getDisplayedRowCount()} stations`);
        api.addEventListener('modelUpdated', show);
        show();
        return total;
      },
    },
  });
  api.addCellRange({ startRowIndex: 1, endRowIndex: 5, colIds: ['docks', 'trips'] });
  return api;
}
