import { createGrid, type ColDef, type GridApi, type PendingValue } from '@augrid/core';
import { makeDepartments, WEEKS, type Department, type Week } from '../data/crew';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Stands in for your API. Each department has a fixed total, so one change moves the weeks after it. */
function fakeServer() {
  const rows = makeDepartments();
  return {
    async rows() {
      await wait(400);
      return rows.map((r) => ({ ...r }));
    },
    async preview(id: string, week: Week, value: number): Promise<PendingValue[]> {
      await wait(250);
      const row = rows.find((r) => r.id === id)!;
      const later = WEEKS.slice(WEEKS.indexOf(week) + 1);
      let left = row[week]! - value;
      const moved: PendingValue[] = [{ rowId: id, colId: week, value, from: row[week] }];
      later.forEach((w, i) => {
        const change = Math.max(-row[w]!, Math.round(left / (later.length - i)));
        left -= change;
        if (change) moved.push({ rowId: id, colId: w, value: row[w]! + change, from: row[w] });
      });
      return moved;
    },
    async apply(moved: PendingValue[]) {
      await wait(400);
      for (const m of moved) rows.find((r) => r.id === m.rowId)![m.colId as Week] = m.value as number;
    },
  };
}

export default function (host: HTMLElement): GridApi<Department> {
  host.innerHTML = `
    <div class="example-bar">
      <button type="button" data-do="apply">Apply</button>
      <button type="button" data-do="cancel">Cancel</button>
      <output role="status">Loading…</output>
    </div>
    <div style="flex: 1; min-height: 0; --au-cell-mark-gutter: 14px"></div>`; // room for the up and down marks
  const apply = host.querySelector<HTMLButtonElement>('[data-do=apply]')!;
  const cancel = host.querySelector<HTMLButtonElement>('[data-do=cancel]')!;
  const say = (text: string) => { host.querySelector('output')!.textContent = text; };

  const server = fakeServer();
  let moved: PendingValue[] = [];
  let latest = 0;

  const api = createGrid<Department>(host.lastElementChild as HTMLElement, {
    rowModelType: 'serverSide',
    serverSideDatasource: {
      getRows: (p) => void server.rows().then((rows) => p.success({ rowData: rows, rowCount: rows.length }), () => p.fail()),
    },
    getRowId: (p) => p.data.id,
    suppressHeaderMenuButton: true,
    columnDefs: [
      { field: 'department', pinned: 'left', width: 150 },
      ...WEEKS.map((week, i): ColDef<Department> => ({
        field: week,
        headerName: `Week ${i + 1}`,
        width: 88,
        editable: true,
        cellDataType: 'number',
        tooltipValueGetter: (p) => (p.pending ? `${p.pending.from} → ${p.pending.value}` : null),
      })),
    ],
    readOnlyEdit: true,
    validateEdit: ({ newValue }) => (typeof newValue === 'number' && newValue >= 0 ? null : 'Enter 0 or more hours.'),
    onCellEditRejected: (e) => say(e.error),
    onCellEditRequest: async (e) => {
      const mine = ++latest;
      const result = await server.preview(e.node.id, e.colId as Week, e.newValue as number);
      if (mine !== latest) return; // a newer edit is being previewed
      moved = result;
      api.setPendingValues(moved);
    },
    onPendingValuesChanged: ({ summary: { count, up, down } }) => {
      apply.disabled = cancel.disabled = count === 0;
      say(count ? `${count} cells change: ${up} up, ${down} down. Not applied yet.` : 'Edit any week to preview it.');
    },
  });
  apply.disabled = cancel.disabled = true;

  cancel.addEventListener('click', () => api.clearPendingValues());
  apply.addEventListener('click', async () => {
    apply.disabled = cancel.disabled = true;
    say('Applying…');
    await server.apply(moved);
    const { status } = await api.refreshServerSideStore();
    // The new rows are in the grid but not painted, so both changes appear at once.
    if (status === 'complete') api.clearPendingValues();
    else say('Applied, but the new rows did not load. Refresh to see them.');
  });

  // Start with an edit in progress.
  const start = () => {
    api.removeEventListener('modelUpdated', start);
    api.getRowNode('carpentry')?.setDataValue('w3', 60, 'edit');
  };
  api.addEventListener('modelUpdated', start);
  return api;
}
