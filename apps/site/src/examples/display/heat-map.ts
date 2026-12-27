import { createGrid, type GridApi } from '@augrid/core';
import { random } from '../data/orders';

interface Day {
  id: string;
  hours: number[];
}
const r = random(8);
const rowData: Day[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((id, d) => ({
  id,
  hours: Array.from({ length: 12 }, (_, h) => {
    const rush = d < 5 ? Math.exp(-((h - 2) ** 2) / 2) + Math.exp(-((h - 10) ** 2) / 3) : 0.7 * Math.exp(-((h - 6) ** 2) / 9);
    return Math.min(98, Math.round(12 + 82 * rush + r() * 10));
  }),
}));

export default function (host: HTMLElement): GridApi<Day> {
  return createGrid<Day>(host, {
    rowData,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'id', headerName: 'Day', width: 104, pinned: 'left' },
      ...Array.from({ length: 12 }, (_, h) => ({
        colId: `h${h}`,
        headerName: String(h + 6),
        width: 50,
        suppressHeaderMenuButton: true,
        cellDataType: 'number' as const,
        valueGetter: (p: { data?: Day }) => p.data?.hours[h],
        // Tint with alpha, and join the grid's ground layer, so hover and selection stay visible.
        cellClass: 'au-cell-ground',
        cellStyle: (p: { value: unknown }) => ({ backgroundColor: `rgba(219, 112, 32, ${(Number(p.value) / 130).toFixed(2)})` }),
      })),
    ],
    defaultColDef: { sortable: false },
    cellSelection: true,
  });
}
