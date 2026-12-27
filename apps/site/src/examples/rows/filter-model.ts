import { createGrid, type FilterModelMap, type GridApi } from '@augrid/core';
import { collection, type MuseumObject } from '../data/collection';

const VIEWS: Record<string, FilterModelMap | null> = {
  'Made 1600 to 1699': {
    year: { filterType: 'number', conditions: [{ type: 'inRange', filter: 1600, filterTo: 1699 }] },
  },
  'Unknown maker': {
    maker: { filterType: 'text', conditions: [{ type: 'blank' }] },
  },
  'Acquired since 2015, brass or silk': {
    acquired: { filterType: 'date', conditions: [{ type: 'after', dateFrom: '2014-12-31' }] },
    material: { filterType: 'set', values: ['Brass', 'Silk'] },
  },
  'All objects': null,
};

export default function (host: HTMLElement): GridApi<MuseumObject> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  const element = document.createElement('div');
  element.style.cssText = 'flex: 1; min-height: 0';
  const model = document.createElement('pre');
  model.style.cssText = 'margin: 8px 0 0; height: 3.5em; overflow: auto; font-size: 12px; white-space: pre-wrap';
  host.append(bar, element, model);

  const api = createGrid<MuseumObject>(element, {
    rowData: collection,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'title', width: 220 },
      { field: 'maker', width: 150 },
      { field: 'material', width: 130 },
      { field: 'year', width: 90 },
      { field: 'acquired', width: 130 },
    ],
    onFilterChanged: (e) => (model.textContent = JSON.stringify(e.filterModel)),
  });

  for (const [name, view] of Object.entries(VIEWS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.onclick = () => api.setFilterModel(view);
    bar.append(b);
  }
  api.setFilterModel(VIEWS['Made 1600 to 1699']!);
  return api;
}
