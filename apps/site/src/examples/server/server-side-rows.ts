import { createGrid, type GridApi } from '@augrid/core';
import { connect, type Sighting, type SightingGroup } from '../data/sightings';

type Row = Partial<Sighting> & Partial<SightingGroup>;

export default function (host: HTMLElement): GridApi<Row> {
  const bar = host.appendChild(document.createElement('div'));
  bar.className = 'example-bar';
  const el = host.appendChild(document.createElement('div'));
  el.style.cssText = 'flex: 1; min-height: 0';
  const server = connect(600);

  const api = createGrid<Row>(el, {
    rowModelType: 'serverSide',
    cacheBlockSize: 50,
    columnDefs: [
      { field: 'country', rowGroup: true },
      { field: 'site', rowGroup: true },
      { field: 'species', width: 170, filter: 'text' },
      { field: 'birds', width: 110, cellDataType: 'number', aggFunc: 'sum' },
      { field: 'speciesSeen', headerName: 'Species seen', width: 150, cellDataType: 'number', aggFunc: 'distinct' },
      { field: 'seen', width: 120 },
    ],
    autoGroupColumnDef: {
      headerName: 'Place',
      width: 230,
      cellRendererParams: {
        innerRenderer: (p: { data?: Row; node: { group: boolean; level: number } }) =>
          !p.node.group ? p.data!.id : p.node.level === 0 && p.data!.country === null ? 'Not recorded' : null,
      },
    },
    suppressAggFuncInHeader: true,
    getRowId: (p) => p.data.id ?? JSON.stringify([p.data.country, p.data.site]),
    serverSideDatasource: {
      getRows: async (params) => {
        try {
          const page = await server.children(params.groupKeys, params);
          params.success({ rowData: page.rows, rowCount: page.total });
        } catch {
          params.fail();
        }
      },
    },
  });

  const button = bar.appendChild(document.createElement('button'));
  button.textContent = 'Refresh';
  const label = bar.appendChild(document.createElement('label'));
  const offline = label.appendChild(document.createElement('input'));
  offline.type = 'checkbox';
  offline.onchange = () => (server.offline = offline.checked);
  label.append(' Server offline');
  const status = bar.appendChild(document.createElement('span'));
  button.onclick = async () => {
    status.textContent = 'Refreshing…';
    const result = await api.refreshServerSideStore();
    status.textContent = `${result.status}: ${result.blockCount} blocks, ${result.failures.length} failed`;
  };
  return api;
}
