import type { GridContext } from '../context.js';
import type { CellStateDef, CellStateDefs } from '../types/cellStates.js';

/** What a combination of states resolves to; shared by every cell showing it. */
export interface ResolvedCellStates {
  /** `data-au-state` value. */
  attr: string;
  /** Leading-space class string for the cell. */
  cls: string;
  /** Inline custom properties. */
  vars: readonly (readonly [string, string])[];
  mark: { image: string; color: string | null; label: string | null } | null;
}

const UNDERLINE_WIDTH = 'var(--au-i-underline-width, var(--au-cell-underline-width, 2px))';
const HATCH_WIDTH = 'var(--au-cell-hatch-width, 1px)';

const UP = 'M8 3 L14 13 L2 13 Z';
const DOWN = 'M8 13 L2 3 L14 3 Z';

/** Pending cells must read as pending before a consumer configures anything. */
const BUILT_IN: CellStateDefs = {
  'pending-up': { mark: UP },
  'pending-down': { mark: DOWN },
  pending: { foreground: 'var(--au-pending-color, var(--au-accent-color, #2563eb))' },
};

/** Mark source → CSS image usable as a mask. */
export function markImage(mark: string): string {
  const m = mark.trim();
  if (/^[Mm][\s\d.+-]/.test(m)) {
    return markImage(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="${m.replace(/["<>&]/g, '')}"/></svg>`,
    );
  }
  if (m.startsWith('<svg')) return `url("data:image/svg+xml,${encodeURIComponent(m)}")`;
  return m;
}

const orVar = (v: boolean | string, fallback: string): string => (typeof v === 'string' ? v : fallback);

/** Resolves state names to presentation, memoized per distinct combination. */
export class CellStates<TData = unknown> {
  private source: CellStateDefs | undefined;
  private defs: Map<string, CellStateDef> = new Map();
  private cache = new Map<string, ResolvedCellStates>();

  constructor(private ctx: GridContext<TData>) {
    this.load(undefined);
  }

  private load(source: CellStateDefs | undefined): void {
    this.source = source;
    this.cache.clear();
    this.defs = new Map();
    // Built-ins are defaults: they rank after everything the consumer defines,
    // and a listed one takes the consumer's position and definition.
    for (const k in source) this.defs.set(k, source[k]!);
    for (const k in BUILT_IN) if (!this.defs.has(k)) this.defs.set(k, BUILT_IN[k]!);
  }

  resolve(names: readonly string[]): ResolvedCellStates {
    const source = this.ctx.options.get('cellStates');
    if (source !== this.source) this.load(source);
    const key = names.join(' ');
    let r = this.cache.get(key);
    if (!r) this.cache.set(key, (r = this.build(names)));
    return r;
  }

  private build(names: readonly string[]): ResolvedCellStates {
    const present = new Set(names);
    const pick = <K extends keyof CellStateDef>(k: K): CellStateDef[K] => {
      for (const [name, def] of this.defs) if (def[k] && present.has(name)) return def[k];
      return undefined;
    };
    let cls = '';
    const vars: [string, string][] = [];
    const ground = pick('ground');
    const hatch = pick('hatch');
    if (ground || hatch) {
      cls += ' au-cell-ground au-state-fill';
      if (ground) vars.push(['--au-i-ground', ground]);
      if (hatch) {
        const c = orVar(hatch, 'var(--au-cell-hatch-color, rgba(100, 110, 125, .35))');
        vars.push(['--au-i-hatch', `repeating-linear-gradient(135deg, ${c} 0 ${HATCH_WIDTH}, transparent ${HATCH_WIDTH} var(--au-cell-hatch-pitch, 5px))`]);
      }
    }
    const fg = pick('foreground');
    if (fg) {
      cls += ' au-state-fg';
      vars.push(['--au-i-fg', fg]);
    }
    const weight = pick('fontWeight');
    if (weight) {
      cls += ' au-state-weight';
      vars.push(['--au-i-weight', String(weight)]);
    }
    const underline = pick('underline');
    const flag = pick('flag');
    if (underline || flag) cls += ' au-cell-decor';
    if (underline) {
      const u = typeof underline === 'object' ? underline : { color: orVar(underline, '') };
      vars.push(['--au-i-underline', u.color || 'var(--au-cell-underline-color, currentColor)']);
      if (u.width != null) vars.push(['--au-i-underline-width', `${u.width}px`]);
      // Lengths follow the line's width: a dot is as long as it is thick, a dash three times that.
      const [on, period] = u.style === 'dotted' ? [1, 3] : u.style === 'dashed' ? [3, 5] : [0, 0];
      if (on) {
        vars.push(['--au-i-underline-on', `calc(${on} * ${UNDERLINE_WIDTH})`]);
        vars.push(['--au-i-underline-period', `calc(${period} * ${UNDERLINE_WIDTH})`]);
      }
    }
    if (flag) vars.push(['--au-i-flag', orVar(flag, 'var(--au-cell-flag-color, var(--au-accent-color, #2563eb))')]);

    let mark: ResolvedCellStates['mark'] = null;
    for (const [name, def] of this.defs) {
      if (!def.mark || !present.has(name)) continue;
      mark = { image: markImage(def.mark), color: def.markColor ?? null, label: def.label ?? null };
      break;
    }
    return { attr: [...present].join(' '), cls, vars, mark };
  }
}
