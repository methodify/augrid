import type { Column } from '../columns/column.js';
import type { GridContext } from '../context.js';
import type { ColumnRule } from '../types/cellStates.js';
import { el } from '../utils/dom.js';

type Region = 'left' | 'center' | 'right';
const REGIONS: readonly Region[] = ['left', 'center', 'right'];

export interface OverlayPass<TData> {
  displayed: { left: Column<TData>[]; center: Column<TData>[]; right: Column<TData>[]; all: Column<TData>[] };
  widths: { left: number; center: number; right: number };
  /** Rendered row window (inclusive); last < first when there are no rows. */
  first: number;
  last: number;
  scrollLeft: number;
  rules: ReadonlyMap<string, ColumnRule>;
  /** Px from the top of the grid to the leaf header level / to the body. */
  leafHeaderTop: number;
  bodyTop: number;
  pinnedBottomHeight: number;
}

/** Absolutely positioned boxes, reused between passes and hidden when spare. */
class BoxPool {
  private boxes: { e: HTMLElement; key: string }[] = [];
  private used = 0;

  constructor(private parent: HTMLElement) {}

  begin(): void {
    this.used = 0;
  }

  put(cls: string, left: number, top: number, width: number, height: number, border = ''): HTMLElement {
    let b = this.boxes[this.used];
    if (!b) {
      b = { e: el('div'), key: '' };
      this.parent.appendChild(b.e);
      this.boxes.push(b);
    }
    this.used++;
    const key = `${cls}|${left}|${top}|${width}|${height}|${border}`;
    if (key !== b.key) {
      b.key = key;
      b.e.className = cls;
      const st = b.e.style;
      st.display = '';
      st.left = `${left}px`;
      st.top = `${top}px`;
      st.width = `${width}px`;
      st.height = `${height}px`;
      if (border) st.setProperty('--au-i-rule', border);
    }
    return b.e;
  }

  end(): void {
    for (let i = this.used; i < this.boxes.length; i++) {
      const b = this.boxes[i]!;
      if (b.key === '') continue;
      b.key = '';
      b.e.style.display = 'none';
    }
  }
}

/**
 * Marks that belong to the grid rather than to a cell: range frames and column
 * rules. Body marks live inside the scrolled containers, so native scrolling
 * moves them with the cells; the header and pinned bands scroll by transform,
 * so rules there live in clip boxes that share it. Everything is positioned
 * from model geometry (no layout reads) and clamped to the rendered rows.
 */
export class Overlays<TData = unknown> {
  private body: Record<Region, BoxPool> | null = null;
  private bands: { top: Band; bottom: Band } | null = null;
  private handle: HTMLElement | null = null;

  constructor(
    private ctx: GridContext<TData>,
    private hosts: { main: HTMLElement; bodyEl: HTMLElement } & Record<Region, HTMLElement>,
  ) {}

  update(p: OverlayPass<TData>): void {
    const frames = this.ctx.range?.getFrames() ?? [];
    if (frames.length === 0 && p.rules.size === 0 && !this.body) return;
    if (!this.body) {
      const layer = (host: HTMLElement): BoxPool => {
        const e = el('div', 'au-overlay-layer', { role: 'presentation' });
        host.appendChild(e);
        return new BoxPool(e);
      };
      this.body = { left: layer(this.hosts.left), center: layer(this.hosts.center), right: layer(this.hosts.right) };
    }
    const body = this.body;
    for (const r of REGIONS) body[r].begin();
    if (p.last >= p.first) {
      this.bodyRules(p, body);
      this.frames(p, body, frames);
    }
    for (const r of REGIONS) body[r].end();
    this.bandRules(p);
  }

  private bodyRules(p: OverlayPass<TData>, body: Record<Region, BoxPool>): void {
    if (p.rules.size === 0) return;
    const m = this.ctx.rowModel;
    const top = m.getRowTop(p.first);
    const height = m.getRowTop(p.last) + m.getRowHeightAt(p.last) - top;
    eachRule(p, (region, left, width, border) => body[region].put('au-column-rule', left, top, width, height, border));
  }

  private bandRules(p: OverlayPass<TData>): void {
    if (p.rules.size === 0 && !this.bands) return;
    if (!this.bands) {
      const top = new Band();
      const bottom = new Band();
      // Zero-height flow elements: the bands anchor to the grid's top edge and
      // to wherever the body ends, without measuring either.
      this.hosts.main.insertBefore(top.anchor, this.hosts.main.firstChild);
      this.hosts.bodyEl.after(bottom.anchor);
      this.bands = { top, bottom };
    }
    this.bands.top.update(p, p.leafHeaderTop, p.bodyTop - p.leafHeaderTop);
    this.bands.bottom.update(p, 0, p.pinnedBottomHeight);
  }

  private frames(
    p: OverlayPass<TData>,
    body: Record<Region, BoxPool>,
    frames: readonly { minRow: number; maxRow: number; colSet: ReadonlySet<string> }[],
  ): void {
    const m = this.ctx.rowModel;
    let handleHost: HTMLElement | null = null;
    frames.forEach((f, fi) => {
      const from = Math.max(f.minRow, p.first);
      const to = Math.min(f.maxRow, p.last);
      if (to < from) return;
      const top = m.getRowTop(from);
      const height = m.getRowTop(to) + m.getRowHeightAt(to) - top;
      const edges = (f.minRow >= p.first ? ' au-frame-top' : '') + (f.maxRow <= p.last ? ' au-frame-bottom' : '');
      let prevIn = false; // continues from the previous region's last column
      for (let ri = 0; ri < REGIONS.length; ri++) {
        const region = REGIONS[ri]!;
        const cols = p.displayed[region];
        for (let i = 0; i < cols.length; i++) {
          if (!f.colSet.has(cols[i]!.colId)) {
            prevIn = false;
            continue;
          }
          let j = i;
          while (j + 1 < cols.length && f.colSet.has(cols[j + 1]!.colId)) j++;
          const nextCol =
            j + 1 < cols.length
              ? cols[j + 1]
              : p.displayed[REGIONS[ri + 1]!]?.[0] ?? p.displayed[REGIONS[ri + 2]!]?.[0];
          const nextIn = !!nextCol && f.colSet.has(nextCol.colId);
          const left = cols[i]!.left;
          const width = cols[j]!.left + cols[j]!.actualWidth - left;
          const box = body[region].put(
            'au-range-frame' + edges + (prevIn ? '' : ' au-frame-left') + (nextIn ? '' : ' au-frame-right'),
            left, top, width, height,
          );
          if (fi === frames.length - 1 && !nextIn && f.maxRow <= p.last) handleHost = box;
          prevIn = true;
          i = j;
        }
      }
    });
    if (handleHost && this.ctx.range?.isFillHandleVisible()) {
      this.handle ??= el('div', 'au-fill-handle', { 'data-au-fill-handle': '1' });
      if (this.handle.parentElement !== handleHost) (handleHost as HTMLElement).appendChild(this.handle);
    } else this.handle?.remove();
  }
}

/** Rules across one transform-scrolled strip (header bands, or pinned-bottom rows). */
class Band {
  readonly anchor = el('div', 'au-rule-band', { role: 'presentation' });
  private strip = el('div', 'au-rule-strip');
  private leftVp = el('div', 'au-rule-side');
  private centerVp = el('div', 'au-rule-center-vp');
  private center = el('div', 'au-rule-center');
  private rightVp = el('div', 'au-rule-side');
  private pools: Record<Region, BoxPool> = {
    left: new BoxPool(this.leftVp),
    center: new BoxPool(this.center),
    right: new BoxPool(this.rightVp),
  };

  constructor() {
    this.centerVp.appendChild(this.center);
    this.strip.append(this.leftVp, this.centerVp, this.rightVp);
    this.anchor.appendChild(this.strip);
  }

  update<TData>(p: OverlayPass<TData>, top: number, height: number): void {
    for (const r of REGIONS) this.pools[r].begin();
    if (height > 0) {
      this.strip.style.top = `${top}px`;
      this.strip.style.height = `${height}px`;
      this.leftVp.style.width = `${p.widths.left}px`;
      this.rightVp.style.width = `${p.widths.right}px`;
      this.center.style.transform = `translateX(${-p.scrollLeft}px)`;
      eachRule(p, (region, left, width, border) => this.pools[region].put('au-column-rule', left, 0, width, height, border));
    }
    for (const r of REGIONS) this.pools[r].end();
  }
}

function eachRule<TData>(
  p: OverlayPass<TData>,
  fn: (region: Region, left: number, width: number, border: string) => void,
): void {
  for (const region of REGIONS) {
    for (const col of p.displayed[region]) {
      const rule = p.rules.get(col.colId);
      if (!rule) continue;
      const style = rule.style ?? 'solid';
      const width = rule.width ?? (style === 'double' ? 3 : 2);
      const color = rule.color ?? 'var(--au-column-rule-color, currentColor)';
      const left = rule.side === 'right' ? col.left + col.actualWidth - width : col.left;
      fn(region, left, width, `${width}px ${style} ${color}`);
    }
  }
}
