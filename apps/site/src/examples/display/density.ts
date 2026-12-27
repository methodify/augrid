import { createGrid, type ThemeSpec } from '@augrid/core';

const rowData = ['Oboe', 'Bassoon', 'French horn', 'Viola', 'Celesta', 'Harp', 'Timpani', 'Double bass', 'Piccolo'].map(
  (instrument, i) => ({ instrument, chairs: [3, 3, 5, 12, 1, 2, 1, 8, 1][i]! }),
);
const DENSITIES: ThemeSpec['density'][] = ['compact', 'normal', 'comfortable'];
const dark = document.documentElement.dataset.theme === 'dark';

export default function (host: HTMLElement): void {
  host.style.cssText += 'display: grid; grid-template-columns: repeat(3, minmax(200px, 1fr)); gap: 16px; overflow: auto';
  for (const density of DENSITIES) {
    const column = document.createElement('div');
    column.style.cssText = 'display: flex; flex-direction: column';
    const label = document.createElement('div');
    label.textContent = density!;
    label.style.cssText = 'font-size: 13px; margin-bottom: 4px';
    const el = document.createElement('div');
    el.style.cssText = 'flex: 1; min-height: 0';
    column.append(label, el);
    host.append(column);

    createGrid(el, {
      theme: { density, colorScheme: dark ? 'dark' : 'light' },
      rowData,
      defaultColDef: { suppressHeaderMenuButton: true },
      columnDefs: [{ field: 'instrument', flex: 3 }, { field: 'chairs', flex: 2 }],
    });
  }
}
