import { createGrid, type CellClassParams, type ColDef, type GridApi } from '@augrid/core';

interface Work {
  dam: string;
  crew: string;
  /** Number of rows this dam fills, on its first row only. */
  crews?: number;
  jobs: { week: number; weeks: number; name: string }[];
}

const work: Work[] = [
  { dam: 'Aldermoor', crews: 3, crew: 'Divers', jobs: [{ week: 0, weeks: 2, name: 'Intake inspection' }, { week: 5, weeks: 2, name: 'Screen repair' }] },
  { dam: 'Aldermoor', crew: 'Mechanical', jobs: [{ week: 2, weeks: 3, name: 'Gate overhaul' }] },
  { dam: 'Aldermoor', crew: 'Survey', jobs: [{ week: 6, weeks: 2, name: 'Crest survey' }] },
  { dam: 'Bakoye', crews: 2, crew: 'Mechanical', jobs: [{ week: 0, weeks: 1, name: 'Greasing' }, { week: 5, weeks: 3, name: 'Turbine service' }] },
  { dam: 'Bakoye', crew: 'Civil', jobs: [{ week: 1, weeks: 4, name: 'Spillway concrete' }] },
  { dam: 'Cairn Loch', crews: 3, crew: 'Divers', jobs: [{ week: 3, weeks: 2, name: 'Silt check' }] },
  { dam: 'Cairn Loch', crew: 'Electrical', jobs: [{ week: 0, weeks: 3, name: 'Cable replacement' }, { week: 4, weeks: 1, name: 'Testing' }] },
  { dam: 'Cairn Loch', crew: 'Survey', jobs: [{ week: 5, weeks: 3, name: 'Seepage survey' }] },
];

const jobAt = (p: { data?: Work }, week: number) => p.data?.jobs.find((j) => j.week === week);

const week = (i: number): ColDef<Work> => ({
  colId: `week${i + 1}`,
  headerName: `Week ${i + 1}`,
  width: 84,
  valueGetter: (p) => jobAt(p, i)?.name ?? null,
  colSpan: (p: CellClassParams<Work>) => jobAt(p, i)?.weeks ?? 1,
  cellStyle: (p) =>
    p.value ? { background: 'color-mix(in srgb, var(--au-accent-color, #2563eb) 18%, transparent)', borderRadius: '4px' } : null,
});

export default function (host: HTMLElement): GridApi<Work> {
  return createGrid<Work>(host, {
    rowData: work,
    // Spans depend on the row order, so keep the order fixed.
    defaultColDef: { sortable: false, suppressMovable: true, suppressHeaderMenuButton: true },
    // Rows clip their cells. Let the rows that start a span draw over the rows below.
    getRowStyle: (p) => (p.data?.crews ? { zIndex: '1', contain: 'layout' } : undefined),
    columnDefs: [
      { field: 'dam', width: 110, pinned: 'left', rowSpan: (p) => p.data?.crews ?? 1 },
      { field: 'crew', width: 110, pinned: 'left' },
      ...Array.from({ length: 8 }, (_, i) => week(i)),
    ],
  });
}
