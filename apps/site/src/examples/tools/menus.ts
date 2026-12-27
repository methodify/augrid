import { createGrid, type GridApi } from '@augrid/core';
import { makeStations, type Station } from '../data/stations';

export default function (host: HTMLElement): GridApi<Station> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  bar.textContent = 'Last action: none';
  const el = document.createElement('div');
  el.style.cssText = 'flex: 1; min-height: 0';
  host.append(bar, el);

  return createGrid<Station>(el, {
    rowData: makeStations(48),
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'name', headerName: 'Station', width: 170 },
      { field: 'district', width: 130 },
      { field: 'status', width: 120 },
      { field: 'docks', width: 110, editable: true },
      { field: 'trips', width: 110 },
      { field: 'steward', width: 160 },
    ],
    cellSelection: true,
    undoRedoCellEditing: true,
    getContextMenuItems: ({ node, value, defaultItems }) => {
      const station = node?.data;
      if (!node || !station) return defaultItems;
      const setStatus = (status: Station['status']) => ({
        name: status,
        checked: station.status === status,
        action: () => {
          node.setDataValue('status', status);
          bar.textContent = `Last action: ${station.name} is now ${status}`;
        },
      });
      return [
        {
          name: `Report a problem at ${station.name}`,
          icon: '!',
          action: () => (bar.textContent = `Last action: reported ${station.name} (cell value: ${value})`),
        },
        { name: 'Set status', subMenu: [setStatus('Open'), setStatus('Repair'), setStatus('Closed')] },
        'separator',
        ...defaultItems,
      ];
    },
    // Select the cell under the pointer, so Copy, Cut, and Paste act on it.
    onCellContextMenu: ({ api, rowIndex, colId }) => {
      const selected = api.getCellRanges().some(
        (r) =>
          r.colIds.includes(colId) &&
          rowIndex >= Math.min(r.startRowIndex, r.endRowIndex) &&
          rowIndex <= Math.max(r.startRowIndex, r.endRowIndex),
      );
      if (selected) return;
      api.clearCellSelection();
      api.addCellRange({ startRowIndex: rowIndex, endRowIndex: rowIndex, colIds: [colId] });
    },
  });
}
