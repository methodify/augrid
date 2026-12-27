import { createGrid, type GridApi } from '@augrid/core';
import { stations, type Station } from '../data/stations';

export default function (host: HTMLElement): GridApi<Station> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  bar.innerHTML = `
    <button type="button">Download CSV</button>
    <label><input type="checkbox" name="raw" /> Raw values</label>
    <label><input type="checkbox" name="unsafe" /> Leave formulas alone</label>`;
  const el = document.createElement('div');
  el.style.cssText = 'flex: 1; min-height: 0';
  const preview = document.createElement('pre');
  preview.style.cssText = 'height: 150px; overflow: auto; margin: 8px 0 0; font-size: 12px';
  preview.tabIndex = 0;
  preview.setAttribute('aria-label', 'CSV preview');
  host.append(bar, el, preview);
  const checked = (name: string) => bar.querySelector<HTMLInputElement>(`[name="${name}"]`)!.checked;

  const params = () => ({
    fileName: 'stations.csv',
    useFormattedValues: !checked('raw'),
    suppressFormulaEscaping: checked('unsafe'),
  });
  const showPreview = () => (preview.textContent = api.getDataAsCsv(params()));

  const api = createGrid<Station>(el, {
    rowData: stations,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'name', headerName: 'Station', width: 160 },
      { field: 'steward', width: 150 },
      { field: 'fees', width: 120, valueFormatter: (p) => `$${Number(p.value).toFixed(2)}` },
      { field: 'uptime', width: 110, valueFormatter: (p) => `${(Number(p.value) * 100).toFixed(1)}%` },
      { field: 'note', width: 220 },
    ],
  });

  api.addEventListener('modelUpdated', showPreview);
  bar.addEventListener('change', showPreview);
  bar.querySelector('button')!.addEventListener('click', () => api.exportDataAsCsv(params()));
  showPreview();
  return api;
}
