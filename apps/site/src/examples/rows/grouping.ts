import { createGrid, type AggFunc, type GridApi } from '@augrid/core';
import { sites, type Site } from '../data/power';

interface Load {
  produced: number;
  possible: number;
}

/** Adds up both halves of the ratio, so a large site counts for more than a small one. */
const combineLoad: AggFunc<Site> = ({ values }) =>
  (values as Load[]).reduce((sum, v) => ({ produced: sum.produced + v.produced, possible: sum.possible + v.possible }), {
    produced: 0,
    possible: 0,
  });
const share = (v: unknown) => (v ? (v as Load).produced / (v as Load).possible : 0);

export default function (host: HTMLElement): GridApi<Site> {
  return createGrid<Site>(host, {
    rowData: sites,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'country', rowGroup: true },
      { field: 'source', rowGroup: true },
      { field: 'opened', width: 110 },
      { field: 'capacity', headerName: 'Capacity (MW)', width: 150, aggFunc: 'sum' },
      { field: 'output', headerName: 'Output (GWh)', width: 150, aggFunc: 'sum' },
      {
        colId: 'load',
        headerName: 'Load factor',
        width: 130,
        cellDataType: 'number',
        valueGetter: (p) => p.data && { produced: p.data.output, possible: p.data.capacity * 8.76 },
        aggFunc: combineLoad,
        valueFormatter: (p) => `${(share(p.value) * 100).toFixed(1)}%`,
        comparator: (a, b) => share(a) - share(b),
      },
    ],
    autoGroupColumnDef: {
      headerName: 'Site',
      width: 240,
      cellRendererParams: {
        // Leaf rows show the site name here, so it needs no column of its own.
        innerRenderer: (p: { data?: Site; node: { group: boolean } }) => (p.node.group ? null : p.data!.name),
      },
    },
    groupDefaultExpanded: 1,
    grandTotalRow: 'bottom',
    suppressAggFuncInHeader: true,
  });
}
