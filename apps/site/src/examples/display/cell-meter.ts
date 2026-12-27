import { createGrid, type GridApi } from '@augrid/core';

interface Tank {
  id: string;
  contents: string;
  liters: number;
  capacity: number;
}
const rowData: Tank[] = [
  { id: 'T1', contents: 'Rainwater', liters: 8200, capacity: 10000 },
  { id: 'T2', contents: 'Rainwater', liters: 1450, capacity: 10000 },
  { id: 'T3', contents: 'Nutrient A', liters: 610, capacity: 800 },
  { id: 'T4', contents: 'Nutrient B', liters: 95, capacity: 800 },
  { id: 'T5', contents: 'Return water', liters: 3000, capacity: 3000 },
];

export default function (host: HTMLElement): GridApi<Tank> {
  host.style.setProperty('--au-cell-meter-height', '3px');
  return createGrid<Tank>(host, {
    rowData,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'id', headerName: 'Tank', width: 90 },
      { field: 'contents', flex: 1 },
      {
        field: 'liters',
        width: 160,
        valueFormatter: (p) => Number(p.value).toLocaleString('en-US'),
        cellMeter: (p) => (p.data ? p.data.liters / p.data.capacity : null),
      },
      { field: 'capacity', width: 130, valueFormatter: (p) => Number(p.value).toLocaleString('en-US') },
    ],
  });
}
