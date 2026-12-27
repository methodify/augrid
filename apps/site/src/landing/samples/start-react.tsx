interface Boarding { station: string; district: string; boardings: number }
// #show
import { AuGrid } from '@augrid/react';
import type { ColDef } from '@augrid/core';

const columnDefs: ColDef<Boarding>[] = [
  { field: 'station', filter: 'text' },
  { field: 'district', rowGroup: true },
  { field: 'boardings', aggFunc: 'sum', editable: true },
];
const cellSelection = { handle: 'fill' } as const;

export const Boardings = (props: {
  rows: Boarding[];
  save: (row?: Boarding) => void;
}) => (
  <AuGrid<Boarding>
    style={{ height: 480 }}
    rowData={props.rows}
    columnDefs={columnDefs}
    cellSelection={cellSelection}
    onCellValueChanged={(e) => props.save(e.data)}
  />
);
// #end
