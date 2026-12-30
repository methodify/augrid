import type { GridOptions } from './types/gridOptions.js';
import { themeGeometry } from './style/theme.js';

const DEFAULTS = {
  rowHeight: 32,
  headerHeight: 36,
  headerOverlineHeight: 12,
  floatingFiltersHeight: 36,
  rowBuffer: 3,
  multiSortKey: 'shift',
  groupDefaultExpanded: 0,
  groupDisplayType: 'singleColumn',
  paginationPageSize: 100,
  cacheBlockSize: 100,
  maxBlocksInCache: 10,
  undoRedoCellEditingLimit: 100,
  cellFlashDuration: 700,
  tooltipShowDelay: 600,
  clipboardDelimiter: '\t',
  quickFilterMatchesFormatted: true,
  enterNavigatesVertically: true,
  enterNavigatesVerticallyAfterEdit: true,
  stopEditingWhenCellsLoseFocus: true,
  rowModelType: 'clientSide',
} satisfies Partial<GridOptions>;

type DefaultedKey = keyof typeof DEFAULTS;

/** Holds the live grid options. `Grid` sets `onChanged` and applies each change to the other services. */
/** Often written inline, so a new object with the same contents is no change. */
const COMPARE_CONTENTS: ReadonlySet<keyof GridOptions> = new Set<keyof GridOptions>(['rowClass', 'rowClassRules', 'aggFuncs']);

function sameEntries(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => k in y && x[k] === y[k]);
}

export class OptionsService<TData = unknown> {
  private opts: GridOptions<TData>;
  /** Called with the keys that changed, before `update()` returns. */
  onChanged: ((keys: (keyof GridOptions<TData>)[]) => void) | null = null;

  constructor(initial: GridOptions<TData>) {
    this.opts = { ...initial };
  }

  get<K extends keyof GridOptions<TData>>(key: K): GridOptions<TData>[K] {
    const v = this.opts[key];
    if (v === undefined && key in DEFAULTS) {
      if (key === 'rowHeight' || key === 'headerHeight') {
        const themed = themeGeometry(this.opts.theme, key);
        if (themed !== undefined) return themed as GridOptions<TData>[K];
      }
      return DEFAULTS[key as DefaultedKey] as GridOptions<TData>[K];
    }
    return v;
  }

  /** Raw options object (no defaults applied). */
  raw(): GridOptions<TData> {
    return this.opts;
  }

  update(patch: Partial<GridOptions<TData>>): void {
    const keys: (keyof GridOptions<TData>)[] = [];
    for (const k in patch) {
      const key = k as keyof GridOptions<TData>;
      const old = this.opts[key];
      if (old === patch[key]) continue;
      (this.opts as Record<string, unknown>)[k] = patch[key];
      if (!COMPARE_CONTENTS.has(key) || !sameEntries(old, patch[key])) keys.push(key);
    }
    if (keys.length > 0) this.onChanged?.(keys);
  }

  is(key: keyof GridOptions<TData>): boolean {
    return this.get(key) === true;
  }
}
