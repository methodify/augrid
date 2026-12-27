import { createGrid, type ColDefOrGroup, type GridApi } from '@augrid/core';
import { reservoirs, type Reservoir } from '../data/reservoirs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const quarter = (n: number): ColDefOrGroup<Reservoir> => {
  const months = [n * 3, n * 3 + 1, n * 3 + 2];
  return {
    groupId: `q${n + 1}`,
    headerName: `Quarter ${n + 1}`,
    openByDefault: n === 1,
    children: [
      {
        colId: `q${n + 1}-avg`,
        headerName: 'Average',
        width: 125,
        cellDataType: 'number',
        valueGetter: (p) => p.data && Math.round(months.reduce((sum, m) => sum + p.data!.months[m]!, 0) / 3),
        columnGroupShow: 'closed',
      },
      ...months.map((m): ColDefOrGroup<Reservoir> => ({
        colId: MONTHS[m]!.toLowerCase(),
        headerName: MONTHS[m]!,
        width: 72,
        cellDataType: 'number',
        valueGetter: (p) => p.data?.months[m],
        columnGroupShow: 'open',
        columnRule: m % 3 === 0 ? { style: 'solid' } : undefined,
      })),
    ],
  };
};

export default function (host: HTMLElement): GridApi<Reservoir> {
  return createGrid<Reservoir>(host, {
    rowData: reservoirs,
    getRowId: (p) => p.data.id,
    suppressHeaderMenuButton: true,
    columnDefs: [
      { field: 'name', headerName: 'Reservoir', width: 130, pinned: 'left' },
      quarter(0),
      quarter(1),
      quarter(2),
      quarter(3),
    ],
  });
}
