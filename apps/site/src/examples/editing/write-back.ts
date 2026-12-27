import { createGrid, type CellEditRequestEvent, type ColDef, type GridApi, type PendingValue } from '@augrid/core';
import { makeDepartments, WEEKS, type Department, type Week } from '../data/crew';

/** Stands in for your API: slow, and with rules of its own. */
function fakeServer(rows: Department[]) {
  let calls = 0;
  return async function save(id: string, week: Week, value: unknown): Promise<Department> {
    await new Promise((done) => setTimeout(done, 700 + (calls++ % 3) * 500));
    if (week === 'w1') throw new Error('week 1 is closed');
    if (typeof value !== 'number' || value < 0) throw new Error('hours must be a number');
    if (value > 60) throw new Error('60 hours is the limit');
    const row = rows.find((r) => r.id === id)!;
    row[week] = value;
    return { ...row };
  };
}

export default function (host: HTMLElement): GridApi<Department> {
  const narrow = host.clientWidth < 560;
  host.innerHTML = `
    <div style="flex: 1; min-height: 0; display: flex; gap: 12px; flex-direction: ${narrow ? 'column' : 'row'}">
      <div style="flex: 3; min-width: 0; min-height: 0"></div>
      <ol aria-label="Event log" style="flex: 2; min-width: 0; min-height: 0; overflow: auto; margin: 0; padding: 0; list-style: none; font-size: 13px"></ol>
    </div>`;
  const [gridEl, logEl] = host.firstElementChild!.children as unknown as [HTMLElement, HTMLElement];

  const save = fakeServer(makeDepartments());
  const saving = new Map<string, PendingValue>();
  const showSaving = () => api.setPendingValues([...saving.values()]);

  const api = createGrid<Department>(gridEl, {
    rowData: makeDepartments(),
    getRowId: (p) => p.data.id,
    suppressHeaderMenuButton: true,
    columnDefs: [
      { field: 'department', pinned: 'left', width: 140 },
      ...WEEKS.map((week, i): ColDef<Department> => ({ field: week, headerName: `Week ${i + 1}`, width: 84, editable: true })),
    ],
    cellSelection: { handle: true },
    readOnlyEdit: true,
    onCellEditRequest: request,
  });

  async function request(e: CellEditRequestEvent<Department>) {
    const line = document.createElement('li');
    const what = `${e.data!.department}, ${e.column.getHeaderName()}: ${e.oldValue ?? 'empty'} → ${e.newValue ?? 'empty'} (${e.source})`;
    const log = (state: string) => { line.textContent = `${what} ${state}`; };
    log('saving…');
    logEl.prepend(line);

    // Show the requested value while the server decides.
    const cell = `${e.node.id}/${e.colId}`;
    const entry = { rowId: e.node.id, colId: e.colId, value: e.newValue, from: e.oldValue };
    saving.set(cell, entry);
    showSaving();
    try {
      const row = await save(e.node.id, e.colId as Week, e.newValue);
      if (api.isDestroyed()) return;
      api.applyTransaction({ update: [row] }); // the server's row, not the typed value
      log('saved');
    } catch (err) {
      log(`rejected: ${(err as Error).message}`);
    }
    if (saving.get(cell) === entry) saving.delete(cell); // unless a newer edit took over
    showSaving();
  }

  // Two edits to start with: one the server accepts, one it refuses.
  api.getRowNode('lighting')!.setDataValue('w3', 44, 'edit');
  api.getRowNode('sound')!.setDataValue('w2', 75, 'edit');
  return api;
}
