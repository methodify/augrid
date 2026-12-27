import { createGrid, type GridApi } from '@augrid/core';

interface ArchiveFile {
  path: string;
  kind: string;
  /** Kilobytes. */
  size: number;
  changed: string;
}

const files: ArchiveFile[] = [
  { path: 'field-notes/2024/ridge-camp.txt', kind: 'Text', size: 48, changed: '2024-08-19' },
  { path: 'field-notes/2024/river-camp.txt', kind: 'Text', size: 61, changed: '2024-09-02' },
  { path: 'field-notes/2025/ridge-camp.txt', kind: 'Text', size: 55, changed: '2025-08-23' },
  { path: 'field-notes/index.txt', kind: 'Text', size: 4, changed: '2025-08-24' },
  { path: 'photos/ridge/dawn.raw', kind: 'Image', size: 24810, changed: '2024-08-17' },
  { path: 'photos/ridge/dusk.raw', kind: 'Image', size: 25344, changed: '2024-08-17' },
  { path: 'photos/river/ford.raw', kind: 'Image', size: 23902, changed: '2024-09-01' },
  { path: 'photos/river/heron.raw', kind: 'Image', size: 26118, changed: '2025-08-30' },
  { path: 'sound/owls.wav', kind: 'Audio', size: 88200, changed: '2025-08-21' },
  { path: 'readme.txt', kind: 'Text', size: 2, changed: '2025-09-05' },
];

const size = (kb: number) => (kb >= 1000 ? `${(kb / 1000).toFixed(1)} MB` : `${kb} kB`);

export default function (host: HTMLElement): GridApi<ArchiveFile> {
  return createGrid<ArchiveFile>(host, {
    treeData: true,
    getDataPath: (file) => file.path.split('/'),
    rowData: files,
    getRowId: (p) => p.data.path,
    columnDefs: [
      { field: 'size', width: 130, aggFunc: 'sum', valueFormatter: (p) => size(Number(p.value)) },
      { field: 'kind', width: 110 },
      { field: 'changed', width: 130 },
    ],
    autoGroupColumnDef: { headerName: 'Name', width: 280 },
    groupDefaultExpanded: 1,
    suppressAggFuncInHeader: true,
  });
}
