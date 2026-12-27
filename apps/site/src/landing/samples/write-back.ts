import { createGrid, type ColDef, type PendingValue } from '@augrid/core';
interface Stop { id: string; station: string }
declare const host: HTMLElement, apply: HTMLButtonElement, discard: HTMLButtonElement;
declare const rowData: Stop[], columnDefs: ColDef<Stop>[];
declare const server: {
  preview(rowId: string, colId: string, value: unknown): Promise<PendingValue[]>;
  save(): Promise<Stop[]>;
};
// #show
const api = createGrid<Stop>(host, {
  columnDefs,
  rowData,
  getRowId: (p) => p.data.id,
  readOnlyEdit: true,

  // Typing, pasting, and filling all arrive here.
  onCellEditRequest: async ({ node, colId, newValue }) => {
    const moved = await server.preview(node.id, colId, newValue);
    // [{ rowId, colId, value, from }]
    api.setPendingValues(moved);
  },
});

discard.onclick = () => api.clearPendingValues();

apply.onclick = async () => {
  const rows = await server.save();
  api.applyTransaction({ update: rows });
  api.clearPendingValues();
};
// #end
export {};
