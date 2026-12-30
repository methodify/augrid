import type { GridContext } from '../context.js';
import type { Column } from '../columns/column.js';
import type { RowNode } from '../rows/rowNode.js';
import type { StatusBarFormatParams, StatusBarOptions, StatusBarSlot } from '../types/statusBar.js';
import { el } from '../utils/dom.js';
import { toDisplayString } from '../utils/general.js';
import { loadedRow } from '../rows/rowModel.js';
import { rowsInRanges, summarizeByRule, summarizeRanges, type RuleFigure } from './rangeStats.js';

type Figure = StatusBarFormatParams['aggregate'];
type Label = Exclude<Figure, 'custom'> | 'partial';

const LABELS: Record<Label, string> = {
  sum: 'Sum',
  avg: 'Average',
  min: 'Min',
  max: 'Max',
  count: 'Count',
  first: 'First',
  last: 'Last',
  partial: 'loaded rows only',
};

/** Foot-of-grid bar: host slots left and right, selection summary between. */
export class StatusBar<TData = unknown> {
  private bar: HTMLElement;
  private left: HTMLElement;
  private summary: HTMLElement;
  private right: HTMLElement;
  private cleanups: (() => void)[] = [];
  private waitingForAdapter = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private ctx: GridContext<TData>, host: HTMLElement) {
    this.bar = el('div', 'au-status-bar', { role: 'presentation' });
    this.left = el('div', 'au-status-slot');
    this.summary = el('div', 'au-status-summary', { role: 'status' });
    this.right = el('div', 'au-status-slot');
    this.bar.append(this.left, this.summary, this.right);
    host.appendChild(this.bar);
    this.mountSlots();
    ctx.events.addEventListener('cellSelectionChanged', this.onSelection);
    ctx.events.addEventListener('modelUpdated', this.schedule);
    ctx.events.addEventListener('cellValueChanged', this.schedule);
    this.refresh();
  }

  private opts(): StatusBarOptions<TData> {
    const o = this.ctx.options.get('statusBar');
    return typeof o === 'object' ? o : {};
  }

  private onSelection = (e: { finished: boolean }): void => {
    // Summaries walk every selected cell: wait for the drag to end.
    if (e.finished) this.schedule();
  };

  /** Coalesces bursts (streaming updates, held shift+arrow) into one pass. */
  private schedule = (): void => {
    if (this.timer != null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.refresh();
    }, 50);
  };

  /** A wrapper attaches its adapter after the grid is built; mount then. */
  onRender(): void {
    if (this.waitingForAdapter && this.ctx.frameworkAdapter) this.mountSlots();
  }

  private mountSlots(): void {
    this.runCleanups();
    this.waitingForAdapter = false;
    const { left, right } = this.opts();
    this.mount(this.left, left);
    this.mount(this.right, right);
  }

  private mount(host: HTMLElement, slot: StatusBarSlot<TData> | undefined): void {
    host.textContent = '';
    if (!slot) return;
    const params = { api: this.ctx.api, context: this.ctx.options.get('context') };
    if (typeof slot === 'function') {
      const out = slot(params);
      if (typeof out === 'string') host.textContent = out;
      else host.appendChild(out);
    } else if ('__frameworkComponent' in slot) {
      if (!this.ctx.frameworkAdapter) {
        this.waitingForAdapter = true;
        return;
      }
      const wrap = el('span', 'au-fw-mount');
      host.appendChild(wrap);
      const cleanup = this.ctx.frameworkAdapter.render(slot.__frameworkComponent, params, wrap);
      this.cleanups.push(() => {
        wrap.remove();
        cleanup();
      });
    } else host.appendChild(slot);
  }

  refresh(): void {
    const { ctx } = this;
    if (ctx.destroyed) return;
    this.summary.textContent = '';
    const ranges = ctx.range?.getCellRanges() ?? [];
    if (ranges.length === 0) return;
    const o = this.opts();
    const s = summarizeRanges(ctx, ranges);
    const add = (cls: string, label: string | null, text: string): void => {
      const item = el('span', cls);
      if (label != null) {
        const l = el('span', 'au-status-label');
        l.textContent = label;
        item.appendChild(l);
      }
      item.appendChild(document.createTextNode(text));
      this.summary.appendChild(item);
    };
    const label = (k: Label): string => o.labels?.[k] ?? LABELS[k];

    if (o.selection !== false) add('au-status-selection', null, this.describe());
    const { aggregateFor } = o;
    let nodes: RowNode<TData>[] | null = null;
    const all = (): RowNode<TData>[] => (nodes ??= rowsInRanges(ctx, ranges));
    const wanted = o.aggregates ?? (['sum', 'avg', 'count'] as const);
    if (aggregateFor) {
      const figures = summarizeByRule(ctx, ranges, (node, col) => aggregateFor({ node, colId: col.colId }));
      if (figures.length === 1 || o.mixedAggregates === 'each') {
        for (const f of figures) {
          if (f.value == null || f.rule === 'none') continue;
          const [agg, name] = typeof f.rule === 'object' ? (['custom', f.rule.label] as const) : ([f.rule, label(f.rule)] as const);
          add(`au-status-item au-status-${agg}`, name, this.format(f.value, agg, o, () => [...f.nodes], f.first));
        }
      }
    }
    for (const agg of wanted) {
      if (aggregateFor && agg !== 'count') continue;
      const v = agg === 'count' ? s.cellCount : s[agg];
      if (v == null) continue;
      add(`au-status-item au-status-${agg}`, label(agg), this.format(v, agg, o, all));
    }
    if (s.partial) add('au-status-partial', null, label('partial'));
  }

  private format(
    value: number,
    aggregate: Figure,
    o: StatusBarOptions<TData>,
    nodes: () => RowNode<TData>[],
    cell?: RuleFigure<TData>['first'],
  ): string {
    if (o.formatValue) {
      return o.formatValue({
        value,
        aggregate,
        // Collected only when read: a selection can hold a great many rows.
        get nodes() {
          return nodes();
        },
      });
    }
    if (cell) {
      if (cell.col.getColDef().valueFormatter) return this.ctx.values.formatValue(cell.node, cell.col, value);
    } else if (aggregate !== 'count') {
      const r = this.ctx.range!.getCellRanges()[0]!;
      const col = this.ctx.columnModel.getColumn(r.colIds[0]!);
      const node = loadedRow(this.ctx.rowModel, Math.min(r.startRowIndex, r.endRowIndex));
      if (node && col?.getColDef().valueFormatter) return this.ctx.values.formatValue(node, col, value);
    }
    return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }

  /** "Bags : Belts, Aug : Oct" for the latest range, "+n" for the others. */
  private describe(): string {
    const ranges = this.ctx.range!.getCellRanges();
    const r = ranges[ranges.length - 1]!;
    const span = (a: string, b: string): string => (a === b ? a : `${a} : ${b}`);
    const rowName = (i: number): string => {
      const node = loadedRow(this.ctx.rowModel, i);
      return node ? this.rowLabel(node) : '…';
    };
    const colName = (id: string | undefined): string =>
      (id && this.ctx.columnModel.getColumn(id)?.getHeaderName()) || '';
    const rows = span(
      rowName(Math.min(r.startRowIndex, r.endRowIndex)),
      rowName(Math.max(r.startRowIndex, r.endRowIndex)),
    );
    const cols = span(colName(r.colIds[0]), colName(r.colIds[r.colIds.length - 1]));
    return `${rows}, ${cols}` + (ranges.length > 1 ? ` +${ranges.length - 1}` : '');
  }

  private rowLabel(node: RowNode<TData>): string {
    const custom = this.opts().rowLabel;
    if (custom) return custom({ node });
    if (node.key != null) return node.key;
    const cols = this.ctx.columnModel.getDisplayedColumns();
    // A leaf under a group column is known by what that cell shows.
    const shown = cols.find((c) => c.isAutoGroupCol);
    const text = shown && this.ctx.renderer.getCellElement({ rowIndex: node.rowIndex, colId: shown.colId, rowPinned: null })?.textContent;
    if (text) return text.replace(/^▶/, '').trim();
    const col: Column<TData> | undefined = cols
      .find((c) => !c.isAutoGroupCol && c.colId !== 'au-selection-col');
    return col ? this.ctx.values.getFormattedValue(node, col) : toDisplayString(node.id);
  }

  private runCleanups(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
  }

  destroy(): void {
    if (this.timer != null) clearTimeout(this.timer);
    this.ctx.events.removeEventListener('cellSelectionChanged', this.onSelection);
    this.ctx.events.removeEventListener('modelUpdated', this.schedule);
    this.ctx.events.removeEventListener('cellValueChanged', this.schedule);
    this.runCleanups();
    this.bar.remove();
  }
}
