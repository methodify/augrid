import { createGrid, type GridApi } from '@augrid/core';
import { collection, type MuseumObject } from '../data/collection';

/** Numbers in order, with blanks at the end in both directions. */
function blanksLast(a: unknown, b: unknown, _nodeA: unknown, _nodeB: unknown, isDescending: boolean): number {
  if (a == null && b == null) return 0;
  // The grid reverses the result for a descending sort, so reverse it here first.
  if (a == null) return isDescending ? -1 : 1;
  if (b == null) return isDescending ? 1 : -1;
  return Number(a) - Number(b);
}

export default function (host: HTMLElement): GridApi<MuseumObject>[] {
  host.style.cssText += '; flex-direction: row; gap: 12px';
  const make = (headerName: string, comparator?: typeof blanksLast) => {
    const element = document.createElement('div');
    element.style.cssText = 'flex: 1; min-width: 0';
    host.append(element);
    return createGrid<MuseumObject>(element, {
      rowData: collection.slice(0, 9),
      columnDefs: [
        { field: 'year', headerName, width: 150, sort: 'asc', comparator },
        { field: 'title', flex: 1, minWidth: 120 },
      ],
    });
  };
  return [make('Default'), make('Blanks last', blanksLast)];
}
