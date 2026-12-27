import { createGrid, type GridApi } from '@augrid/core';
import { sites, type Site } from '../data/energy';

export default function (host: HTMLElement): GridApi<Site> {
  const detail = document.createElement('div');
  detail.className = 'example-bar';
  detail.setAttribute('role', 'status');
  const el = document.createElement('div');
  el.style.cssText = 'flex: 1; min-height: 0';
  host.append(detail, el);

  const show = (site: Site, index: number) => {
    const value = site.daily[index]!;
    const mean = site.total / site.daily.length;
    const change = Math.round((value / mean - 1) * 100);
    detail.textContent = `${site.name}, day ${index + 1}: ${value} MWh, ${Math.abs(change)}% ${change < 0 ? 'below' : 'above'} its average day`;
  };
  show(sites[0]!, 29);

  return createGrid<Site>(el, {
    rowData: sites,
    getRowId: (p) => p.data.id,
    rowHeight: 38,
    columnDefs: [
      { field: 'name', headerName: 'Site', width: 130 },
      {
        field: 'daily',
        headerName: 'MWh a day',
        flex: 1,
        sparkline: { type: 'column', domain: [0, 600], pointLabel: (p) => `Day ${p.index + 1}: ${p.value} MWh` },
      },
    ],
    onSparklinePointClicked: (e) => show(e.data!, e.index),
  });
}
