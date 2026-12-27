import { createGrid, type GridApi } from '@augrid/core';
import { collection, type Condition, type MuseumObject } from '../data/collection';

const RANK: Record<Condition, number> = { Poor: 0, Fair: 1, Good: 2, Excellent: 3 };

export default function (host: HTMLElement): GridApi<MuseumObject> {
  return createGrid<MuseumObject>(host, {
    rowData: collection,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'title', width: 230 },
      {
        field: 'condition',
        width: 160,
        sort: 'desc',
        sortIndex: 0,
        // Poor, Fair, Good, Excellent instead of alphabetical order.
        comparator: (a, b) => RANK[a as Condition] - RANK[b as Condition],
      },
      { field: 'year', width: 110, sort: 'asc', sortIndex: 1 },
      { field: 'maker', width: 160 },
      { field: 'acquired', width: 140 },
    ],
  });
}
