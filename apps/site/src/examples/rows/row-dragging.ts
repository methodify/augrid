import { createGrid, type GridApi } from '@augrid/core';

interface Song {
  id: string;
  title: string;
  writer: string;
  minutes: number;
}

const songs: Song[] = [
  { id: 's1', title: 'Paper Lanterns', writer: 'Noor Haddad', minutes: 4 },
  { id: 's2', title: 'Slow Tide', writer: 'Elio Ferrante', minutes: 6 },
  { id: 's3', title: 'Ninety Miles', writer: 'Noor Haddad', minutes: 3 },
  { id: 's4', title: 'Copper Wire', writer: 'Jun Okabe', minutes: 5 },
  { id: 's5', title: 'What the Harbor Knew', writer: 'Elio Ferrante', minutes: 7 },
  { id: 's6', title: 'Second Winter', writer: 'Thandi Mokoena', minutes: 4 },
  { id: 's7', title: 'Leave the Light', writer: 'Jun Okabe', minutes: 5 },
];

export default function (host: HTMLElement): GridApi<Song> {
  const bar = host.appendChild(document.createElement('div'));
  bar.className = 'example-bar';
  const el = host.appendChild(document.createElement('div'));
  el.style.cssText = 'flex: 1; min-height: 0';

  /** When each song starts, in minutes after 20:00. */
  const starts = new Map<string, number>();
  const readOrder = (api: GridApi<Song>) => {
    let at = 0;
    const order: string[] = [];
    api.forEachNode((node) => {
      starts.set(node.id, at);
      at += node.data!.minutes;
      order.push(node.data!.title);
    });
    bar.textContent = `Opens with ${order[0]}, closes with ${order.at(-1)}.`;
    api.refreshCells({ colIds: ['start'] });
  };

  const api = createGrid<Song>(el, {
    rowData: songs,
    getRowId: (p) => p.data.id,
    rowDragManaged: true,
    rowDragText: (node) => node.data!.title,
    defaultColDef: { sortable: false },
    columnDefs: [
      { field: 'title', width: 240, rowDrag: true },
      { field: 'writer', width: 170 },
      { field: 'minutes', width: 120 },
      {
        colId: 'start',
        headerName: 'Starts at',
        width: 110,
        valueGetter: (p) => starts.get(p.node.id) ?? 0,
        valueFormatter: (p) => `20:${String(p.value).padStart(2, '0')}`,
      },
    ],
    onRowDragEnd: (e) => readOrder(e.api),
  });
  readOrder(api);
  return api;
}
