import { createGrid, type CellRendererComp, type CellRendererParams, type GridApi } from '@augrid/core';
import { voyages, type Station, type Voyage } from '../data/voyages';

/** A second grid inside the panel. The class form gives us `destroy`, to clean it up. */
class StationGrid implements CellRendererComp<Voyage> {
  private grid?: GridApi<Station>;

  init(params: CellRendererParams<Voyage>): HTMLElement {
    const panel = document.createElement('div');
    panel.style.cssText = 'width: 100%; height: 100%; padding: 8px 12px 12px 36px; box-sizing: border-box';
    // Keep clicks in the panel from also counting as clicks on a row of the outer grid.
    panel.addEventListener('click', (e) => e.stopPropagation());
    this.grid = createGrid<Station>(panel, {
      rowData: params.data!.stations,
      theme: params.api.getGridOption('theme'),
      columnDefs: [
        { field: 'station', flex: 1, minWidth: 120 },
        { field: 'depth', headerName: 'Depth (m)', width: 120 },
        { field: 'temperature', headerName: 'Water (°C)', width: 120 },
        { field: 'samples', width: 110 },
      ],
    });
    return panel;
  }

  destroy(): void {
    this.grid?.destroy();
  }
}

export default function (host: HTMLElement): GridApi<Voyage> {
  const api = createGrid<Voyage>(host, {
    rowData: voyages,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'id', headerName: 'Voyage', width: 130 },
      { field: 'ship', width: 120 },
      { field: 'lead', width: 170 },
      { field: 'sea', width: 160 },
      { field: 'departed', width: 130 },
      { field: 'days', width: 90 },
    ],
    masterDetail: true,
    detailCellRenderer: StationGrid,
    detailRowHeight: (p) => 76 + (p.data?.stations.length ?? 0) * 34,
    isRowMaster: (voyage) => !!voyage && voyage.stations.length > 0,
  });
  api.getRowNode('V-118')?.setExpanded(true);
  return api;
}
