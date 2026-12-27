import { createGrid } from '@augrid/core';

/** Your design system's variables, one set for each brand. */
const css = `
.brand { --font: ui-sans-serif, system-ui, sans-serif; --surface: #ffffff; --ink: #1c2430; --line: #d5dbe5; --brand: #0f766e; --brand-soft: #d7f0ec; --panel: #eef6f5; }
.brand[data-brand="plum"] { --font: Georgia, serif; --surface: #fdfaff; --ink: #2c1f38; --line: #ddcfe8; --brand: #86198f; --brand-soft: #f5dcf8; --panel: #f7edfb; }
.brand[data-brand="night"] { --surface: #14161f; --ink: #e6e8f2; --line: #343a4f; --brand: #a5b4fc; --brand-soft: #2b3157; --panel: #1b1e2b;
  color-scheme: dark; }`;

const rowData = [
  { id: 1, workshop: 'Letterpress basics', tutor: 'Amara Lindqvist', places: 8 },
  { id: 2, workshop: 'Spoon carving', tutor: 'Joaquín Teller', places: 6 },
  { id: 3, workshop: 'Bookbinding', tutor: 'Hana Whitlock', places: 10 },
  { id: 4, workshop: 'Natural dyes', tutor: 'Priya Castellan', places: 7 },
  { id: 5, workshop: 'Wheel throwing', tutor: 'Emeka Sorensen', places: 5 },
];

export default function (host: HTMLElement): void {
  const style = document.createElement('style');
  style.textContent = css;
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  bar.innerHTML = `<label>Brand <select><option>teal</option><option>plum</option><option>night</option></select></label>`;
  const el = document.createElement('div');
  el.className = 'brand';
  el.style.cssText = 'flex: 1; min-height: 0';
  host.append(style, bar, el);

  // The grid is created once. Switching brand only changes the variables.
  const api = createGrid(el, {
    theme: {
      params: {
        fontFamily: 'var(--font)',
        backgroundColor: 'var(--surface)',
        oddRowBackgroundColor: 'var(--surface)',
        foregroundColor: 'var(--ink)',
        borderColor: 'var(--line)',
        rowBorderColor: 'var(--line)',
        headerBackgroundColor: 'var(--panel)',
        headerForegroundColor: 'var(--brand)',
        accentColor: 'var(--brand)',
        rowHoverColor: 'var(--panel)',
        selectedRowBackgroundColor: 'var(--brand-soft)',
      },
    },
    rowData,
    getRowId: (p) => String(p.data.id),
    rowSelection: { mode: 'multiRow', checkboxes: true },
    columnDefs: [
      { field: 'workshop', flex: 1 },
      { field: 'tutor', flex: 1 },
      { field: 'places', width: 100 },
    ],
  });
  api.getRowNode('2')?.setSelected(true);
  bar.querySelector('select')!.addEventListener('change', (e) => {
    el.dataset.brand = (e.target as HTMLSelectElement).value;
  });
}
