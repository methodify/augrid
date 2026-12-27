interface Boarding { station: string; district: string; boardings: number }
declare const rowData: Boarding[];
// #show
import { createGrid } from '@augrid/core';

const host = document.querySelector<HTMLElement>('#grid')!;

const api = createGrid(host, {
  columnDefs: [
    { field: 'station', filter: 'text' },
    { field: 'district', rowGroup: true },
    { field: 'boardings', aggFunc: 'sum', editable: true },
  ],
  rowData,
  cellSelection: { handle: 'fill' },
  undoRedoCellEditing: true,
});
// #end
export { api };
