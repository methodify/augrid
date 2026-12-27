import { createGrid, type GridApi, type HeaderComp, type HeaderParams } from '@augrid/core';
import { reservoirs, type Reservoir } from '../data/reservoirs';

/** A label with its unit, and a sort button. */
class UnitHeader implements HeaderComp<Reservoir> {
  private button = document.createElement('button');
  private onSort = () => {
    const sort = this.params.column.getSort();
    this.button.textContent = sort === 'asc' ? '▲' : sort === 'desc' ? '▼' : '△';
  };
  private params!: HeaderParams<Reservoir>;

  init(params: HeaderParams<Reservoir>): HTMLElement {
    this.params = params;
    const [label, unit] = params.displayName.split('|');
    const element = document.createElement('div');
    element.style.cssText = 'display: flex; gap: 6px; align-items: center; flex: 1; min-width: 0';

    const text = document.createElement('span');
    text.textContent = label!;
    const small = document.createElement('small');
    small.textContent = unit ?? '';
    small.style.cssText = 'opacity: 0.65; font-weight: 400; flex: 1';

    this.button.type = 'button';
    this.button.setAttribute('aria-label', `Sort by ${label}`);
    this.button.style.cssText = 'background: none; border: 0; padding: 4px; color: inherit; cursor: pointer';
    this.button.onclick = (e) => params.progressSort(e.shiftKey);
    params.api.addEventListener('sortChanged', this.onSort);
    this.onSort();

    element.append(text, small, this.button);
    return element;
  }
  destroy(): void {
    this.params.api.removeEventListener('sortChanged', this.onSort);
  }
}

export default function (host: HTMLElement): GridApi<Reservoir> {
  return createGrid<Reservoir>(host, {
    rowData: reservoirs,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'name', headerName: 'Reservoir', width: 150 },
      { field: 'capacity', headerName: 'Capacity|GL', headerComponent: UnitHeader, width: 170 },
      { field: 'dam.height', headerName: 'Dam height|m', headerComponent: UnitHeader, width: 180, sort: 'desc' },
      { field: 'stored', headerName: 'Stored|GL', headerComponent: UnitHeader, width: 160 },
    ],
  });
}
