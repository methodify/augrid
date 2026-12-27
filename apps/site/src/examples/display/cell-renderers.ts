import { createGrid, type CellRendererParams, type GridApi } from '@augrid/core';
import { jobs, type RenderJob } from '../data/render-jobs';

const COLORS = {
  Queued: 'light-dark(#5b6472, #a3adbd)',
  Rendering: 'light-dark(#1d5fd1, #7db0ff)',
  Done: 'light-dark(#1b7a43, #6fd39b)',
  Failed: 'light-dark(#b42318, #ff9a8d)',
};

function artist(p: CellRendererParams<RenderJob>) {
  const el = document.createElement('span');
  el.style.cssText = 'display:flex; align-items:center; gap:8px';
  const initials = document.createElement('span');
  initials.textContent = p.valueFormatted.split(' ').map((w) => w[0]).join('');
  initials.setAttribute('aria-hidden', 'true');
  initials.style.cssText =
    'width:22px; height:22px; border-radius:50%; font-size:10px; font-weight:600; display:grid; place-items:center;' +
    'color:#fff; background:#54627a';
  el.append(initials, p.valueFormatted);
  return el;
}

function status(p: CellRendererParams<RenderJob>) {
  const el = document.createElement('span');
  const color = COLORS[p.value as RenderJob['status']];
  el.textContent = p.valueFormatted;
  el.style.cssText = `padding:1px 8px; border-radius:99px; font-size:12px; color:${color}; border:1px solid ${color}`;
  return el;
}

/** Only failed jobs get a button. Returning null leaves the cell empty. */
function retry(p: CellRendererParams<RenderJob>) {
  if (p.data?.status !== 'Failed') return null;
  const button = document.createElement('button');
  button.textContent = 'Retry';
  button.addEventListener('click', () => {
    p.api.applyTransaction({ update: [{ ...p.data!, status: 'Queued', progress: 0 }] });
  });
  return button;
}

export default function (host: HTMLElement): GridApi<RenderJob> {
  return createGrid<RenderJob>(host, {
    rowData: jobs,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'shot', flex: 2, minWidth: 170 },
      { field: 'artist', flex: 2, minWidth: 160, cellRenderer: artist },
      { field: 'status', width: 130, cellRenderer: status },
      { field: 'frames', width: 120 },
      { colId: 'action', headerName: '', width: 90, sortable: false, cellRenderer: retry },
    ],
  });
}
