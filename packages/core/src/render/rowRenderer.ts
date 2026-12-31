import type { GridContext } from '../context.js';
import type { Column } from '../columns/column.js';
import { isNodeExpandable, type RowNode } from '../rows/rowNode.js';
import { SparklineCell } from '../features/sparkline/sparklineRenderer.js';

/** Cell padding allowance so the mark never touches the cell border. */
const SPARKLINE_INSET = 8;
import { RANGE_BOTTOM, RANGE_IN, RANGE_LEFT, RANGE_RIGHT, RANGE_TOP } from '../context.js';
import { el } from '../utils/dom.js';
import { cellLink } from '../values/cellLink.js';
import { sameValue } from '../utils/general.js';
import type { AutoGroupCellRendererParams, CellLink, CellRendererComp, CellRendererParams } from '../types/colDef.js';
import type { PendingCellInfo } from '../types/cellStates.js';
import type { ResolvedCellStates } from '../features/cellStates.js';

const INDENT_PX = 20;

function showsChildCount<TData>(ctx: GridContext<TData>): boolean {
  const params = ctx.options.get('autoGroupColumnDef')?.cellRendererParams as
    | AutoGroupCellRendererParams<TData>
    | undefined;
  return params?.showChildCount !== false;
}

function footerLabel(node: { level: number; key: string | null }): string {
  return node.level === -1 ? 'Grand Total' : `Total ${node.key ?? ''}`;
}

/** One rendered cell: element + caches to skip redundant DOM writes. */
export class CellCtrl<TData> {
  readonly elCell: HTMLElement;
  private valueSpan: HTMLElement | null = null;
  private sparkline: SparklineCell | null = null;
  // Change detection uses plain field comparisons (no per-frame string allocs).
  private dirty = true;
  private lastNode: RowNode<TData> | null = null;
  private lastVersion = -1;
  private lastEditing = false;
  private lastFocused = false;
  private lastRangeFlags = -1;
  private lastFindFlags = -1;
  private lastSelected: boolean | undefined = undefined;
  private lastNodeExpanded: boolean | null = null;
  private masterChevron: HTMLElement | null = null;
  private rowDragHandle: HTMLElement | null = null;
  private lastSpanHeight: number | null = null;
  private lastColIndex = -1;
  private lastLeft = -1;
  private lastWidth = -1;
  private rendererCleanup: (() => void) | null = null;
  private rendererComp: CellRendererComp<TData> | null = null;
  /**
   * Framework renderers mount into a dedicated wrapper element. When content
   * changes away we remove the WRAPPER node (never wipe it via textContent),
   * so a framework's asynchronous unmount still finds its container intact.
   */
  private fwWrapper: HTMLElement | null = null;
  private lastStates: ResolvedCellStates | null = null;
  private lastGround: string | null = null;
  private markEl: HTMLElement | null = null;
  private lastContentKey = '';
  /** The value last painted (pending value included). */
  private lastValue: unknown = undefined;
  /** Inline style properties set by the column's cellStyle. */
  private styleKeys: string[] | null = null;
  /** Row this cell is flashing for; the class survives repaints until endFlash. */
  private flashNode: RowNode<TData> | null = null;
  private flashSeq = 0;
  /** Shared sparkline scale the cell was drawn with, and when that was checked. */
  private extentRevision = -1;
  private extentMin = NaN;
  private extentMax = NaN;

  constructor(private ctx: GridContext<TData>, readonly colId: string) {
    this.elCell = el('div', 'au-cell', { role: 'gridcell', 'data-au-col': colId, tabindex: '-1' });
  }

  update(
    node: RowNode<TData>,
    column: Column<TData>,
    displayIndex: number,
    colIndex: number,
    spanWidth: number | null = null,
    spanHeight: number | null = null,
  ): void {
    const e = this.elCell;
    if (column.left !== this.lastLeft) {
      e.style.left = `${column.left}px`;
      this.lastLeft = column.left;
    }
    const width = spanWidth ?? column.actualWidth;
    if (width !== this.lastWidth) {
      e.style.width = `${width}px`;
      this.lastWidth = width;
    }
    if (spanHeight !== this.lastSpanHeight) {
      e.style.height = spanHeight != null ? `${spanHeight}px` : '';
      this.lastSpanHeight = spanHeight;
      this.dirty = true; // className must pick up/drop au-cell-span below
    }
    if (colIndex !== this.lastColIndex) {
      e.setAttribute('aria-colindex', String(colIndex + 1));
      this.lastColIndex = colIndex;
    }

    const ctx = this.ctx;
    const editing = !!ctx.editing?.isEditingCell(displayIndex, this.colId) && node.rowPinned == null;
    const focus = ctx.focus?.getFocusedCell();
    const focused =
      !!focus && focus.rowIndex === displayIndex && focus.colId === this.colId && focus.rowPinned === node.rowPinned;
    const rangeFlags = node.rowPinned == null && ctx.range ? ctx.range.getCellFlags(displayIndex, this.colId) : 0;
    const findFlags =
      node.rowPinned == null && ctx.find?.isActive() ? ctx.find.getCellState(displayIndex, this.colId) : 0;
    // Checkbox cells must track selection changes even without a version bump.
    const selected = this.colId === 'au-selection-col' ? node.isSelected() : undefined;

    // Another row's data can move the scale this cell is drawn on.
    if (this.sparkline && !this.dirty && ctx.renderer.getSparklineRevision() !== this.extentRevision) {
      const [min, max] = [this.extentMin, this.extentMax];
      this.sharedExtent(node, column);
      if (!Object.is(min, this.extentMin) || !Object.is(max, this.extentMax)) this.dirty = true;
    }

    const sameContent =
      !this.dirty &&
      node === this.lastNode &&
      node.__version === this.lastVersion &&
      editing === this.lastEditing &&
      selected === this.lastSelected &&
      // Expansion toggles repaint chevrons (group cells AND master rows)
      // even though __version does not bump.
      node.expanded === this.lastNodeExpanded;

    // Skip all DOM writes when nothing observable changed.
    if (
      sameContent &&
      focused === this.lastFocused &&
      rangeFlags === this.lastRangeFlags &&
      findFlags === this.lastFindFlags
    ) {
      return;
    }
    this.dirty = false;
    if (this.flashNode !== node) this.flashNode = null;
    this.lastNode = node;
    this.lastVersion = node.__version;
    this.lastNodeExpanded = node.expanded;
    this.lastEditing = editing;
    this.lastFocused = focused;
    this.lastRangeFlags = rangeFlags;
    this.lastFindFlags = findFlags;
    this.lastSelected = selected;

    // classes
    let cls = 'au-cell';
    if (this.lastSpanHeight != null) cls += ' au-cell-span';
    if (column.cellDataType === 'number' && !column.isAutoGroupCol) cls += ' au-cell-number';
    if (column.getColDef().wrapText) cls += ' au-cell-wrap';
    if (focused && !ctx.options.is('suppressCellFocus')) cls += ' au-cell-focus';
    if (editing) cls += ' au-cell-inline-editing';
    if (rangeFlags & RANGE_IN) cls += ' au-range-selected';
    if (rangeFlags & RANGE_TOP) cls += ' au-range-top';
    if (rangeFlags & RANGE_RIGHT) cls += ' au-range-right';
    if (rangeFlags & RANGE_BOTTOM) cls += ' au-range-bottom';
    if (rangeFlags & RANGE_LEFT) cls += ' au-range-left';
    if (findFlags === 1) cls += ' au-find-match';
    else if (findFlags === 2) cls += ' au-find-match au-find-active';
    if (node.__loading) cls += ' au-cell-loading';
    if (this.flashNode) cls += ' au-cell-flash';
    const pending = node.rowPinned == null ? ctx.pending?.get(node.id, this.colId) : undefined;
    cls += this.userClasses(node, column, displayIndex, pending);
    cls += this.syncDecorations(node, column, displayIndex, pending);
    e.className = cls;
    this.applyUserStyle(node, column, displayIndex, pending);
    // Focus, range and find only change the classes. Rebuilding the content would
    // replace a button between its mousedown (which focuses the cell) and click.
    if (sameContent) return;

    if (editing) {
      if (this.lastContentKey !== '__editor') {
        this.clearContent();
        this.lastContentKey = '__editor';
      }
      ctx.editing.mountEditorInto(e, displayIndex, this.colId);
      return;
    }

    this.renderContent(node, column, displayIndex, pending);
    this.syncMasterChevron(node);
    this.syncRowDragHandle(node, column);
    this.syncMark();
  }

  /**
   * Named states, column ground and foot meter: writes the state attribute and
   * the inline custom properties, returns the classes that paint them.
   */
  private syncDecorations(
    node: RowNode<TData>,
    column: Column<TData>,
    rowIndex: number,
    pending: PendingCellInfo | undefined,
  ): string {
    const def = column.getColDef();
    const st = this.elCell.style;
    let cls = '';

    const ground = this.ctx.renderer.getColumnGround?.(this.colId) ?? null;
    if (ground !== this.lastGround) {
      if (ground) st.setProperty('--au-i-column-ground', ground);
      else st.removeProperty('--au-i-column-ground');
      this.lastGround = ground;
    }
    if (ground) cls += ' au-cell-ground au-column-ground';

    let names: string[] | null = null;
    if (!node.__loading) {
      if (def.cellState) {
        const v =
          typeof def.cellState === 'function'
            ? def.cellState(this.cellParams(node, column, rowIndex, pending))
            : def.cellState;
        if (v) names = typeof v === 'string' ? v.split(' ') : v;
      }
      if (pending) names = [...(names ?? []), 'pending', `pending-${pending.direction}`];
    }
    const states = names && names.length > 0 ? (this.ctx.cellStates?.resolve(names) ?? null) : null;
    if (states !== this.lastStates) {
      for (const [k] of this.lastStates?.vars ?? []) st.removeProperty(k);
      for (const [k, v] of states?.vars ?? []) st.setProperty(k, v);
      if (states) this.elCell.setAttribute('data-au-state', states.attr);
      else this.elCell.removeAttribute('data-au-state');
      this.lastStates = states;
    }
    if (states) cls += states.cls;

    if (def.cellMeter && !node.__loading) {
      const v = def.cellMeter(this.cellParams(node, column, rowIndex, pending));
      if (typeof v === 'number' && v > 0) {
        st.setProperty('--au-i-meter', `${Math.min(1, v) * 100}%`);
        cls += ' au-cell-decor';
      } else st.removeProperty('--au-i-meter');
    }
    return cls;
  }

  /** The mark element; runs after renderContent, which may have cleared the cell. */
  private syncMark(): void {
    const mark = this.lastStates?.mark;
    if (!mark) {
      this.markEl?.remove();
      this.markEl = null;
      return;
    }
    if (!this.markEl) this.markEl = el('span', 'au-cell-mark');
    const m = this.markEl;
    m.style.setProperty('--au-i-mark', mark.image);
    if (mark.color) m.style.setProperty('--au-i-mark-color', mark.color);
    else m.style.removeProperty('--au-i-mark-color');
    if (mark.label) {
      m.setAttribute('role', 'img');
      m.setAttribute('aria-label', mark.label);
      m.removeAttribute('aria-hidden');
    } else {
      m.removeAttribute('role');
      m.removeAttribute('aria-label');
      m.setAttribute('aria-hidden', 'true');
    }
    if (m.parentElement !== this.elCell) this.elCell.appendChild(m);
  }

  private userClasses(
    node: RowNode<TData>,
    column: Column<TData>,
    rowIndex: number,
    pending: PendingCellInfo | undefined,
  ): string {
    const def = column.getColDef();
    if (!def.cellClass && !def.cellClassRules) return '';
    let extra = '';
    const params = this.cellParams(node, column, rowIndex, pending);
    if (def.cellClass) {
      const v = typeof def.cellClass === 'function' ? def.cellClass(params) : def.cellClass;
      if (v) extra += ' ' + (Array.isArray(v) ? v.join(' ') : v);
    }
    if (def.cellClassRules) {
      for (const cls in def.cellClassRules) {
        if (def.cellClassRules[cls](params)) extra += ' ' + cls;
      }
    }
    return extra;
  }

  private applyUserStyle(
    node: RowNode<TData>,
    column: Column<TData>,
    rowIndex: number,
    pending: PendingCellInfo | undefined,
  ): void {
    const def = column.getColDef();
    if (!def.cellStyle && !this.styleKeys) return;
    const style = (
      typeof def.cellStyle === 'function'
        ? def.cellStyle(this.cellParams(node, column, rowIndex, pending))
        : def.cellStyle
    ) as Record<string, unknown> | null | undefined;
    const st = this.elCell.style;
    if (this.styleKeys) {
      let cleared = false;
      for (const k of this.styleKeys) {
        if (style?.[k] != null) continue;
        (st as unknown as Record<string, string>)[k] = '';
        cleared = true;
      }
      if (cleared) {
        // The cleared property may have replaced the cell's own geometry.
        st.left = `${this.lastLeft}px`;
        st.width = `${this.lastWidth}px`;
        st.height = this.lastSpanHeight != null ? `${this.lastSpanHeight}px` : '';
      }
    }
    if (style) Object.assign(st, style);
    this.styleKeys = style ? Object.keys(style) : null;
  }

  private cellParams(
    node: RowNode<TData>,
    column: Column<TData>,
    rowIndex: number,
    pending: PendingCellInfo | undefined,
  ) {
    return {
      api: this.ctx.api,
      context: this.ctx.options.get('context'),
      data: node.data,
      node,
      column,
      colDef: column.getColDef(),
      value: pending ? pending.value : this.ctx.values.getValue(node, column),
      rowIndex,
      ...(pending && { pending }),
    };
  }

  /**
   * Reset the cell to empty. The framework wrapper (if any) is detached as a
   * whole node — never wiped with textContent — so React's deferred unmount
   * finds the container element it rendered into still intact.
   */
  private clearContent(): void {
    if (this.fwWrapper) {
      this.fwWrapper.remove();
      this.fwWrapper = null;
    }
    if (this.rendererCleanup) {
      this.rendererCleanup();
      this.rendererCleanup = null;
    }
    if (this.rendererComp) {
      this.rendererComp.destroy?.();
      this.rendererComp = null;
    }
    this.elCell.textContent = '';
    this.valueSpan = null;
    this.sparkline = null;
    this.markEl = null;
  }

  private renderContent(
    node: RowNode<TData>,
    column: Column<TData>,
    rowIndex: number,
    pending: PendingCellInfo | undefined,
  ): void {
    const ctx = this.ctx;
    const e = this.elCell;

    // Row still being fetched (infinite/server-side block in flight): render
    // a skeleton bar so loading reads as "working", not "broken".
    if (node.__loading) {
      this.lastValue = undefined;
      if (this.lastContentKey !== '__skeleton') {
        this.clearContent();
        const bar = el('span', 'au-skeleton');
        bar.setAttribute('aria-hidden', 'true');
        e.appendChild(bar);
        this.lastContentKey = '__skeleton';
      }
      return;
    }

    // Selection checkbox column
    if (column.colId === 'au-selection-col') {
      if (node.rowPinned != null || node.footer) {
        this.setTextContent(''); // these rows can't be selected
        return;
      }
      if (this.lastContentKey !== '__checkbox') {
        this.clearContent();
        const cb = el('input', 'au-checkbox', {
          type: 'checkbox',
          'data-au-row-checkbox': '1',
          tabindex: '-1',
          'aria-label': 'Select row',
        }) as HTMLInputElement;
        e.appendChild(cb);
        this.lastContentKey = '__checkbox';
      }
      const cb = e.querySelector('input') as HTMLInputElement;
      const sel = node.isSelected();
      cb.checked = sel === true;
      cb.indeterminate = sel === undefined;
      return;
    }

    // Auto group column
    if (column.isAutoGroupCol) {
      this.lastValue = node.key;
      this.renderGroupCell(node, column, e);
      this.lastContentKey = '__group';
      return;
    }

    const value = pending ? pending.value : ctx.values.getValue(node, column);
    this.lastValue = value;
    const formatted = ctx.values.formatValue(node, column, value, pending);
    const def = column.getColDef();

    if (node.footer && ctx.options.get('groupDisplayType') === 'groupRows') {
      // No group column to carry the label: use the first column without a total.
      if (ctx.renderer.getFooterLabelColId() === this.colId) {
        const label = footerLabel(node);
        this.setTextContent(formatted === '' ? label : `${label}: ${formatted}`);
        return;
      }
    }

    // Sparkline columns: an SVG mark drawn from the cell's series. Sized from
    // known geometry (never a layout read) and skipped entirely on group rows
    // that carry no series of their own.
    if (def.sparkline && (!node.group || node.data !== undefined || node.aggData)) {
      if (this.lastContentKey !== '__sparkline' || !this.sparkline) {
        this.clearContent();
        this.sparkline = new SparklineCell();
        e.appendChild(this.sparkline.root);
        this.lastContentKey = '__sparkline';
      }
      const spark = def.sparkline;
      const shared = this.sharedExtent(node, column);
      const scalarParams = { value: typeof value === 'number' ? value : null, data: node.data, colId: column.colId };
      const resolve = (
        opt: number | ((p: typeof scalarParams) => number | null | undefined) | undefined,
      ): number | null => {
        const v = typeof opt === 'function' ? opt(scalarParams) : opt;
        return typeof v === 'number' && Number.isFinite(v) ? v : null;
      };
      this.sparkline.update(
        value,
        spark,
        column.actualWidth - SPARKLINE_INSET,
        node.rowHeight - SPARKLINE_INSET,
        {
          shared,
          target: resolve(spark.target),
          baseline: resolve(spark.baseline),
          // The column's own formatter, so a composed value matches the grid.
          format: (n: number) => ctx.values.formatValue(node, column, n),
        },
      );
      return;
    }

    const renderer = def.cellRenderer;

    if (renderer && (!node.group || node.footer || node.data !== undefined || column.secondary || (node.aggData && column.colId in (node.aggData ?? {})))) {
      const contentKey = `__renderer|${node.id}`;
      const params: CellRendererParams<TData> = {
        ...this.cellParams(node, column, rowIndex, pending),
        value,
        valueFormatted: formatted,
        refreshCell: () => this.redraw(node),
      };
      // Framework component
      if (typeof renderer === 'object' && renderer !== null && '__frameworkComponent' in renderer) {
        if (ctx.frameworkAdapter) {
          // Every mount gets a FRESH dedicated wrapper: the previous wrapper is
          // detached intact (framework unmount still finds its container) and a
          // new container guarantees the adapter treats this as a new render —
          // the same-container/same-key no-op that blanked cells is impossible.
          this.clearContent();
          const wrap = el('span', 'au-fw-mount');
          e.appendChild(wrap);
          this.fwWrapper = wrap;
          this.rendererCleanup = ctx.frameworkAdapter.render(
            (renderer as { __frameworkComponent: unknown }).__frameworkComponent,
            params as unknown as Record<string, unknown>,
            wrap,
          );
          this.lastContentKey = contentKey;
          return;
        }
        // no adapter: fall through to text
      } else if (typeof renderer === 'function') {
        const isClass = !!(renderer as { prototype?: { init?: unknown } }).prototype?.init;
        if (isClass) {
          if (this.rendererComp && this.lastContentKey === contentKey && this.rendererComp.refresh) {
            if (this.rendererComp.refresh(params)) return;
          }
          this.clearContent();
          const comp = new (renderer as new () => CellRendererComp<TData>)();
          this.rendererComp = comp;
          e.appendChild(comp.init(params));
          this.lastContentKey = contentKey;
          return;
        }
        this.clearContent();
        const out = (renderer as (p: CellRendererParams<TData>) => string | HTMLElement | null)(params);
        if (out instanceof HTMLElement) {
          e.appendChild(out);
        } else {
          this.valueSpan = el('span', 'au-cell-value');
          this.valueSpan.textContent = out ?? '';
          e.appendChild(this.valueSpan);
          this.lastContentKey = '__text';
          return;
        }
        this.lastContentKey = contentKey;
        return;
      }
    }

    // group rows show agg values in value columns; blank elsewhere
    if (!pending && node.group && !column.secondary && node.data === undefined && !(node.aggData && column.colId in node.aggData)) {
      this.setTextContent('');
      return;
    }
    const link = def.link && formatted !== '' ? cellLink(ctx, node, column, value) : null;
    if (link) this.setLinkContent(formatted, link);
    else this.setTextContent(formatted);
  }

  /** The scale this sparkline shares with other rows; null when it has its own. */
  private sharedExtent(node: RowNode<TData>, column: Column<TData>): { min: number; max: number } | null {
    const { renderer } = this.ctx;
    const spark = column.getColDef().sparkline;
    // Scalar marks (bar/bullet/delta) compare across rows, so they need the
    // column-wide extent even without an explicit `domain: 'shared'`.
    const scalarMark = spark?.type === 'bar' || spark?.type === 'bullet' || spark?.type === 'delta';
    const shared =
      spark?.domain === 'group'
        ? (renderer.getSparklineDomain?.(column.colId, node) ?? null)
        : spark?.domain === 'shared' || (scalarMark && !Array.isArray(spark?.domain))
          ? (renderer.getSparklineDomain?.(column.colId) ?? null)
          : null;
    this.extentRevision = renderer.getSparklineRevision?.() ?? 0;
    this.extentMin = shared?.min ?? NaN;
    this.extentMax = shared?.max ?? NaN;
    return shared;
  }

  /**
   * Master rows carry the expand chevron ahead of the first data column's
   * content. Runs AFTER renderContent (which may clearContent), re-inserting
   * the tracked element; inert on every other cell.
   */
  private syncMasterChevron(node: RowNode<TData>): void {
    const wanted =
      node.master === true &&
      node.rowPinned == null &&
      this.colId === (this.ctx.renderer.getMasterChevronColId?.() ?? null);
    if (!wanted) {
      if (this.masterChevron) {
        this.masterChevron.remove();
        this.masterChevron = null;
      }
      return;
    }
    if (!this.masterChevron) {
      const c = el('span', 'au-group-expand au-master-expand');
      c.setAttribute('data-au-expand', '1');
      c.textContent = '▶';
      c.style.fontSize = '9px';
      this.masterChevron = c;
    }
    this.masterChevron.className =
      'au-group-expand au-master-expand' + (node.expanded ? ' au-expanded' : '');
    if (this.elCell.firstChild !== this.masterChevron) {
      this.elCell.insertBefore(this.masterChevron, this.elCell.firstChild);
    }
  }

  /** Row-drag handle for colDef.rowDrag cells (hidden when managed reorder is impossible). */
  private syncRowDragHandle(node: RowNode<TData>, column: Column<TData>): void {
    const svc = this.ctx.rowDragService;
    const wanted =
      column.getColDef().rowDrag === true &&
      !node.group && !node.detail && node.rowPinned == null && !!svc &&
      (!this.ctx.options.is('rowDragManaged') || svc.canManageReorder());
    if (!wanted) {
      if (this.rowDragHandle) {
        this.rowDragHandle.remove();
        this.rowDragHandle = null;
      }
      return;
    }
    if (!this.rowDragHandle) {
      const h = el('span', 'au-row-drag', { 'data-au-row-drag': '1' });
      h.textContent = '⠿';
      this.rowDragHandle = h;
    }
    const anchor = this.masterChevron?.nextSibling ?? this.elCell.firstChild;
    if (this.rowDragHandle.parentElement !== this.elCell) {
      this.elCell.insertBefore(this.rowDragHandle, anchor);
    }
  }

  private setTextContent(text: string): void {
    if (this.lastContentKey !== '__text' || !this.valueSpan) {
      this.clearContent();
      this.valueSpan = el('span', 'au-cell-value');
      this.elCell.appendChild(this.valueSpan);
      this.lastContentKey = '__text';
    }
    this.valueSpan.textContent = text;
  }

  private setLinkContent(text: string, link: CellLink): void {
    if (this.lastContentKey !== '__link') {
      this.clearContent();
      const span = el('span', 'au-cell-value');
      // Not draggable: a drag that starts here selects a range.
      span.appendChild(el('a', 'au-cell-link', { tabindex: '-1', draggable: 'false' }));
      this.elCell.appendChild(span);
      this.lastContentKey = '__link';
    }
    const a = this.elCell.querySelector<HTMLAnchorElement>('.au-cell-link')!;
    a.href = link.url;
    a.title = link.tooltip ?? '';
    a.target = link.target ?? '';
    a.rel = link.target === '_blank' ? 'noopener' : '';
    a.textContent = text;
  }

  private renderGroupCell(node: RowNode<TData>, column: Column<TData>, container: HTMLElement): void {
    this.clearContent();
    // 'multipleColumns': each auto group column only shows content for nodes
    // at its own group level; every other row is blank in that column. The
    // grand-total footer (level -1) surfaces in the level-0 column.
    if (this.ctx.options.get('groupDisplayType') === 'multipleColumns') {
      const colLevel = this.ctx.columnModel.getAutoGroupLevel(column.colId);
      if (colLevel != null) {
        if (!node.group && !node.footer) return; // leaves stay blank
        const nodeLevel = node.footer ? Math.max(0, node.level) : node.level;
        if (nodeLevel !== colLevel) return;
      }
    }
    const wrap = el('div', 'au-group-cell');
    wrap.style.paddingLeft = `${Math.max(0, node.level) * INDENT_PX}px`;
    const expandable = isNodeExpandable(this.ctx, node);
    const chevron = el('span', 'au-group-expand' + (node.expanded ? ' au-expanded' : '') + (expandable ? '' : ' au-hidden'));
    chevron.setAttribute('data-au-expand', '1');
    chevron.textContent = '▶';
    chevron.style.fontSize = '9px';
    wrap.appendChild(chevron);
    const key = el('span', 'au-group-key');
    let keyText: string;
    if (node.footer) {
      keyText = footerLabel(node);
    } else if (node.group) {
      keyText = node.key ?? '';
    } else {
      // leaf in tree data shown under group column
      keyText = node.key ?? this.leafText(node);
    }
    // innerRenderer (autoGroupColumnDef.cellRendererParams): user-rendered KEY
    // content; chevron, indent, and child count stay grid-owned. Plain
    // function only — group cells rebuild every render pass, so a component
    // here would remount per frame. null/undefined output → default key text.
    const inner = (
      column.getColDef().cellRendererParams as
        | { innerRenderer?: (p: CellRendererParams<TData>) => string | HTMLElement | null }
        | undefined
    )?.innerRenderer;
    let rendered: string | HTMLElement | null = null;
    if (typeof inner === 'function') {
      rendered = inner({
        api: this.ctx.api,
        context: this.ctx.options.get('context'),
        data: node.data,
        node,
        column,
        colDef: column.getColDef(),
        value: node.key,
        valueFormatted: keyText,
        rowIndex: node.rowIndex,
        refreshCell: () => this.redraw(node),
      });
    }
    if (rendered instanceof HTMLElement) key.appendChild(rendered);
    else key.textContent = rendered ?? keyText;
    wrap.appendChild(key);
    if (node.group && !node.footer && node.allChildrenCount > 0 && showsChildCount(this.ctx)) {
      const count = el('span', 'au-group-count');
      count.textContent = `(${node.allChildrenCount})`;
      wrap.appendChild(count);
    }
    container.appendChild(wrap);
  }

  /** A data row's text in the group column: its value in the first data column. */
  private leafText(node: RowNode<TData>): string {
    const column = this.ctx.columnModel.getColumn(this.ctx.renderer.getGroupLeafColId());
    return node.data && column ? this.ctx.values.getFormattedValue(node, column) : '';
  }

  teardownRenderer(): void {
    if (this.rendererCleanup) {
      this.rendererCleanup();
      this.rendererCleanup = null;
    }
    if (this.rendererComp) {
      this.rendererComp.destroy?.();
      this.rendererComp = null;
    }
  }

  /** Renderer asked for a repaint; keeps the content key so comp.refresh() is used. */
  private redraw(node: RowNode<TData>): void {
    if (this.lastNode !== node) return; // the cell shows another row by now
    this.dirty = true;
    this.ctx.scheduleRender();
  }

  /** Does the painted value differ from the row's current one? */
  hasChanged(): boolean {
    const node = this.lastNode;
    const column = this.ctx.columnModel.getColumn(this.colId);
    if (!node || !column || this.lastEditing) return false;
    const now = column.isAutoGroupCol
      ? node.key
      : node.rowPinned == null && this.ctx.pending?.get(node.id, this.colId)
        ? this.ctx.pending.get(node.id, this.colId)!.value
        : this.ctx.values.getValue(node, column);
    return !sameValue(now, this.lastValue);
  }

  startFlash(seq: number): void {
    this.flashNode = this.lastNode;
    this.flashSeq = seq;
    this.elCell.classList.add('au-cell-flash');
  }

  /** Ends the flash started with `seq`; a later flash keeps running. */
  endFlash(seq: number): void {
    if (this.flashSeq !== seq) return;
    this.flashNode = null;
    this.elCell.classList.remove('au-cell-flash');
  }

  /** Force full re-render next update. */
  invalidate(): void {
    this.dirty = true;
    // An open editor stays in the cell: rebuilding it would take the focus and caret.
    if (this.lastContentKey !== '__editor') this.lastContentKey = '';
    this.lastLeft = -1;
    this.lastWidth = -1;
    this.lastColIndex = -1;
  }

  destroy(): void {
    // Detach the framework wrapper as a node first so any deferred framework
    // unmount still finds its container intact.
    if (this.fwWrapper) {
      this.fwWrapper.remove();
      this.fwWrapper = null;
    }
    this.teardownRenderer();
    this.elCell.remove();
  }
}

/** A region-slice of one displayed row (left/center/right share a RowCtrl). */
class RegionRow<TData> {
  readonly elRow: HTMLElement;
  private cells = new Map<string, CellCtrl<TData>>();
  // Per-frame write caches: skip DOM writes when the value is unchanged.
  private lastRowTop: number | null = null;
  private lastHeight = -1;
  private lastWidth = -1;
  private lastClassName = '';
  private lastAriaIndex = -1;
  private lastRowId: string | null = null;
  private lastZIndex = 0;
  private lastDisplayIndex: number | null = null;
  private lastAriaSelected: string | null = null;
  private lastAriaExpanded: string | null = null;
  private lastStyleRef: Readonly<Partial<CSSStyleDeclaration>> | null = null;
  private appliedStyleKeys: string[] | null = null;
  private visible = true;

  /**
   * ARIA: only the CENTER slice is the canonical `role="row"` (carrying
   * aria-rowindex / aria-selected / aria-expanded). The pinned left/right
   * slices are `role="presentation"` duplicates of the same logical row, but
   * their CELLS keep `role="gridcell"` + aria-colindex so assistive tech
   * reparents them into the grid correctly.
   */
  private detached = false;

  constructor(private ctx: GridContext<TData>, private container: HTMLElement, private canonical: boolean) {
    this.elRow = el('div', 'au-row', { role: canonical ? 'row' : 'presentation' });
    container.appendChild(this.elRow);
  }

  update(
    node: RowNode<TData>,
    displayIndex: number,
    columns: Column<TData>[],
    regionWidth: number,
    allColIndex: Map<string, number>,
  ): void {
    const e = this.elRow;
    if (node.rowTop !== this.lastRowTop) {
      e.style.transform = `translateY(${node.rowTop}px)`;
      this.lastRowTop = node.rowTop;
    }
    if (node.rowHeight !== this.lastHeight) {
      e.style.height = `${node.rowHeight}px`;
      this.lastHeight = node.rowHeight;
    }
    if (regionWidth !== this.lastWidth) {
      e.style.width = `${regionWidth}px`;
      this.lastWidth = regionWidth;
    }

    // reconcile cells
    const wanted = new Set<string>();
    for (const col of columns) wanted.add(col.colId);
    for (const [colId, cell] of this.cells) {
      if (!wanted.has(colId)) {
        cell.destroy();
        this.cells.delete(colId);
      }
    }
    let skip = 0;
    let spansRows = false;
    for (let ci = 0; ci < columns.length; ci++) {
      const col = columns[ci]!;
      let cell = this.cells.get(col.colId);
      if (skip > 0) {
        // Covered by a preceding colSpan cell: render nothing here.
        skip--;
        if (cell) {
          cell.destroy();
          this.cells.delete(col.colId);
        }
        continue;
      }
      if (!cell) {
        cell = new CellCtrl(this.ctx, col.colId);
        this.cells.set(col.colId, cell);
        this.elRow.appendChild(cell.elCell);
      }
      // Cell spanning (render layer). colSpan clips at the region edge;
      // rowSpan sums following display rows' heights and covers their cells.
      const def = col.getColDef();
      let spanWidth: number | null = null;
      let spanHeight: number | null = null;
      if (def.colSpan || def.rowSpan) {
        const params = {
          api: this.ctx.api,
          context: this.ctx.options.get('context'),
          data: node.data,
          node,
          column: col,
          colDef: def,
          value: this.ctx.values.getValue(node, col),
          rowIndex: displayIndex,
        };
        const cols = Math.max(1, Math.floor(def.colSpan?.(params) ?? 1));
        if (cols > 1) {
          spanWidth = col.actualWidth;
          for (let k = 1; k < cols && ci + k < columns.length; k++) {
            spanWidth += columns[ci + k]!.actualWidth;
            skip++;
          }
        }
        const rows = Math.max(1, Math.floor(def.rowSpan?.(params) ?? 1));
        if (rows > 1 && node.rowPinned == null) {
          spanHeight = node.rowHeight;
          spansRows = true;
          for (let k = 1; k < rows; k++) {
            const below = this.ctx.rowModel.getRow(displayIndex + k);
            if (!below) break;
            spanHeight += below.rowHeight;
          }
        }
      }
      cell.update(node, col, displayIndex, allColIndex.get(col.colId) ?? 0, spanWidth, spanHeight);
    }
    // A rowSpan cell paints below its own row: lift that row above the rows it
    // covers (earlier rows on top) and drop its paint containment.
    const zIndex = spansRows ? Math.max(1, this.ctx.rowModel.getRowCount() - displayIndex) : 0;
    if (zIndex !== this.lastZIndex) {
      e.style.zIndex = zIndex > 0 ? String(zIndex) : '';
      e.style.contain = zIndex > 0 ? 'layout' : '';
      this.lastZIndex = zIndex;
    }
  }

  setClass(cls: string): void {
    if (cls === this.lastClassName) return;
    this.elRow.className = cls;
    this.lastClassName = cls;
  }

  setRowMeta(cls: string, ariaRowIndex: number, rowId: string, displayIndex: number): void {
    if (!this.visible) {
      this.elRow.style.display = '';
      this.visible = true;
    }
    this.setClass(cls);
    if (this.canonical && ariaRowIndex !== this.lastAriaIndex) {
      this.elRow.setAttribute('aria-rowindex', String(ariaRowIndex));
      this.lastAriaIndex = ariaRowIndex;
    }
    if (rowId !== this.lastRowId) {
      this.elRow.setAttribute('data-au-row-id', rowId);
      this.lastRowId = rowId;
    }
    if (displayIndex !== this.lastDisplayIndex) {
      this.elRow.setAttribute('data-au-row-index', String(displayIndex));
      this.lastDisplayIndex = displayIndex;
    }
  }

  /** aria-selected / aria-expanded on the canonical row slice; null removes. */
  setAriaState(selected: string | null, expanded: string | null): void {
    if (!this.canonical) return;
    if (selected !== this.lastAriaSelected) {
      if (selected == null) this.elRow.removeAttribute('aria-selected');
      else this.elRow.setAttribute('aria-selected', selected);
      this.lastAriaSelected = selected;
    }
    if (expanded !== this.lastAriaExpanded) {
      if (expanded == null) this.elRow.removeAttribute('aria-expanded');
      else this.elRow.setAttribute('aria-expanded', expanded);
      this.lastAriaExpanded = expanded;
    }
  }

  /**
   * Apply the user's getRowStyle result. Called BEFORE update() each frame:
   * previously applied keys are cleared and positioning caches reset so the
   * positioning pass re-asserts transform/height/width (positioning always
   * wins for those; custom style wins for everything else, e.g. background).
   * The style object reference is cached by the band, so identical frames
   * short-circuit here.
   */
  applyRowStyle(style: Readonly<Partial<CSSStyleDeclaration>> | null): void {
    if (style === this.lastStyleRef) return;
    this.lastStyleRef = style;
    const st = this.elRow.style;
    if (this.appliedStyleKeys) {
      for (const k of this.appliedStyleKeys) {
        (st as unknown as Record<string, string>)[k] = '';
      }
      this.appliedStyleKeys = null;
      // Custom props may have shadowed positioning; force a positioning rewrite.
      this.lastRowTop = null;
      this.lastHeight = -1;
      this.lastWidth = -1;
      this.lastZIndex = -1;
    }
    if (style) {
      Object.assign(st, style);
      this.appliedStyleKeys = Object.keys(style);
    }
  }

  /**
   * Prepare a pooled (recycled) row for a new node: full cell invalidation and
   * clearing of leaked per-row custom styles. Write caches for class/attrs are
   * kept — they mirror the actual DOM, so identical writes stay skippable.
   * Rows exiting and re-entering within the same render pass (the steady
   * scrolling case) were never parked, so this is pure cache work.
   */
  rebind(): void {
    if (this.detached) {
      this.container.appendChild(this.elRow);
      this.detached = false;
    }
    if (!this.visible) {
      this.elRow.style.display = '';
      this.visible = true;
    }
    for (const cell of this.cells.values()) cell.invalidate();
  }

  /**
   * Detach an unused pooled row from the DOM (keeping the element and its
   * cell tree for later rebind). Only leftover free-list rows are parked —
   * never rows recycled within a render pass.
   */
  park(): void {
    this.elRow.remove();
    this.detached = true;
    this.elRow.removeAttribute('data-au-row-id');
    this.elRow.removeAttribute('data-au-row-index');
    this.lastRowId = null;
    this.lastDisplayIndex = null;
  }

  invalidateCells(colIds?: Set<string>, onlyChanged = false): void {
    for (const [colId, cell] of this.cells) {
      if ((!colIds || colIds.has(colId)) && (!onlyChanged || cell.hasChanged())) cell.invalidate();
    }
  }

  getCell(colId: string): CellCtrl<TData> | undefined {
    return this.cells.get(colId);
  }

  getCellElement(colId: string): HTMLElement | null {
    return this.cells.get(colId)?.elCell ?? null;
  }

  setVisible(visible: boolean): void {
    this.elRow.style.display = visible ? '' : 'none';
    this.visible = visible;
  }

  containsActiveElement(): boolean {
    return typeof document !== 'undefined' && document.activeElement != null && this.elRow.contains(document.activeElement);
  }

  destroy(): void {
    for (const cell of this.cells.values()) cell.destroy();
    this.cells.clear();
    this.elRow.remove();
  }
}

/** What `rowClass`, `getRowClass`, and `rowClassRules` add, each with a space in front. */
function appRowClasses<TData>(ctx: GridContext<TData>, node: RowNode<TData>, rowIndex: number): string {
  let cls = '';
  const add = (v: string | string[] | null | undefined): void => {
    if (v) cls += ' ' + (Array.isArray(v) ? v.join(' ') : v);
  };
  add(ctx.options.get('rowClass'));
  const params = { data: node.data, node, rowIndex };
  add(ctx.options.get('getRowClass')?.(params));
  const rules = ctx.options.get('rowClassRules');
  for (const c in rules) if (rules[c](params)) add(c);
  return cls;
}

interface PooledRow<TData> {
  left: RegionRow<TData>;
  center: RegionRow<TData>;
  right: RegionRow<TData>;
  node: RowNode<TData>;
  parked: boolean;
  // rowClass/getRowStyle cache: recomputed only when this signature changes.
  clsNode: RowNode<TData> | null;
  clsVersion: number;
  clsIndex: number;
  clsSelected: boolean | undefined;
  cls: string;
  style: Partial<CSSStyleDeclaration> | null;
}

/**
 * Manages the pool of row elements for one horizontal band of the grid
 * (main body, pinned-top, pinned-bottom) across the three column regions.
 *
 * Recycling: rows leaving the visible window are pushed onto a free list with
 * their DOM intact; entering rows claim a free entry (rebind = full cell
 * invalidate) before any new allocation. The free list is trimmed beyond
 * ~1.5x the window size; leftover free rows are parked (hidden, identity
 * attributes removed) so they never surface stale content.
 */
export class RowBand<TData> {
  private rows = new Map<string, PooledRow<TData>>();
  private hoveredId: string | null = null;
  private free: PooledRow<TData>[] = [];

  constructor(
    private ctx: GridContext<TData>,
    private containers: { left: HTMLElement; center: HTMLElement; right: HTMLElement },
    private pinned: 'top' | 'bottom' | null,
  ) {}

  /**
   * Render the given nodes (already the visible window). `ariaOffset` maps a
   * display row index to its 1-based aria-rowindex (header rows + preceding
   * bands included). `allColIndex` is the shared displayed-column index map
   * built once per render pass by GridRenderer.
   */
  render(
    nodes: RowNode<TData>[],
    leftCols: Column<TData>[],
    centerCols: Column<TData>[],
    rightCols: Column<TData>[],
    regionWidths: { left: number; center: number; right: number },
    ariaOffset: number,
    allColIndex: Map<string, number>,
  ): void {
    const wanted = new Set<string>();
    for (const n of nodes) wanted.add(n.id);

    // Rows leaving the window go to the free list (DOM kept for recycling).
    for (const [id, row] of this.rows) {
      if (!wanted.has(id)) {
        this.releaseFocusIfInside(row);
        this.rows.delete(id);
        this.free.push(row);
      }
    }

    const ctx = this.ctx;
    const getRowStyle = ctx.options.get('getRowStyle');
    const selectionActive = !!ctx.options.get('rowSelection');

    for (const node of nodes) {
      let row = this.rows.get(node.id);
      if (!row) {
        const reuse = this.free.pop();
        if (reuse) {
          row = reuse;
          row.parked = false;
          row.left.rebind();
          row.center.rebind();
          row.right.rebind();
          row.clsNode = null; // force class/style recompute for the new node
        } else {
          row = {
            left: new RegionRow(ctx, this.containers.left, false),
            center: new RegionRow(ctx, this.containers.center, true),
            right: new RegionRow(ctx, this.containers.right, false),
            node,
            parked: false,
            clsNode: null,
            clsVersion: -1,
            clsIndex: -1,
            clsSelected: undefined,
            cls: '',
            style: null,
          };
        }
        this.rows.set(node.id, row);
      }
      row.node = node;
      const displayIndex = node.rowIndex;
      const selected = node.isSelected();

      // rowClass()/getRowStyle() user callbacks run only when the row's
      // (node, version, displayIndex, selected) signature changed.
      if (
        row.clsNode !== node ||
        row.clsVersion !== node.__version ||
        row.clsIndex !== displayIndex ||
        row.clsSelected !== selected
      ) {
        row.clsNode = node;
        row.clsVersion = node.__version;
        row.clsIndex = displayIndex;
        row.clsSelected = selected;
        row.cls = this.rowClass(node, displayIndex);
        row.style = getRowStyle ? getRowStyle({ data: node.data, node, rowIndex: displayIndex }) ?? null : null;
      }

      const ariaIndex = ariaOffset + displayIndex + 1;
      const cls = node.id === this.hoveredId ? `${row.cls} au-row-hover` : row.cls;
      row.left.setRowMeta(cls, ariaIndex, node.id, displayIndex);
      row.center.setRowMeta(cls, ariaIndex, node.id, displayIndex);
      row.right.setRowMeta(cls, ariaIndex, node.id, displayIndex);
      const expandable = isNodeExpandable(this.ctx, node);
      row.center.setAriaState(
        selectionActive && node.rowPinned == null ? (selected === true ? 'true' : 'false') : null,
        expandable ? (node.expanded ? 'true' : 'false') : null,
      );
      // Custom row style first (clears stale keys), then positioning pass.
      row.left.applyRowStyle(row.style);
      row.center.applyRowStyle(row.style);
      row.right.applyRowStyle(row.style);
      row.left.update(node, displayIndex, leftCols, regionWidths.left, allColIndex);
      row.center.update(node, displayIndex, centerCols, regionWidths.center, allColIndex);
      row.right.update(node, displayIndex, rightCols, regionWidths.right, allColIndex);
    }

    // Trim the free list beyond ~1.5x the window size.
    const maxFree = Math.ceil(nodes.length * 1.5);
    while (this.free.length > maxFree) {
      const r = this.free.pop()!;
      r.left.destroy();
      r.center.destroy();
      r.right.destroy();
    }
    // Park remaining free rows so they don't show stale content.
    for (const r of this.free) {
      if (!r.parked) {
        r.parked = true;
        r.left.park();
        r.center.park();
        r.right.park();
      }
    }
  }

  /**
   * C19: a row about to be recycled/destroyed may contain document.activeElement
   * (a focused cell or embedded control). Move focus to the grid root so
   * keyboard interaction keeps working instead of falling back to <body>.
   */
  private releaseFocusIfInside(row: PooledRow<TData>): void {
    if (typeof document === 'undefined') return;
    if (row.left.containsActiveElement() || row.center.containsActiveElement() || row.right.containsActiveElement()) {
      this.ctx.renderer.eRoot.focus({ preventScroll: true });
    }
  }

  private rowClass(node: RowNode<TData>, displayIndex: number): string {
    let cls = 'au-row';
    cls += displayIndex % 2 === 1 ? ' au-row-odd' : ' au-row-even';
    if (node.group && !node.footer) cls += ' au-row-group';
    if (node.footer) cls += ' au-row-footer';
    if (node.isSelected() === true) cls += ' au-row-selected';
    if (this.pinned) cls += ` au-row-pinned-${this.pinned}`;
    return cls + appRowClasses(this.ctx, node, displayIndex);
  }

  getCellElement(rowId: string, colId: string): HTMLElement | null {
    const row = this.rows.get(rowId);
    if (!row) return null;
    return (
      row.left.getCellElement(colId) ?? row.center.getCellElement(colId) ?? row.right.getCellElement(colId)
    );
  }

  /** Elements are reused for other rows, so the hover class follows the row and not the element. */
  setHovered(rowId: string | null): void {
    const before = this.hoveredId;
    this.hoveredId = rowId;
    for (const id of [before, rowId]) {
      const row = id === null ? undefined : this.rows.get(id);
      if (!row) continue;
      const cls = id === rowId ? `${row.cls} au-row-hover` : row.cls;
      for (const slice of [row.left, row.center, row.right]) slice.setClass(cls);
    }
  }

  /** Row classes and styles depend on something new. */
  invalidateRowStyles(): void {
    for (const row of this.rows.values()) row.clsNode = null;
  }

  invalidateAll(colIds?: Set<string>, onlyChanged = false): void {
    for (const row of this.rows.values()) {
      row.left.invalidateCells(colIds, onlyChanged);
      row.center.invalidateCells(colIds, onlyChanged);
      row.right.invalidateCells(colIds, onlyChanged);
      row.clsNode = null;
    }
  }

  getCell(rowId: string, colId: string): CellCtrl<TData> | undefined {
    const row = this.rows.get(rowId);
    return row && (row.center.getCell(colId) ?? row.left.getCell(colId) ?? row.right.getCell(colId));
  }

  /** Drop these rows' elements; the next render builds new ones. */
  removeRows(rowIds: Set<string>): void {
    for (const id of rowIds) {
      const row = this.rows.get(id);
      if (!row) continue;
      this.releaseFocusIfInside(row);
      row.left.destroy();
      row.center.destroy();
      row.right.destroy();
      this.rows.delete(id);
    }
  }

  invalidateRows(rowIds: Set<string>, colIds?: Set<string>, onlyChanged = false): void {
    for (const [id, row] of this.rows) {
      if (rowIds.has(id)) {
        row.left.invalidateCells(colIds, onlyChanged);
        row.center.invalidateCells(colIds, onlyChanged);
        row.right.invalidateCells(colIds, onlyChanged);
        row.clsNode = null;
      }
    }
  }

  clear(): void {
    for (const row of this.rows.values()) {
      row.left.destroy();
      row.center.destroy();
      row.right.destroy();
    }
    this.rows.clear();
    for (const row of this.free) {
      row.left.destroy();
      row.center.destroy();
      row.right.destroy();
    }
    this.free = [];
  }

  destroy(): void {
    this.clear();
  }
}

/* ------------------------------------------------------------- full width */

interface FullWidthRow<TData> {
  elRow: HTMLElement;
  elCell: HTMLElement;
  node: RowNode<TData>;
  lastVersion: number;
  lastExpanded: boolean | null;
  lastTop: number | null;
  lastHeight: number;
  lastWidth: number;
  lastClassName: string;
  /** What the application's row classes and styles were worked out for. */
  appNode: RowNode<TData> | null;
  appVersion: number;
  appIndex: number;
  appSelected: boolean | undefined;
  appClasses: string;
  styleKeys: string[];
  lastAriaIndex: number;
  contentKey: string;
  fwWrapper: HTMLElement | null;
  rendererCleanup: (() => void) | null;
  rendererComp: CellRendererComp<TData> | null;
}

/**
 * Renders full-width rows (groupDisplayType 'groupRows' group rows and
 * isFullWidthRow leaf rows) into the dedicated .au-fullwidth-container. The
 * container is y-synced (translateY) with body scroll by GridRenderer and
 * pinned to the viewport on the x axis. Rows carry the standard
 * data-au-row-id/-index attributes; the single cell carries
 * data-au-col="au-fullwidth" so delegated events resolve the row even though
 * no real column exists for it.
 */
export class FullWidthBand<TData> {
  private rows = new Map<string, FullWidthRow<TData>>();

  constructor(private ctx: GridContext<TData>, private container: HTMLElement) {}

  render(nodes: RowNode<TData>[], width: number, ariaOffset: number, groupRowsMode: boolean): void {
    if (nodes.length === 0 && this.rows.size === 0) return;
    const wanted = new Set<string>();
    for (const n of nodes) wanted.add(n.id);
    for (const [id, row] of this.rows) {
      if (!wanted.has(id)) {
        this.destroyRow(row);
        this.rows.delete(id);
      }
    }
    const selectionActive = !!this.ctx.options.get('rowSelection');
    for (const node of nodes) {
      let row = this.rows.get(node.id);
      if (!row) {
        const elCell = el('div', 'au-cell au-fullwidth-cell', {
          role: 'gridcell',
          'data-au-col': 'au-fullwidth',
          'aria-colindex': '1',
          tabindex: '-1',
        });
        elCell.style.width = '100%';
        elCell.style.left = '0';
        const elRow = el('div', 'au-row au-fullwidth-row', { role: 'row' });
        elRow.appendChild(elCell);
        this.container.appendChild(elRow);
        row = {
          elRow,
          elCell,
          node,
          lastVersion: -1,
          lastExpanded: null,
          lastTop: null,
          lastHeight: -1,
          lastWidth: -1,
          lastClassName: '',
          appNode: null,
          appVersion: -1,
          appIndex: -1,
          appSelected: undefined,
          appClasses: '',
          styleKeys: [],
          lastAriaIndex: -1,
          contentKey: '',
          fwWrapper: null,
          rendererCleanup: null,
          rendererComp: null,
        };
        this.rows.set(node.id, row);
      }
      row.node = node;
      this.updateRow(row, node, width, ariaOffset, groupRowsMode, selectionActive);
    }
  }

  private updateRow(
    row: FullWidthRow<TData>,
    node: RowNode<TData>,
    width: number,
    ariaOffset: number,
    groupRowsMode: boolean,
    selectionActive: boolean,
  ): void {
    const e = row.elRow;
    const displayIndex = node.rowIndex;
    if (node.rowTop !== row.lastTop) {
      e.style.transform = `translateY(${node.rowTop}px)`;
      row.lastTop = node.rowTop;
    }
    if (node.rowHeight !== row.lastHeight) {
      e.style.height = `${node.rowHeight}px`;
      row.lastHeight = node.rowHeight;
    }
    if (width !== row.lastWidth) {
      e.style.width = `${width}px`;
      row.lastWidth = width;
    }
    const selected = node.isSelected();
    let cls = 'au-row au-fullwidth-row';
    cls += displayIndex % 2 === 1 ? ' au-row-odd' : ' au-row-even';
    if (node.detail) cls += ' au-detail-row';
    if (node.group && !node.footer) cls += ' au-row-group';
    if (node.footer) cls += ' au-row-footer';
    if (selected === true) cls += ' au-row-selected';
    // The application's classes and styles are for its data rows. A detail panel has its master's
    // data, so a rule about that row would mark the panel too.
    if (!node.detail && !(groupRowsMode && node.group)) {
      if (row.appNode !== node || row.appVersion !== node.__version || row.appIndex !== displayIndex || row.appSelected !== selected) {
        row.appNode = node;
        row.appVersion = node.__version;
        row.appIndex = displayIndex;
        row.appSelected = selected;
        row.appClasses = appRowClasses(this.ctx, node, displayIndex);
        this.applyStyle(row, this.ctx.options.get('getRowStyle')?.({ data: node.data, node, rowIndex: displayIndex }) ?? null);
      }
      cls += row.appClasses;
    }
    if (cls !== row.lastClassName) {
      e.className = cls;
      row.lastClassName = cls;
    }
    e.setAttribute('data-au-row-id', node.id);
    e.setAttribute('data-au-row-index', String(displayIndex));
    const ariaIndex = ariaOffset + displayIndex + 1;
    if (ariaIndex !== row.lastAriaIndex) {
      e.setAttribute('aria-rowindex', String(ariaIndex));
      row.lastAriaIndex = ariaIndex;
    }
    const expandable = isNodeExpandable(this.ctx, node);
    if (expandable) e.setAttribute('aria-expanded', node.expanded ? 'true' : 'false');
    else e.removeAttribute('aria-expanded');
    if (selectionActive) e.setAttribute('aria-selected', selected === true ? 'true' : 'false');
    else e.removeAttribute('aria-selected');

    // content
    if (groupRowsMode && node.group) {
      const key = `g|${node.__version}|${node.expanded ? 1 : 0}|${node.allChildrenCount}`;
      if (row.contentKey === key) return;
      row.contentKey = key;
      this.clearRowContent(row);
      const wrap = el('div', 'au-group-cell');
      wrap.style.paddingLeft = `${Math.max(0, node.level) * INDENT_PX}px`;
      const chevron = el('span', 'au-group-expand' + (node.expanded ? ' au-expanded' : '') + (expandable ? '' : ' au-hidden'));
      chevron.setAttribute('data-au-expand', '1');
      chevron.textContent = '▶';
      chevron.style.fontSize = '9px';
      wrap.appendChild(chevron);
      const keyEl = el('span', 'au-group-key');
      keyEl.textContent = node.key ?? '';
      wrap.appendChild(keyEl);
      if (node.allChildrenCount > 0 && showsChildCount(this.ctx)) {
        const count = el('span', 'au-group-count');
        count.textContent = `(${node.allChildrenCount})`;
        wrap.appendChild(count);
      }
      row.elCell.appendChild(wrap);
      return;
    }

    // Detail rows and isFullWidthRow leaves: user-rendered full-width content.
    const key = `fw|${node.__version}`;
    if (row.contentKey === key) return;
    const repaint = row.contentKey !== '';
    row.contentKey = key;
    const renderer = node.detail
      ? this.ctx.options.get('detailCellRenderer')
      : this.ctx.options.get('fullWidthCellRenderer');
    const params = {
      api: this.ctx.api,
      context: this.ctx.options.get('context'),
      data: node.data,
      node,
      column: null,
      colDef: null,
      value: node.data,
      valueFormatted: '',
      rowIndex: displayIndex,
      refreshCell: () => {
        row.contentKey = '';
        this.ctx.scheduleRender();
      },
      // Detail renderers additionally receive detailCellRendererParams.
      ...(node.detail ? { detailParams: this.ctx.options.get('detailCellRendererParams') } : {}),
    } as unknown as CellRendererParams<TData>;
    if (repaint && row.rendererComp?.refresh?.(params)) return; // the component updated itself
    this.clearRowContent(row);
    if (!renderer) {
      row.elCell.textContent = '';
      return;
    }
    if (typeof renderer === 'object' && renderer !== null && '__frameworkComponent' in renderer) {
      if (this.ctx.frameworkAdapter) {
        // Same wrapper-mount mechanism as CellCtrl: fresh dedicated container
        // per mount; old wrappers are detached intact.
        const wrap = el('span', 'au-fw-mount');
        row.elCell.appendChild(wrap);
        row.fwWrapper = wrap;
        row.rendererCleanup = this.ctx.frameworkAdapter.render(
          (renderer as { __frameworkComponent: unknown }).__frameworkComponent,
          params as unknown as Record<string, unknown>,
          wrap,
        );
      }
      return;
    }
    if (typeof renderer === 'function') {
      const isClass = !!(renderer as { prototype?: { init?: unknown } }).prototype?.init;
      if (isClass) {
        const comp = new (renderer as new () => CellRendererComp<TData>)();
        row.rendererComp = comp;
        row.elCell.appendChild(comp.init(params));
        return;
      }
      const out = (renderer as (p: CellRendererParams<TData>) => string | HTMLElement | null)(params);
      if (out instanceof HTMLElement) row.elCell.appendChild(out);
      else {
        const span = el('span', 'au-cell-value');
        span.textContent = out ?? '';
        row.elCell.appendChild(span);
      }
    }
  }

  /** Position and size stay the grid's. */
  private applyStyle(row: FullWidthRow<TData>, style: Readonly<Partial<CSSStyleDeclaration>> | null): void {
    const st = row.elRow.style;
    for (const k of row.styleKeys) (st as unknown as Record<string, string>)[k] = '';
    row.styleKeys = style ? Object.keys(style) : [];
    if (style) Object.assign(st, style);
    st.transform = `translateY(${row.lastTop}px)`;
    st.height = `${row.lastHeight}px`;
    st.width = `${row.lastWidth}px`;
  }

  /** Row classes and styles depend on something new. */
  invalidateRowStyles(): void {
    for (const row of this.rows.values()) row.appNode = null;
  }

  private clearRowContent(row: FullWidthRow<TData>): void {
    if (row.fwWrapper) {
      row.fwWrapper.remove();
      row.fwWrapper = null;
    }
    if (row.rendererCleanup) {
      row.rendererCleanup();
      row.rendererCleanup = null;
    }
    if (row.rendererComp) {
      row.rendererComp.destroy?.();
      row.rendererComp = null;
    }
    row.elCell.textContent = '';
  }

  private destroyRow(row: FullWidthRow<TData>): void {
    if (typeof document !== 'undefined' && document.activeElement && row.elRow.contains(document.activeElement)) {
      this.ctx.renderer.eRoot.focus({ preventScroll: true });
    }
    this.clearRowContent(row);
    row.elRow.remove();
  }

  /** Detail rows with a live panel, most recently opened first. */
  getDetailNodes(): RowNode<TData>[] {
    const out: RowNode<TData>[] = [];
    for (const row of this.rows.values()) if (row.node.detail) out.unshift(row.node);
    return out;
  }

  getRowElement(rowId: string): HTMLElement | null {
    return this.rows.get(rowId)?.elRow ?? null;
  }

  getCellElement(rowId: string): HTMLElement | null {
    return this.rows.get(rowId)?.elCell ?? null;
  }

  invalidateAll(): void {
    for (const row of this.rows.values()) {
      row.contentKey = '';
      row.appNode = null;
    }
  }

  removeRows(rowIds: Set<string>): void {
    for (const id of rowIds) {
      const row = this.rows.get(id);
      if (!row) continue;
      this.destroyRow(row);
      this.rows.delete(id);
    }
  }

  clear(): void {
    for (const row of this.rows.values()) this.destroyRow(row);
    this.rows.clear();
  }

  destroy(): void {
    this.clear();
  }
}
