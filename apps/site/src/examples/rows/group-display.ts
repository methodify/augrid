import { createGrid, type GridApi, type GridOptions } from '@augrid/core';
import { sites, type Site } from '../data/power';

export default function (host: HTMLElement): GridApi<Site> {
  const bar = host.appendChild(document.createElement('div'));
  bar.className = 'example-bar';
  const el = host.appendChild(document.createElement('div'));
  el.style.cssText = 'flex: 1; min-height: 0';

  const api = createGrid<Site>(el, {
    rowData: sites,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'country', rowGroup: true },
      { field: 'source', rowGroup: true },
      { field: 'name', headerName: 'Site', width: 160 },
      { field: 'capacity', headerName: 'Capacity (MW)', width: 150, aggFunc: 'sum' },
      { field: 'output', headerName: 'Output (GWh)', width: 150, aggFunc: 'sum' },
    ],
    autoGroupColumnDef: { width: 190 },
    groupDisplayType: 'multipleColumns',
    groupTotalRow: 'bottom',
    groupDefaultExpanded: -1,
    suppressAggFuncInHeader: true,
  });

  const choose = <K extends 'groupDisplayType' | 'groupTotalRow'>(key: K, values: string[], chosen: string) => {
    const label = bar.appendChild(document.createElement('label'));
    label.textContent = `${key} `;
    const select = label.appendChild(document.createElement('select'));
    for (const v of values) select.add(new Option(v, v, v === chosen, v === chosen));
    select.onchange = () =>
      api.setGridOption(key, (select.value === 'none' ? undefined : select.value) as GridOptions<Site>[K]);
  };
  choose('groupDisplayType', ['singleColumn', 'multipleColumns', 'groupRows'], 'multipleColumns');
  choose('groupTotalRow', ['none', 'top', 'bottom'], 'bottom');
  return api;
}
