import { createGrid, type GridApi } from '@augrid/core';
import { stations, type Station } from '../data/stations';

export default function (host: HTMLElement): GridApi<Station> {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  bar.setAttribute('role', 'search');
  bar.innerHTML = `
    <input type="search" aria-label="Find in grid" placeholder="Find in grid" />
    <button type="button" data-step="previous">Previous</button>
    <button type="button" data-step="next">Next</button>
    <output></output>`;
  const el = document.createElement('div');
  el.style.cssText = 'flex: 1; min-height: 0';
  host.append(bar, el);
  const input = bar.querySelector('input')!;
  const counter = bar.querySelector('output')!;

  const api = createGrid<Station>(el, {
    rowData: stations,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'name', headerName: 'Station', width: 170 },
      { field: 'district', width: 130 },
      { field: 'steward', width: 160 },
      { field: 'opened', width: 140 },
      { field: 'note', width: 220 },
    ],
    onFindChanged: ({ text, totalMatches, activeIndex }) => {
      const position = activeIndex < 0 ? `${totalMatches} matches` : `${activeIndex + 1} of ${totalMatches}`;
      counter.textContent = text === '' ? '' : totalMatches === 0 ? 'No matches' : position;
    },
  });

  const step = (backwards: boolean) => {
    if (backwards) api.findPrevious();
    else api.findNext();
  };
  input.addEventListener('input', () => api.setFindText(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      step(e.shiftKey);
      // The grid focuses the match in the next frame. Take focus back after that, to keep typing.
      requestAnimationFrame(() => input.focus());
    } else if (e.key === 'Escape') {
      input.value = '';
      api.clearFind();
    }
  });
  bar.addEventListener('click', (e) => {
    const button = (e.target as HTMLElement).closest<HTMLElement>('[data-step]');
    if (button) step(button.dataset.step === 'previous');
  });

  input.value = 'harbor';
  api.setFindText(input.value);
  return api;
}
