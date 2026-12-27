import { createGrid, type GridApi } from '@augrid/core';
import { labSamples, type LabSample } from '../data/lab-samples';

export default function (host: HTMLElement): GridApi<LabSample> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  // The announcement is visible here so you can follow it. Your app can hide it visually.
  bar.innerHTML = '<output role="status" aria-live="polite">Sort a column or press Enter on Report.</output>';
  const el = document.createElement('div');
  el.style.cssText = 'flex: 1; min-height: 0; --au-cell-mark-gutter: 14px';
  host.append(bar, el);
  const announce = (text: string) => (bar.querySelector('output')!.textContent = text);

  const report = (id: string) => announce(`Report requested for sample ${id}.`);
  const api = createGrid<LabSample>(el, {
    rowData: labSamples,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'id', headerName: 'Sample', width: 118 },
      { field: 'site.name', headerName: 'Site', width: 130 },
      { field: 'test', width: 110 },
      {
        field: 'result',
        width: 130,
        cellDataType: 'number',
        // Color is never the only signal: the state adds a mark with a name.
        cellState: (p) => (p.data?.result != null && p.data.result > p.data.limit ? 'over' : null),
        valueFormatter: (p) => (p.value == null ? 'Running' : `${p.value} ${p.data!.unit}`),
      },
      { field: 'analyst', flex: 1, minWidth: 135 },
      { colId: 'report', headerName: 'Action', width: 106, sortable: false, valueGetter: () => 'Report', cellStyle: { textDecoration: 'underline' } },
    ],
    cellStates: { over: { mark: 'M7 1H9V10H7Z M7 12H9V15H7Z', foreground: 'light-dark(#b42318, #ff9c8f)', markColor: 'currentColor', label: 'Over the limit' } },

    onSortChanged: (e) => {
      const [first] = e.sortModel;
      const name = first && api.getColumn(first.colId)?.getColDef().headerName;
      announce(first ? `Sorted by ${name ?? first.colId}, ${first.sort === 'asc' ? 'ascending' : 'descending'}.` : 'Sort removed.');
    },
    onCellClicked: (e) => {
      if (e.colId === 'report') report(e.node.id);
    },
  });

  // The grid has no option for its accessible name, so set it on the element.
  el.querySelector('.au-root')!.setAttribute('aria-label', 'Water samples');

  // Enter on the action cell does what a click does. The capture phase runs before the grid's own handler.
  el.addEventListener(
    'keydown',
    (e) => {
      const cell = api.getFocusedCell();
      if (e.key !== 'Enter' || cell?.colId !== 'report' || !(e.target as Element).closest('[data-au-col="report"]')) return;
      e.preventDefault();
      e.stopPropagation();
      report(api.getDisplayedRowAtIndex(cell.rowIndex)!.id);
    },
    true,
  );
  return api;
}
