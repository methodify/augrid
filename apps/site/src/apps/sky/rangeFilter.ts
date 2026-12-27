import type { FilterComp, FilterParams, IRowNode } from '@augrid/core';

export interface RangeParams {
  /** Ends of the axis. */
  from: number;
  to: number;
  /** Bars are evenly spaced in the logarithm. */
  log?: boolean;
  unit?: string;
}
interface Range { from: number | null; to: number | null }
const BINS = 44;

/** A number filter with the column's distribution over it. Drag across the bars, or type either end. */
export class RangeFilter<T> implements FilterComp<T> {
  private p!: FilterParams<T>;
  private axis!: RangeParams;
  private range: Range = { from: null, to: null };
  private gui: HTMLElement | null = null;
  private bars: HTMLElement[] = [];
  private inputs: HTMLInputElement[] = [];

  init(p: FilterParams<T>) {
    this.p = p;
    this.axis = p.colParams as RangeParams;
  }
  doesFilterPass(_: IRowNode<T>, value: unknown) {
    const { from, to } = this.range;
    return typeof value === 'number' && (from == null || value >= from) && (to == null || value <= to);
  }
  getModel = () => (this.range.from == null && this.range.to == null ? null : this.range);
  setModel(model: unknown) {
    this.range = (model as Range | null) ?? { from: null, to: null };
    this.paint();
  }

  private scale = (v: number) => (this.axis.log ? Math.log10(Math.max(v, 1e-6)) : v);
  private bin = (v: number) => {
    const a = this.scale(this.axis.from);
    const b = this.scale(this.axis.to);
    return Math.max(0, Math.min(BINS - 1, Math.floor(((this.scale(v) - a) / (b - a)) * BINS)));
  };
  private edge = (k: number) => {
    const a = this.scale(this.axis.from);
    const b = this.scale(this.axis.to);
    const v = a + ((b - a) * k) / BINS;
    return +(this.axis.log ? 10 ** v : v).toPrecision(3);
  };

  private set(from: number | null, to: number | null) {
    this.range = { from, to };
    this.paint();
    this.p.onModelChange(this.getModel());
  }

  getGui(): HTMLElement {
    if (this.gui) return this.gui;
    const e = document.createElement('div');
    e.className = 'sky-range';
    const counts = new Array<number>(BINS).fill(0);
    this.p.api.forEachLeafNode((n) => {
      const v = this.p.getValue(n);
      if (typeof v === 'number') counts[this.bin(v)]!++;
    });
    const top = Math.max(...counts, 1);
    const chart = document.createElement('div');
    chart.className = 'sky-bars';
    chart.setAttribute('aria-hidden', 'true');
    this.bars = counts.map((c) => {
      const b = document.createElement('i');
      b.style.height = `${c ? Math.max(5, Math.sqrt(c / top) * 100) : 0}%`;
      chart.append(b);
      return b;
    });
    const at = (x: number) => {
      const r = chart.getBoundingClientRect();
      return Math.max(0, Math.min(BINS - 1, Math.floor(((x - r.left) / r.width) * BINS)));
    };
    let start = -1;
    let ends: [number, number] = [0, 0];
    chart.addEventListener('pointerdown', (ev) => { start = at(ev.clientX); ends = [start, start]; chart.setPointerCapture(ev.pointerId); this.light(ends); });
    chart.addEventListener('pointermove', (ev) => {
      if (start < 0) return;
      const k = at(ev.clientX);
      ends = [Math.min(start, k), Math.max(start, k)];
      this.light(ends);
    });
    chart.addEventListener('pointerup', () => {
      if (start < 0) return;
      start = -1;
      this.set(ends[0] === 0 ? null : this.edge(ends[0]), ends[1] === BINS - 1 ? null : this.edge(ends[1] + 1));
    });
    const row = document.createElement('div');
    row.className = 'sky-ends';
    this.inputs = (['from', 'to'] as const).map((key) => {
      const i = document.createElement('input');
      i.inputMode = 'decimal';
      i.setAttribute('aria-label', `${this.p.column.getHeaderName()} ${key}`);
      i.placeholder = `${this.axis[key].toLocaleString('en')}`.replace('-', '\u2212');
      i.addEventListener('change', () => {
        const n = Number(i.value.replace('\u2212', '-').replaceAll(',', ''));
        this.set(...((key === 'from' ? [i.value === '' || Number.isNaN(n) ? null : n, this.range.to] : [this.range.from, i.value === '' || Number.isNaN(n) ? null : n]) as [number | null, number | null]));
      });
      return i;
    });
    row.append(this.inputs[0]!, document.createTextNode('to'), this.inputs[1]!, document.createTextNode(this.axis.unit ?? ''));
    e.append(chart, row);
    this.gui = e;
    this.paint();
    return e;
  }

  private light([a, b]: [number, number]) {
    this.bars.forEach((bar, k) => bar.classList.toggle('sky-out', k < a || k > b));
  }
  private paint() {
    if (!this.gui) return;
    const { from, to } = this.range;
    this.light([from == null ? 0 : this.bin(from), to == null ? BINS : this.bin(to * (1 - 1e-9))]);
    this.inputs[0]!.value = from == null ? '' : String(from);
    this.inputs[1]!.value = to == null ? '' : String(to);
  }
  destroy() {
    this.gui?.remove();
  }
}
