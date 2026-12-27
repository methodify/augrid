import { createGrid, type ThemeSpec } from '@augrid/core';

const huts = [
  { id: 1, hut: 'Kestrel Col', altitude: 2740, beds: 48, open: 'Jun to Sep' },
  { id: 2, hut: 'Larch Terrace', altitude: 1985, beds: 72, open: 'All year' },
  { id: 3, hut: 'Glacier Foot', altitude: 2510, beds: 36, open: 'Jul to Sep' },
  { id: 4, hut: 'Marmot Spring', altitude: 2230, beds: 54, open: 'May to Oct' },
];

const THEMES: Record<string, ThemeSpec> = {
  'Built-in light': {},
  'Dark, one accent': {
    colorScheme: 'dark',
    params: { accentColor: '#2dd4bf', rangeSelectionBorderColor: '#2dd4bf', focusBorderColor: '#2dd4bf', rangeSelectionBackgroundColor: 'rgba(45, 212, 191, .16)' },
  },
  'Printed ledger': {
    params: {
      fontFamily: 'Georgia, serif',
      fontSize: '14px',
      backgroundColor: '#fbf6e9',
      oddRowBackgroundColor: '#fbf6e9',
      foregroundColor: '#3b2f20',
      headerBackgroundColor: '#fbf6e9',
      headerFontWeight: 400,
      headerForegroundColor: '#8c5a2b',
      borderColor: '#b99f78',
      rowBorderColor: '#e6d9bd',
      wrapperBorderRadius: '0',
      rangeSelectionBorderColor: '#8c5a2b',
      rangeSelectionBackgroundColor: 'rgba(140, 90, 43, .14)',
      focusBorderColor: '#8c5a2b',
    },
  },
  'Control room': {
    colorScheme: 'dark',
    density: 'compact',
    params: {
      fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
      backgroundColor: '#07140d',
      oddRowBackgroundColor: '#0b1d13',
      headerBackgroundColor: '#07140d',
      foregroundColor: '#8ff0b2',
      borderColor: '#1f5c39',
      rowBorderColor: 'transparent',
      wrapperBorderRadius: '2px',
      rangeSelectionBorderColor: '#ffd166',
      rangeSelectionBackgroundColor: 'rgba(255, 209, 102, .16)',
      focusBorderColor: '#ffd166',
    },
  },
};

export default function (host: HTMLElement): void {
  host.style.cssText += 'display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 16px; overflow: auto';
  for (const [name, theme] of Object.entries(THEMES)) {
    const figure = document.createElement('div');
    const label = document.createElement('div');
    label.textContent = name;
    label.style.cssText = 'font-size: 13px; margin-bottom: 4px';
    const el = document.createElement('div');
    el.style.height = '184px';
    figure.append(label, el);
    host.append(figure);

    const api = createGrid(el, {
      theme,
      rowData: huts,
      getRowId: (p) => String(p.data.id),
      columnDefs: [
        { field: 'hut', flex: 1.4 },
        { field: 'altitude', flex: 1, valueFormatter: (p) => `${p.value} m` },
        { field: 'beds', flex: 0.8 },
      ],
      defaultColDef: { suppressHeaderMenuButton: true },
      cellSelection: true,
    });
    api.addCellRange({ startRowIndex: 1, endRowIndex: 2, colIds: ['altitude', 'beds'] });
  }
}
