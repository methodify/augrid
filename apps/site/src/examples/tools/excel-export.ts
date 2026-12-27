import { createGrid, type GridApi } from '@augrid/core';
import { stations, type Station } from '../data/stations';

export default function (host: HTMLElement): GridApi<Station> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  bar.innerHTML = `
    <button type="button" data-file="view">Download this view</button>
    <button type="button" data-file="sheets">Download one sheet per district</button>
    <label><input type="checkbox" checked /> Native sparklines</label>`;
  const el = document.createElement('div');
  el.style.cssText = 'flex: 1; min-height: 0';
  host.append(bar, el);
  const sparklines = bar.querySelector('input')!;

  const api = createGrid<Station>(el, {
    rowData: stations,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'name', headerName: 'Station', pinned: 'left', width: 160 },
      { field: 'district', width: 120, filter: 'set' },
      { field: 'trips', width: 100, excelNumberFormat: '#,##0' },
      { field: 'weekly', headerName: 'Last 10 weeks', width: 150, sparkline: { type: 'line' } },
      { field: 'fees', width: 110, valueFormatter: (p) => Number(p.value).toFixed(2), excelNumberFormat: '#,##0.00' },
      { field: 'uptime', width: 110, valueFormatter: (p) => `${(Number(p.value) * 100).toFixed(1)}%`, excelNumberFormat: '0.0%' },
      { field: 'opened', width: 120 },
    ],
  });

  const downloadView = () =>
    api.exportDataAsExcel({ fileName: 'stations.xlsx', sheetName: 'Stations', nativeSparklines: sparklines.checked });

  const downloadDistricts = () => {
    const before = api.getColumnFilterModel('district');
    const sheets = ['Center', 'Harbor', 'Hilltop', 'Northfield'].map((district) => {
      api.setColumnFilterModel('district', { filterType: 'set', values: [district] });
      return api.getSheetDataForExcel({ sheetName: district, nativeSparklines: sparklines.checked });
    });
    api.setColumnFilterModel('district', before);
    return api.exportMultipleSheetsAsExcel({ fileName: 'stations-by-district.xlsx', sheets });
  };

  bar.querySelector('[data-file="view"]')!.addEventListener('click', downloadView);
  bar.querySelector('[data-file="sheets"]')!.addEventListener('click', downloadDistricts);
  return api;
}
