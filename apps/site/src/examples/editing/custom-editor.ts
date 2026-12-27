import { createGrid, type CellEditorComp, type CellEditorParams, type GridApi } from '@augrid/core';
import { formatDay, makeShifts, type Shift } from '../data/crew';

/** Hours in half-hour steps: buttons, or the up and down arrow keys. */
class HoursEditor implements CellEditorComp<Shift> {
  private root = document.createElement('div');
  private input = document.createElement('input');

  init(params: CellEditorParams<Shift>): void {
    const { step } = params.colParams as { step: number };
    this.input.size = 4;
    // A key that opened the editor replaces the value, as in the built-in editors.
    this.input.value = params.eventKey ?? String(params.value ?? '');
    const change = (by: number) => {
      this.input.value = String(Math.max(0, Number(this.input.value) + by));
    };
    const button = (label: string, by: number) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', () => change(by));
      return b;
    };
    this.root.style.cssText = 'display: flex; gap: 4px; padding: 4px';
    this.root.append(button('−', -step), this.input, button('+', step));
    this.root.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      change(e.key === 'ArrowUp' ? step : -step);
    });
  }

  getGui() { return this.root; }
  getValue() { return this.input.value; }
  isPopup() { return true; }
  afterGuiAttached() { this.input.focus(); }
  focusIn() { this.input.focus(); }
  /** Not a number: close the editor and keep the old value. */
  isCancelAfterEnd() { return this.input.value.trim() === '' || Number.isNaN(Number(this.input.value)); }
}

export default function (host: HTMLElement): GridApi<Shift> {
  return createGrid<Shift>(host, {
    rowData: makeShifts(),
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'person', width: 190 },
      { field: 'role', width: 150 },
      { field: 'day', width: 140, valueFormatter: (p) => formatDay(p.value) },
      { field: 'hours', width: 120, editable: true, cellEditor: HoursEditor, cellEditorParams: { step: 0.5 } },
    ],
  });
}
