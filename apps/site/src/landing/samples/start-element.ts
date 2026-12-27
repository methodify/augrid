interface Boarding { station: string; district: string; boardings: number }
declare const rowData: Boarding[];
// #show
import { defineAuGridElement, type AuGridElement } from '@augrid/core';

defineAuGridElement(); // registers <au-grid>

const grid = document.querySelector<AuGridElement>('au-grid')!;
grid.gridOptions = {
  columnDefs: [
    { field: 'station', filter: 'text' },
    { field: 'district', rowGroup: true },
    { field: 'boardings', aggFunc: 'sum', editable: true },
  ],
  rowData,
};
// #end
export {};
