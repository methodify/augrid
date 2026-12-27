import { createGrid, type GridApi } from '@augrid/core';
import { collection, type MuseumObject } from '../data/collection';

export default function (host: HTMLElement): GridApi<MuseumObject> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  bar.innerHTML = `
    <input type="search" placeholder="Search all columns" aria-label="Search all columns" />
    <label><input type="checkbox" /> On display only</label>
    <output></output>`;
  const element = document.createElement('div');
  element.style.cssText = 'flex: 1; min-height: 0';
  host.append(bar, element);
  const [search, displayOnly] = bar.querySelectorAll('input');
  const count = bar.querySelector('output')!;

  const api = createGrid<MuseumObject>(element, {
    rowData: collection,
    getRowId: (p) => p.data.id,
    floatingFilter: true,
    columnDefs: [
      { field: 'title', filter: 'text', width: 220 },
      { field: 'maker', filter: 'text', width: 150 },
      { field: 'material', filter: 'set', width: 150 },
      { field: 'year', filter: 'number', width: 110 },
      { field: 'acquired', filter: 'date', width: 160 },
    ],
    // External filter: any test that does not belong to a column.
    isExternalFilterPresent: () => displayOnly!.checked,
    doesExternalFilterPass: (node) => node.data!.onDisplay,
    onModelUpdated: (e) => (count.textContent = `${e.api.getDisplayedRowCount()} of ${collection.length} objects`),
  });

  search!.oninput = () => api.setGridOption('quickFilterText', search!.value);
  displayOnly!.onchange = () => api.onFilterChanged();

  api.setFilterModel({ material: { filterType: 'set', values: ['Brass', 'Paper', 'Silk', null] } });
  return api;
}
