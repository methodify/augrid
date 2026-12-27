import { createGrid, type GridApi, type PendingValue } from '@augrid/core';
import { savePlan, shifts, type Shift } from '../data/shifts';

export default function (host: HTMLElement): GridApi<Shift> {
  const bar = host.appendChild(document.createElement('div'));
  bar.className = 'example-bar';
  bar.textContent = 'Double-click an hours cell, type a new total, and press Enter.';
  const el = host.appendChild(document.createElement('div'));
  el.style.cssText = 'flex: 1; min-height: 0';
  const saving = new Set<PendingValue>();

  return createGrid<Shift>(el, {
    rowData: shifts,
    getRowId: (p) => p.data.id,
    pivotMode: true,
    columnDefs: [
      { field: 'ward', rowGroup: true },
      { field: 'role', rowGroup: true },
      { field: 'week', pivot: true },
      { field: 'hours', width: 100, aggFunc: 'sum', editable: true },
      { field: 'cost', width: 110, aggFunc: 'sum', valueFormatter: (p) => Number(p.value).toLocaleString('en-US') },
    ],
    autoGroupColumnDef: { headerName: 'Ward and role', width: 200, pinned: 'left' },
    groupDefaultExpanded: -1,
    suppressAggFuncInHeader: true,
    onCellEditRequest: async (e) => {
      const cell = e.pivot!;
      const rows = cell.getLeafRows();
      if (typeof e.newValue !== 'number' || rows.length === 0) return;
      const where = [...cell.rowKeys, ...cell.pivotKeys].map((k) => k.key).join(', ');
      bar.textContent = `Saving ${e.newValue} ${cell.valueColId} for ${where}: ${rows.length} rows…`;

      // Show the typed number in the cell until the server answers.
      const preview = { rowId: e.node.id, colId: e.colId, value: e.newValue, from: e.oldValue };
      saving.add(preview);
      e.api.setPendingValues([...saving]);
      const changed = await savePlan(rows, e.newValue);
      saving.delete(preview);
      e.api.setPendingValues([...saving]);
      e.api.applyTransaction({ update: changed });
      bar.textContent = `Saved ${where}: ${changed.map((s) => `${s.person} ${s.hours}`).join(', ')}.`;
    },
  });
}
