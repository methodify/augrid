import type { FrameworkAdapter, GridContext, IEditingService, StartEditParams } from '../context.js';
import type { CellPosition } from '../types/base.js';
import type { CellEditorComp, CellEditorParams } from '../types/colDef.js';
import type { IColumn } from '../types/column.js';
import type { Column } from '../columns/column.js';
import type { RowNode } from '../rows/rowNode.js';
import { buildPivotCellContext, isAggregateTarget } from '../values/pivotContext.js';
import {
  CheckboxCellEditor,
  DateCellEditor,
  NumberCellEditor,
  PROVIDED_EDITORS,
  TextCellEditor,
} from './editors.js';

/**
 * Editing state is keyed by the RowNode reference (and its id) — never by a
 * snapshotted display rowIndex, which goes stale when transactions / sort /
 * filter / expand shift the model while an edit is open. Display positions
 * are always derived from `node.rowIndex` at read time.
 */
interface EditingCellState<TData> {
  colId: string;
  node: RowNode<TData>;
  column: Column<TData>;
  comp: CellEditorComp<TData>;
  params: CellEditorParams<TData>;
  /** GUI attached to the DOM (afterGuiAttached already called for it). */
  attached: boolean;
  popupEl: HTMLElement | null;
  /** The value the open editor shows a warning for. Committing it again confirms it. */
  warned?: { raw: unknown; message: string } | null;
}

/** `validateEdit`'s answer. `hold`: keep an open editor open, and show the message in it. */
interface Verdict {
  level: 'warn' | 'stop';
  message: string;
  hold: boolean;
}

/** One editor's value on its way to being committed. */
interface PlannedCommit<TData> {
  st: EditingCellState<TData>;
  raw: unknown;
  /** Set once checked. Absent: `commitValue` checks it. */
  verdict?: Verdict | null;
  confirmed?: boolean;
}

function sameRaw(a: unknown, b: unknown): boolean {
  return Object.is(a, b) || (a instanceof Date && b instanceof Date && a.getTime() === b.getTime());
}

/** Bridges a wrapper-registered framework component to the editor interface. */
class FrameworkCellEditor<TData> implements CellEditorComp<TData> {
  private container: HTMLElement;
  private cleanup: (() => void) | null = null;

  constructor(
    private component: unknown,
    private adapter: FrameworkAdapter,
  ) {
    this.container = document.createElement('div');
    this.container.className = 'au-editor-framework';
  }

  init(params: CellEditorParams<TData>): void {
    this.cleanup = this.adapter.render(
      this.component,
      params as unknown as Record<string, unknown>,
      this.container,
    );
  }

  getGui(): HTMLElement {
    return this.container;
  }

  getValue(): unknown {
    return this.adapter.getEditorValue ? this.adapter.getEditorValue(this.container) : undefined;
  }

  destroy(): void {
    this.cleanup?.();
    this.cleanup = null;
  }
}

/**
 * Edit lifecycle: start/stop editors per cell (or per row in fullRow mode),
 * mount editor GUIs during render, and funnel every value mutation (edit,
 * paste, fill, clear) through commitValue → parse → validate → setValue.
 */
export class EditingService<TData = unknown> implements IEditingService<TData> {
  private ctx: GridContext<TData>;
  private cells: EditingCellState<TData>[] = [];
  private fullRow = false;
  private focusColId: string | null = null;
  /** Reentrancy guard: stopEditing re-entered during its commit loop is a no-op. */
  private stopping = false;
  /** Unsubscribe hook for the popup-repositioning bodyScroll listener. */
  private popupScrollListener: (() => void) | null = null;
  private onDocMouseDown: (e: MouseEvent) => void;

  /** The `validateEdit` message on screen, and the editor it belongs to. */
  private message: { st: EditingCellState<TData>; el: HTMLElement; dismiss: () => void } | null = null;
  private batchSeq = 0;
  private currentBatch: number | null = null;

  constructor(ctx: GridContext<TData>) {
    this.ctx = ctx;
    this.onDocMouseDown = (e: MouseEvent) => {
      if (this.ctx.destroyed || !this.isEditing()) return;
      if (this.ctx.options.get('stopEditingWhenCellsLoseFocus') === false) return;
      const target = e.target;
      if (target instanceof Node && this.ctx.renderer.eRoot.contains(target)) return;
      this.stopEditing(false, 'pointer');
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('mousedown', this.onDocMouseDown);
    }
  }

  /* ----------------------------------------------------------------- state */

  isEditing(): boolean {
    return this.cells.length > 0;
  }

  isEditingCell(rowIndex: number, colId: string): boolean {
    if (!this.validateEditingNode()) return false;
    for (const c of this.cells) {
      if (c.node.rowIndex === rowIndex && c.colId === colId) return true;
    }
    return false;
  }

  /** Is this element part of an open cell editor? */
  ownsElement(target: Node): boolean {
    return this.cells.some((c) => c.popupEl?.contains(target) || c.comp.getGui().contains(target));
  }

  getEditingCells(): CellPosition[] {
    if (!this.validateEditingNode()) return [];
    return this.cells.map((c) => ({ rowIndex: c.node.rowIndex, colId: c.colId, rowPinned: null }));
  }

  /**
   * The edited node's display position may have shifted (transaction / sort /
   * filter / expand). When the node is no longer displayed at all, the edit
   * session cannot continue — commit it. Returns whether an edit is live.
   */
  private validateEditingNode(): boolean {
    if (this.cells.length === 0) return false;
    const node = this.cells[0]!.node;
    if (node.rowIndex < 0 || this.ctx.rowModel.getRow(node.rowIndex) !== node) {
      this.stopEditing(false, 'forced');
      return this.cells.length > 0; // a listener may have started a new edit
    }
    return true;
  }

  /* ----------------------------------------------------------------- start */

  startEditing({ rowIndex, colId, rowPinned, key, event }: StartEditParams): boolean {
    if (rowPinned) return false; // pinned rows are not editable
    const node = this.ctx.rowModel.getRow(rowIndex);
    const column = this.ctx.columnModel.getColumn(colId);
    if (!node || !column) return false;
    if (!this.isCellEditable(node, column)) return false;
    if (this.isEditingCell(rowIndex, colId)) return true;
    // `validateEdit` can keep the open editor open.
    if (this.isEditing() && !this.stopEditing(false, 'pointer')) return false;

    if (this.ctx.options.get('editType') === 'fullRow') {
      const started: EditingCellState<TData>[] = [];
      for (const col of this.ctx.columnModel.getDisplayedColumns()) {
        if (!this.isCellEditable(node, col)) continue;
        const st = this.createCellState(node, col, col.colId === colId ? (key ?? null) : null);
        if (st) started.push(st);
      }
      if (started.length === 0) return false;
      this.cells = started;
      this.ctx.tooltips?.dismiss();
      this.fullRow = true;
      this.focusColId = colId;
      for (const st of started) this.dispatchCellEditingEvent('cellEditingStarted', st, event);
      this.ctx.events.dispatch({
        type: 'rowEditingStarted',
        api: this.ctx.api,
        context: this.ctx.options.get('context'),
        node,
        data: node.data,
        rowIndex,
        event,
      });
      this.ctx.renderNow();
      return true;
    }

    const st = this.createCellState(node, column, key ?? null);
    if (!st) return false;
    this.cells = [st];
    this.ctx.tooltips?.dismiss();
    this.fullRow = false;
    this.focusColId = colId;
    this.dispatchCellEditingEvent('cellEditingStarted', st, event);
    // Synchronous render, NOT scheduleRender: with rAF batching there is a
    // one-frame window where isEditing() is true but no editor input exists,
    // and printable keys typed in it vanish (a fast typist reliably puts the
    // 2nd character of "120" inside the frame). The editor must be mounted
    // and focused before this call returns.
    this.ctx.renderNow();
    return true;
  }

  private createCellState(
    node: RowNode<TData>,
    column: Column<TData>,
    key: string | null,
  ): EditingCellState<TData> | null {
    const colDef = column.getColDef();
    const comp = this.resolveEditor(column);
    if (!comp) return null;
    const params: CellEditorParams<TData> = {
      api: this.ctx.api,
      context: this.ctx.options.get('context'),
      data: node.data,
      node,
      // Cast: kernel-wide IColumn.getAggFunc variance mismatch (see valueService).
      column: column as unknown as IColumn<TData>,
      colDef,
      // Open on what the cell shows, so a previewed value can be adjusted.
      value: (this.ctx.pending?.get(node.id, column.colId) ?? { value: this.ctx.values.getStoredValue(node, column) }).value,
      eventKey: key,
      stopEditing: (cancel?: boolean) => {
        this.stopEditing(cancel);
      },
      colParams: colDef.cellEditorParams,
    };
    comp.init(params);
    if (comp.isCancelBeforeStart?.()) {
      comp.destroy?.();
      return null;
    }
    return {
      colId: column.colId,
      node,
      column,
      comp,
      params,
      attached: false,
      popupEl: null,
    };
  }

  private resolveEditor(column: Column<TData>): CellEditorComp<TData> | null {
    const def = column.getColDef();
    const ce = def.cellEditor;
    if (typeof ce === 'string') {
      const Ctor = PROVIDED_EDITORS[ce];
      return Ctor ? (new Ctor() as CellEditorComp<TData>) : new TextCellEditor<TData>();
    }
    if (typeof ce === 'function') {
      return new (ce as new () => CellEditorComp<TData>)();
    }
    if (ce && typeof ce === 'object' && '__frameworkComponent' in ce) {
      const adapter = this.ctx.frameworkAdapter;
      if (adapter) return new FrameworkCellEditor<TData>(ce.__frameworkComponent, adapter);
      return new TextCellEditor<TData>();
    }
    switch (column.cellDataType) {
      case 'number':
        return new NumberCellEditor<TData>();
      case 'date':
        return new DateCellEditor<TData>();
      case 'boolean':
        return new CheckboxCellEditor<TData>();
      default:
        return new TextCellEditor<TData>();
    }
  }

  /* ----------------------------------------------------------------- mount */

  mountEditorInto(cellEl: HTMLElement, rowIndex: number, colId: string): void {
    const st = this.cells.find((c) => c.node.rowIndex === rowIndex && c.colId === colId);
    if (!st) return;
    const gui = st.comp.getGui();
    if (this.message?.st === st) this.positionMessage(cellEl);
    const popup = !!st.comp.isPopup?.() || !!st.column.getColDef().cellEditorPopup;

    if (popup) {
      const root = this.ctx.renderer.eRoot;
      if (!st.popupEl) {
        st.popupEl = document.createElement('div');
        st.popupEl.className = 'au-editor-popup';
        st.popupEl.appendChild(gui);
        root.appendChild(st.popupEl);
        // Track scrolling while the popup is open so it never drifts from its cell.
        this.subscribePopupScroll();
      }
      st.popupEl.style.visibility = '';
      this.positionPopup(st.popupEl, cellEl);
      if (!st.attached) {
        // afterGuiAttached must run exactly once per edit session.
        st.attached = true;
        st.comp.afterGuiAttached?.();
        this.refocusAfterMount(st);
      }
      return;
    }

    if (gui.parentElement !== cellEl) {
      // Not yet in this cell (fresh edit, or row recycling moved the cell).
      cellEl.appendChild(gui);
    }
    if (!st.attached) {
      // Re-attach-safe: afterGuiAttached runs exactly once per edit session,
      // even when virtualization detaches and re-mounts the editor GUI.
      st.attached = true;
      st.comp.afterGuiAttached?.();
      this.refocusAfterMount(st);
    }
  }

  /** Position a popup over its cell. Layout read is acceptable: editing is not a hot path. */
  private positionPopup(popupEl: HTMLElement, cellEl: HTMLElement): void {
    const rootRect = this.ctx.renderer.eRoot.getBoundingClientRect();
    const cellRect = cellEl.getBoundingClientRect();
    popupEl.style.left = `${cellRect.left - rootRect.left}px`;
    popupEl.style.top = `${cellRect.top - rootRect.top}px`;
    popupEl.style.minWidth = `${cellRect.width}px`;
  }

  /* --------------------------------------------------- popup scroll tracking */

  private subscribePopupScroll(): void {
    if (this.popupScrollListener) return;
    this.popupScrollListener = () => this.repositionPopups();
    this.ctx.events.addEventListener('bodyScroll', this.popupScrollListener);
  }

  private unsubscribePopupScroll(): void {
    if (!this.popupScrollListener) return;
    this.ctx.events.removeEventListener('bodyScroll', this.popupScrollListener);
    this.popupScrollListener = null;
  }

  private cellElement(st: EditingCellState<TData>): HTMLElement | null {
    if (st.node.rowIndex < 0) return null;
    return this.ctx.renderer.getCellElement({ rowIndex: st.node.rowIndex, colId: st.colId, rowPinned: null });
  }

  /* ---------------------------------------------------- validation message */

  /** Show why the editor stays open. Typing dismisses the message, and the next commit asks again. */
  private showMessage(st: EditingCellState<TData>, verdict: Verdict): void {
    this.clearMessage();
    const el = document.createElement('div');
    el.className = `au-editor-message au-editor-message-${verdict.level}`;
    el.setAttribute('role', 'alert');
    el.textContent = verdict.message;
    const gui = st.comp.getGui();
    const input = gui.matches('input,select,textarea') ? gui : gui.querySelector('input,select,textarea');
    const root = this.ctx.renderer.eRoot;
    // On the root as well: the frame of a selected cell paints over its editor.
    for (const e of [gui, root]) e.classList.add(`au-editor-${verdict.level}`);
    if (verdict.level === 'stop') input?.setAttribute('aria-invalid', 'true');
    const onInput = (): void => {
      st.warned = null;
      this.clearMessage();
    };
    gui.addEventListener('input', onInput);
    this.message = {
      st,
      el,
      dismiss: () => {
        gui.removeEventListener('input', onInput);
        for (const e of [gui, root]) e.classList.remove(`au-editor-${verdict.level}`);
        input?.removeAttribute('aria-invalid');
        el.remove();
      },
    };
    root.appendChild(el);
    this.subscribePopupScroll();
    this.repositionPopups();
  }

  private clearMessage(): void {
    this.message?.dismiss();
    this.message = null;
  }

  /** Under the editor, or over it when there is no room below. */
  private positionMessage(cellEl: HTMLElement): void {
    const { st, el } = this.message!;
    const root = this.ctx.renderer.eRoot.getBoundingClientRect();
    const box = (st.popupEl ?? cellEl).getBoundingClientRect();
    const own = el.getBoundingClientRect();
    const below = box.bottom - root.top;
    const fits = below + own.height <= root.height || box.top - root.top < own.height;
    el.style.top = `${fits ? below : box.top - root.top - own.height}px`;
    el.style.left = `${Math.max(0, Math.min(box.left - root.left, root.width - own.width))}px`;
    el.style.visibility = '';
  }

  /**
   * On bodyScroll: re-anchor open popups to the CURRENT cell element. When the
   * cell is scrolled out of the rendered window, hide the popup until the cell
   * returns (mountEditorInto shows it again) or the edit stops. Positioning
   * reads happen on scroll events, not in the per-frame render path.
   */
  private repositionPopups(): void {
    for (const st of this.cells) {
      if (!st.popupEl) continue;
      const cellEl = this.cellElement(st);
      if (!cellEl) {
        st.popupEl.style.visibility = 'hidden';
        continue;
      }
      st.popupEl.style.visibility = '';
      this.positionPopup(st.popupEl, cellEl);
    }
    if (this.message) {
      const cellEl = this.cellElement(this.message.st);
      if (cellEl) this.positionMessage(cellEl);
      else this.message.el.style.visibility = 'hidden';
    }
  }

  /**
   * fullRow mode: every editor focuses itself in afterGuiAttached; make sure
   * the editor of the clicked column ends up focused regardless of mount order.
   */
  private refocusAfterMount(mounted: EditingCellState<TData>): void {
    if (!this.focusColId || mounted.colId === this.focusColId) return;
    const target = this.cells.find((c) => c.colId === this.focusColId);
    if (target && target.attached) this.focusEditor(target);
  }

  private focusEditor(st: EditingCellState<TData>): void {
    if (st.comp.focusIn) {
      st.comp.focusIn();
      return;
    }
    const gui = st.comp.getGui();
    const focusable = gui.matches('input,select,textarea')
      ? gui
      : gui.querySelector<HTMLElement>('input,select,textarea');
    focusable?.focus();
  }

  /* ------------------------------------------------------------------ stop */

  /**
   * `via` is how the commit was asked for. A key (or an API call) repeated on a
   * warned value confirms it; a pointer press elsewhere never does, because a
   * double click would confirm a warning nobody had time to read. `forced`
   * closes in any case: the edited row is gone, so there is nothing to ask in.
   */
  stopEditing(cancel = false, via: 'key' | 'pointer' | 'forced' = 'key'): boolean {
    if (this.stopping) return false; // reentered from a commit listener: no-op
    if (this.cells.length === 0) return false;
    const plan = cancel ? [] : this.planCommits(via);
    if (!plan) return false;
    // Capture and clear state BEFORE the commit loop: synchronous
    // cellValueChanged listeners must observe a non-editing grid, and a
    // reentrant startEditing installs fresh state that this stop never
    // clobbers (the loop and cleanup below operate on the captured array).
    const cells = this.cells;
    const wasFullRow = this.fullRow;
    const focusColId = this.focusColId ?? cells[0].colId;
    const node = cells[0].node;
    this.cells = [];
    this.fullRow = false;
    this.focusColId = null;
    this.clearMessage();
    this.unsubscribePopupScroll();

    let anyChanged = false;
    this.stopping = true;
    try {
      this.batch(() => {
        for (const p of plan) if (this.commitPlanned(p)) anyChanged = true;
      });
    } finally {
      this.stopping = false;
    }

    for (const st of cells) {
      st.comp.destroy?.();
      if (st.popupEl) {
        st.popupEl.remove();
        st.popupEl = null;
      }
    }

    const rowIndex = node.rowIndex; // current display position of the edited node
    for (const st of cells) this.dispatchCellEditingEvent('cellEditingStopped', st);
    if (wasFullRow) {
      const rowPayload = {
        api: this.ctx.api,
        context: this.ctx.options.get('context'),
        node,
        data: node.data,
        rowIndex,
      };
      this.ctx.events.dispatch({ ...rowPayload, type: 'rowEditingStopped' });
      if (anyChanged) this.ctx.events.dispatch({ ...rowPayload, type: 'rowValueChanged' });
    }

    this.ctx.scheduleRender();
    // Return DOM focus to the grid cell so keyboard flow continues — unless a
    // reentrant startEditing opened a new editor that should keep focus.
    if (this.cells.length === 0) {
      this.ctx.renderer.focusCellElement({ rowIndex, colId: focusColId, rowPinned: null });
    }
    return true;
  }

  /* ---------------------------------------------------------------- commit */

  batch(fn: () => void): number {
    if (this.currentBatch != null) {
      fn();
      return this.currentBatch;
    }
    const id = (this.currentBatch = ++this.batchSeq);
    const { rowModel } = this.ctx;
    try {
      // Callers address rows by index, and a commit can re-sort or re-filter.
      if (rowModel.hold) rowModel.hold(fn);
      else fn();
    } finally {
      this.currentBatch = null;
    }
    return id;
  }

  /**
   * Read the open editors and ask `validateEdit` about them. Null when an
   * editor has to stay open; its message is then on screen.
   */
  private planCommits(via: 'key' | 'pointer' | 'forced'): PlannedCommit<TData>[] | null {
    const plan: PlannedCommit<TData>[] = [];
    this.stopping = true;
    try {
      for (const st of this.cells) {
        // Value comes from the retained editor comp — never from the DOM —
        // so a commit works even when the GUI was detached by scrolling.
        const raw = st.comp.getValue();
        if (st.comp.isCancelAfterEnd?.()) continue;
        const p: PlannedCommit<TData> = { st, raw };
        plan.push(p);
        if (!this.ctx.options.get('validateEdit') || !this.isCellEditable(st.node, st.column)) continue;

        if (st.warned && sameRaw(st.warned.raw, raw)) {
          if (via === 'pointer') return null;
          p.verdict = { level: 'warn', message: st.warned.message, hold: true };
          p.confirmed = via === 'key';
          continue;
        }
        st.warned = null;
        const value = this.ctx.values.parseValue(st.node, st.column, raw);
        const verdict = this.validate(st.node, st.column, value);
        if (verdict?.hold && via !== 'forced') {
          if (verdict.level === 'warn') st.warned = { raw, message: verdict.message };
          else this.dispatchRejected(st.node, st.column, value, 'edit', verdict);
          this.showMessage(st, verdict);
          this.focusEditor(st);
          return null;
        }
        // Editors of one row commit in turn, and each is checked against what
        // the ones before it wrote. A lone editor has its answer already.
        if (this.cells.length === 1) p.verdict = verdict;
      }
    } finally {
      this.stopping = false;
    }
    return plan;
  }

  private commitPlanned({ st, raw, verdict, confirmed }: PlannedCommit<TData>): boolean {
    const { node, column } = st;
    if (verdict === undefined) return this.commitValue(node, st.colId, raw, 'edit', true);
    const value = this.ctx.values.parseValue(node, column, raw);
    if (verdict && !confirmed) {
      // Refused, or the editor closed on a warning that nobody confirmed.
      this.dispatchRejected(node, column, value, 'edit', verdict);
      return false;
    }
    return this.ctx.values.setValue(node, st.colId, value, 'edit', {
      batchId: this.currentBatch!,
      ...(verdict ? { warning: verdict.message, confirmedWarning: true } : null),
    });
  }

  commitValue(
    node: RowNode<TData>,
    colId: string,
    newValue: unknown,
    source: string,
    parse = false,
  ): boolean {
    const column = this.ctx.columnModel.getColumn(colId);
    if (!column) return false;
    if (!this.isCellEditable(node, column)) return false;

    const value = parse ? this.ctx.values.parseValue(node, column, newValue) : newValue;
    const verdict = this.validate(node, column, value);
    if (verdict?.level === 'stop') {
      this.dispatchRejected(node, column, value, source, verdict);
      return false;
    }
    // There is no editor to ask in, so a warning travels with the change.
    return this.ctx.values.setValue(node, colId, value, source, {
      batchId: this.currentBatch ?? ++this.batchSeq,
      ...(verdict ? { warning: verdict.message } : null),
    });
  }

  private validate(node: RowNode<TData>, column: Column<TData>, newValue: unknown): Verdict | null {
    const validate = this.ctx.options.get('validateEdit');
    if (!validate) return null;
    const oldValue = this.ctx.values.getValue(node, column);
    const answer = validate({ node, colId: column.colId, oldValue, newValue });
    if (typeof answer === 'string') return { level: 'stop', message: answer, hold: false };
    if (!answer) return null;
    return { level: answer.level === 'warn' ? 'warn' : 'stop', message: answer.message, hold: true };
  }

  /** Without this event, a rejected edit looks like no edit, to the host and the user. */
  private dispatchRejected(
    node: RowNode<TData>,
    column: Column<TData>,
    newValue: unknown,
    source: string,
    verdict: Verdict,
  ): void {
    const oldValue = this.ctx.values.getValue(node, column);
    this.ctx.events.dispatch({
      type: 'cellEditRejected',
      api: this.ctx.api,
      context: this.ctx.options.get('context'),
      node,
      data: node.data,
      column: column as unknown as IColumn<TData>,
      colDef: column.getColDef(),
      colId: column.colId,
      value: oldValue,
      rowIndex: node.rowIndex,
      oldValue,
      newValue,
      source,
      error: verdict.message,
      level: verdict.level,
    });
  }

  /* ------------------------------------------------------------ editability */

  private isCellEditable(node: RowNode<TData>, column: Column<TData>): boolean {
    // Total rows aren't editable, and a detail row holds its master's data but shows none of its cells.
    if (node.footer || node.detail) return false;
    if (!column.isEditable()) return false;
    const colDef = column.getColDef();
    const editable = colDef.editable;
    const aggregate = isAggregateTarget(node, column, this.ctx.rowModel.type === 'serverSide');
    if (typeof editable === 'function') {
      return !!editable({
        api: this.ctx.api,
        context: this.ctx.options.get('context'),
        data: node.data,
        node,
        column: column as unknown as IColumn<TData>,
        colDef,
        pivot: aggregate ? (buildPivotCellContext(this.ctx, node, column) ?? undefined) : undefined,
      });
    }
    // Group rows: only aggregate cells (pivot results, value columns, group
    // headers) are editable — commits to them are event-routed, never local.
    if (node.group && node.data == null && !aggregate) return false;
    return true;
  }

  /* ----------------------------------------------------------------- misc */

  private dispatchCellEditingEvent(
    type: 'cellEditingStarted' | 'cellEditingStopped',
    st: EditingCellState<TData>,
    event?: Event,
  ): void {
    this.ctx.events.dispatch({
      type,
      api: this.ctx.api,
      context: this.ctx.options.get('context'),
      node: st.node,
      data: st.node.data,
      column: st.column as unknown as IColumn<TData>,
      colDef: st.column.getColDef(),
      colId: st.colId,
      value: this.ctx.values.getValue(st.node, st.column),
      rowIndex: st.node.rowIndex,
      event,
    });
  }

  destroy(): void {
    if (this.isEditing()) this.stopEditing(true);
    this.unsubscribePopupScroll();
    if (typeof document !== 'undefined') {
      document.removeEventListener('mousedown', this.onDocMouseDown);
    }
  }
}
