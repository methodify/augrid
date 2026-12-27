import { createGrid, type CellRendererComp, type CellRendererParams, type GridApi } from '@augrid/core';
import { jobs, type RenderJob } from '../data/render-jobs';

/** Keeps its element between updates, so the CSS transition has something to animate. */
class ProgressBar implements CellRendererComp<RenderJob> {
  private bar = document.createElement('div');
  private text = document.createElement('span');

  init(p: CellRendererParams<RenderJob>) {
    const root = document.createElement('div');
    root.style.cssText = 'display:flex; align-items:center; gap:10px; width:100%';
    const track = document.createElement('div');
    track.style.cssText = 'flex:1; height:8px; border-radius:4px; background:rgba(127,137,155,.25); overflow:hidden';
    this.bar.style.cssText =
      'height:100%; width:100%; transform-origin:left; background:var(--au-accent-color); transition:transform .9s ease-out';
    this.text.style.cssText = 'width:38px; text-align:right; font-variant-numeric:tabular-nums';
    track.append(this.bar);
    root.append(track, this.text);
    this.refresh(p);
    return root;
  }

  refresh(p: CellRendererParams<RenderJob>) {
    this.bar.style.transform = `scaleX(${Number(p.value)})`;
    this.text.textContent = p.valueFormatted;
    return true; // handled in place: keep this element
  }
}

export default function (host: HTMLElement): GridApi<RenderJob> {
  let running = jobs.filter((j) => j.status === 'Rendering' || j.status === 'Queued');
  const api = createGrid<RenderJob>(host, {
    rowData: running,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'shot', flex: 1, minWidth: 180 },
      { field: 'artist', width: 150 },
      {
        field: 'progress',
        flex: 1,
        minWidth: 220,
        cellRenderer: ProgressBar,
        valueFormatter: (p) => `${Math.round(Number(p.value) * 100)}%`,
      },
    ],
  });

  const timer = setInterval(() => {
    if (api.isDestroyed()) return clearInterval(timer);
    running = running.map((j, i) => ({ ...j, progress: j.progress >= 1 ? 0 : Math.min(1, j.progress + 0.04 + i * 0.015) }));
    api.applyTransaction({ update: running });
  }, 1000);
  return api;
}
