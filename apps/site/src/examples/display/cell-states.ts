import { createGrid, type CellClassParams, type GridApi } from '@augrid/core';
import { LIMIT, MONTHS, points, type Result, type SamplingPoint } from '../data/water';

const result = (p: { data?: SamplingPoint; colDef: { colId?: string } }): Result | undefined =>
  p.data?.[p.colDef.colId as (typeof MONTHS)[number]];

/** Which states a cell has. How each one looks is defined once, below. */
function statesOf(p: CellClassParams<SamplingPoint>): string[] {
  const r = result(p);
  if (!r) return [];
  const states: string[] = [];
  if (r.value === null) states.push('missed');
  else if (r.value > LIMIT) states.push('over');
  else if (r.value > LIMIT * 0.85) states.push('near');
  if (r.corrected) states.push('corrected');
  if (r.note) states.push('note');
  if (!r.signedOff) states.push('draft');
  return states;
}

export default function (host: HTMLElement): GridApi<SamplingPoint> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  bar.innerHTML = '<label><input type="checkbox"> Show without color</label>';
  const el = document.createElement('div');
  el.style.cssText = 'flex: 1; min-height: 0';
  bar.querySelector('input')!.addEventListener('change', (e) => {
    el.style.filter = (e.target as HTMLInputElement).checked ? 'grayscale(1)' : '';
  });
  host.append(bar, el);

  // Room for the marks. The same as theme: { params: { cellMarkGutter: '12px' } }.
  el.style.setProperty('--au-cell-mark-gutter', '12px');
  el.style.setProperty('--au-cell-flag-size', '9px');

  return createGrid<SamplingPoint>(el, {
    rowData: points,
    getRowId: (p) => p.data.id,
    cellStates: {
      over: { mark: 'M8 2L15 14H1Z', markColor: 'light-dark(#b42318, #ff9a8d)', foreground: 'light-dark(#b42318, #ff9a8d)', label: 'Over the limit' },
      near: { mark: 'M1 6.5H15V9.5H1Z', markColor: 'light-dark(#8a5300, #f5c06b)', label: 'Near the limit' },
      missed: { hatch: true },
      corrected: { underline: 'light-dark(#5b6472, #a3adbd)' },
      note: { flag: true },
      draft: { ground: 'light-dark(#fff5d6, #38301a)' },
    },
    columnDefs: [
      { field: 'name', headerName: 'Nitrate, mg/L', pinned: 'left', width: 152, suppressHeaderMenuButton: true },
      ...MONTHS.map((m) => ({
        colId: m,
        headerName: m,
        width: 74,
        suppressHeaderMenuButton: true,
        cellDataType: 'number' as const,
        valueGetter: (p: { data?: SamplingPoint }) => p.data?.[m].value,
        valueFormatter: (p: { value: unknown }) => (p.value == null ? '' : Number(p.value).toFixed(1)),
        cellState: statesOf,
        tooltipValueGetter: (p: { data?: SamplingPoint }) =>
          p.data?.[m].note ?? (p.data?.[m].value === null ? 'No sample was taken.' : null),
      })),
    ],
    tooltipShowDelay: 200,
    cellSelection: true,
  });
}
