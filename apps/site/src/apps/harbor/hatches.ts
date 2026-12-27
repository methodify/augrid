import { createGrid } from '@augrid/core';
import type { CellRendererComp, CellRendererParams, ColDef, GridApi, ThemeSpec } from '@augrid/core';
import type { Board } from './board';
import { berthOf, planOf, stamp } from './plan';
import type { Vessel, WorkPackage } from './plan';
import { hatchStrip, stripHeader, workScale } from './strip';

/** What the hatch grids need from the application. */
export interface Desk {
  board: Board;
  theme: () => ThemeSpec;
  /** Applies an edit made in a hatch grid. */
  edit: (vessel: Vessel, what: string, fn: () => void) => void;
  tell: (message: string) => void;
  open: Set<Hatches>;
}

export const HATCH_ROW = 28;
export const hatchesHeight = (v: Vessel | undefined) => 34 + HATCH_ROW * (v?.packages.length ?? 0) + 34 + 18;
const stop = (e: Event) => e.stopPropagation();

/** The work packages of one ship, in a grid of their own under its row. */
export class Hatches implements CellRendererComp<Vessel> {
  private api!: GridApi<WorkPackage>;
  private desk!: Desk;
  private ship!: Vessel;
  private note = document.createElement('p');

  init(p: CellRendererParams<Vessel>): HTMLElement {
    this.desk = p.context as Desk;
    this.ship = p.data!;
    const host = document.createElement('div');
    host.className = 'harbor-hatches';
    const box = document.createElement('div');
    host.append(this.note, box);
    // Keys and clicks belong to this grid, not to the one around it.
    for (const t of ['keydown', 'mousedown', 'click', 'dblclick', 'contextmenu']) host.addEventListener(t, stop);
    const settled = this.ship.sailed != null;
    this.api = createGrid<WorkPackage>(box, {
      columnDefs: this.columns(settled),
      defaultColDef: { sortable: false, resizable: false, suppressHeaderMenuButton: true },
      rowData: this.rows(),
      getRowId: ({ data }) => data.id,
      theme: this.desk.theme(),
      rowHeight: HATCH_ROW,
      headerHeight: 34,
      readOnlyEdit: true,
      singleClickEdit: false,
      cellStates: { changed: { underline: true } },
      validateEdit: ({ node, colId, newValue }) =>
        colId === 'made' && !(Number(newValue) >= 0 && Number(newValue) <= planOf(node.data!)) ? `Enter a number from 0 to ${planOf(node.data!)}.` : null,
      onCellEditRejected: (e) => this.desk.tell(e.error),
      onCellEditRequest: (e) => {
        const w = e.data!;
        if (e.colId === 'crane' && e.newValue !== w.crane) this.desk.edit(this.ship, `${w.bay} goes to ${e.newValue}.`, () => (w.crane = String(e.newValue)));
        if (e.colId === 'made' && Number(e.newValue) !== w.done) this.desk.edit(this.ship, `${w.bay} has ${e.newValue} moves made.`, () => (w.done = Number(e.newValue)));
      },
    });
    this.describe();
    this.desk.open.add(this);
    return host;
  }

  private call = () => this.desk.board.view[this.ship.id]!;

  private rows() {
    const at = this.call().packages;
    return [...this.ship.packages].sort((a, b) => a.crane.localeCompare(b.crane) || at[a.id]!.from - at[b.id]!.from);
  }

  private describe() {
    const { ship } = this;
    const at = this.call().packages;
    const last = [...ship.packages].sort((a, b) => at[b.id]!.to - at[a.id]!.to)[0]!;
    this.note.textContent =
      ship.sailed != null
        ? `All ${ship.packages.length} hatches done.`
        : `${last.crane} finishes last, at ${stamp(at[last.id]!.to)}. The ship can't sail before it does.`;
  }

  private columns(settled: boolean): ColDef<WorkPackage>[] {
    const call = this.call();
    const scale = workScale({ from: call.start, to: call.finish });
    const most = Math.max(...this.ship.packages.map(planOf));
    const n = (field: keyof WorkPackage, headerName: string, width: number): ColDef<WorkPackage> => ({ field, headerName, width, cellDataType: 'number', valueFormatter: (p) => (p.value ? String(p.value) : '') });
    return [
      { field: 'crane', headerName: 'Crane', width: 94, editable: (p) => !settled && p.data!.done < planOf(p.data!), cellEditor: 'select', cellEditorParams: { values: berthOf(this.ship.berth).cranes.slice(0, this.ship.cranes) } },
      { field: 'bay', headerName: 'Hatch', width: 84 },
      { field: 'tier', headerName: 'Stow', width: 72 },
      n('discharge', 'Discharge', 96),
      n('load', 'Load', 70),
      n('restows', 'Restows', 86),
      n('reefers', 'Reefers', 82),
      { colId: 'made', headerName: 'Moves made', width: 210, cellDataType: 'number', editable: !settled && this.ship.started != null, valueGetter: (p) => p.data!.done, valueFormatter: (p) => `${p.value} of ${p.data ? planOf(p.data) : ''}`, sparkline: { type: 'bullet', target: (p) => planOf(p.data as WorkPackage), domain: [0, most], showValue: 'value', valueWidth: 82, positiveColor: 'var(--harbor-done)' } },
      { colId: 'begins', headerName: 'Starts', width: 92, cellDataType: 'number', valueGetter: (p) => this.call().packages[p.data!.id]?.from, valueFormatter: (p) => stamp(p.value as number) },
      { colId: 'ends', headerName: 'Finishes', width: 92, cellDataType: 'number', valueGetter: (p) => this.call().packages[p.data!.id]?.to, valueFormatter: (p) => stamp(p.value as number) },
      { colId: 'clock', headerName: 'Time', flex: 1, minWidth: 260, headerComponent: stripHeader(scale), valueGetter: (p) => this.call().packages[p.data!.id], valueFormatter: () => '', cellRenderer: (p) => (p.value ? hatchStrip(scale, p.value as { from: number; to: number }, p.data!.done / planOf(p.data!)) : null) },
    ];
  }

  /** Shows the plan again after something changed. */
  update() {
    this.api.updateGridOptions({ rowData: this.rows(), columnDefs: this.columns(this.ship.sailed != null) });
    this.api.refreshCells();
    this.describe();
  }
  restyle() {
    this.api.setGridOption('theme', this.desk.theme());
  }
  destroy() {
    this.desk.open.delete(this);
    this.api.destroy();
  }
}
