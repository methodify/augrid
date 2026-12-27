import { createGrid, type ColDefOrGroup, type GridApi } from '@augrid/core';
import { reservoirs, type Reservoir } from '../data/reservoirs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOW = 7; // August

const month = (i: number): ColDefOrGroup<Reservoir> => ({
  colId: MONTHS[i]!.toLowerCase(),
  headerName: MONTHS[i]!,
  width: 80,
  suppressHeaderMenuButton: true,
  suppressMovable: true, // keeps each month under its quarter
  cellDataType: 'number',
  valueGetter: (p) => p.data?.months[i],
  headerOverline: i < NOW ? 'measured' : i === NOW ? 'now' : 'forecast',
  columnGround: i > NOW ? 'color-mix(in srgb, currentColor 6%, transparent)' : undefined,
  columnRule: i === NOW + 1 ? { style: 'double' } : undefined,
});
/** Quarters count from 0. */
const quarter = (n: number): ColDefOrGroup<Reservoir> => ({
  groupId: `q${n + 1}`,
  headerName: `Quarter ${n + 1}`,
  children: [0, 1, 2].map((m) => month(n * 3 + m)),
});

export default function (host: HTMLElement): GridApi<Reservoir> {
  return createGrid<Reservoir>(host, {
    rowData: reservoirs,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'name', headerName: 'Reservoir', width: 130, pinned: 'left' },
      quarter(1),
      quarter(2),
      quarter(3),
    ],
  });
}
