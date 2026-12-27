import { createGrid, type GridApi } from '@augrid/core';
import { reservoirs, type Reservoir } from '../data/reservoirs';

export default function (host: HTMLElement): GridApi<Reservoir> {
  const log = document.createElement('div');
  log.className = 'example-bar';
  const element = document.createElement('div');
  element.style.cssText = 'flex: 1; min-height: 0';
  host.append(log, element);

  const say = (text: string) => (log.textContent = text);
  say('Edit a cell in the Full column. Type 50% or 0.5.');

  let parsed = '';
  return createGrid<Reservoir>(element, {
    // Copies, because edits write to the row objects.
    rowData: reservoirs.map((r) => ({ ...r })),
    getRowId: (p) => p.data.id,
    singleClickEdit: true,
    columnDefs: [
      { field: 'name', headerName: 'Reservoir', width: 150 },
      { field: 'capacity', headerName: 'Capacity (GL)', width: 160 },
      { field: 'stored', headerName: 'Stored (GL)', width: 150 },
      {
        colId: 'full',
        headerName: 'Full',
        width: 130,
        editable: true,
        cellDataType: 'number',
        // Row → value
        valueGetter: (p) => (p.data ? p.data.stored / p.data.capacity : null),
        // Value → text
        valueFormatter: (p) => (p.value == null ? '' : `${Math.round(Number(p.value) * 100)}%`),
        // What the person typed → value
        valueParser: (p) => {
          const text = String(p.newValue).trim();
          const n = parseFloat(text);
          const value = Number.isNaN(n) ? p.oldValue : text.endsWith('%') || n > 1 ? n / 100 : n;
          parsed = `Parser: "${text}" → ${value}.`;
          return value;
        },
        // Value → row
        valueSetter: (p) => {
          const share = Number(p.newValue);
          if (!p.data || share < 0 || share > 1) return false;
          p.data.stored = Math.round(p.data.capacity * share);
          say(`${parsed} Setter: stored = ${p.data.stored} GL.`);
          return true;
        },
      },
    ],
  });
}
