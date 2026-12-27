import { BASE_CSS } from './baseStyles.js';
import type { ThemeSpec } from '../types/gridOptions.js';
import { THEME_CSS, DARK_PARAMS, LIGHT_PARAMS, toCssVar } from './themes.js';

export { toCssVar };

const injectedDocs = new WeakSet<Document | ShadowRoot>();

/** Inject grid styles once per document/shadow-root (constructable when possible). */
export function injectStyles(root: Document | ShadowRoot = document): void {
  if (injectedDocs.has(root)) return;
  injectedDocs.add(root);
  const css = BASE_CSS + '\n' + THEME_CSS;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    const target = root as unknown as { adoptedStyleSheets: CSSStyleSheet[] };
    target.adoptedStyleSheets = [...target.adoptedStyleSheets, sheet];
  } catch {
    const style = document.createElement('style');
    style.setAttribute('data-augrid', '');
    style.textContent = css;
    (root instanceof Document ? root.head : root).appendChild(style);
  }
}

const DENSITY_SCALE = { compact: 0.8, normal: 1, comfortable: 1.25 } as const;

/** Pixel value of a theme length param; null when it isn't a plain number/px. */
function toPx(v: string | number | undefined): number | null {
  const n = typeof v === 'number' ? v : /^\s*\d+(\.\d+)?(px)?\s*$/.test(v ?? '') ? parseFloat(v!) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Row/header height a theme asks for: `params` first, then density. The grid
 * positions rows arithmetically (no layout reads), so it needs these as
 * numbers; params in other units (rem, var()) can't be resolved and fall back
 * to the density. undefined = the theme has no opinion.
 */
export function themeGeometry(
  spec: ThemeSpec | undefined,
  key: 'rowHeight' | 'headerHeight',
): number | undefined {
  const px = toPx(spec?.params?.[key]);
  if (px !== null) return px;
  const density = spec?.density ?? 'normal';
  if (density === 'normal') return undefined;
  return Math.round((key === 'rowHeight' ? 32 : 36) * DENSITY_SCALE[density]);
}

/** Apply a theme spec as inline CSS variables on this grid's root element. */
export function applyTheme(rootEl: HTMLElement, spec: ThemeSpec | undefined): void {
  // Clear previous inline theme vars (index iteration: iterable spread of
  // CSSStyleDeclaration is unsupported in some DOM implementations).
  const toRemove: string[] = [];
  for (let i = 0; i < rootEl.style.length; i++) {
    const name = rootEl.style.item(i);
    if (name.startsWith('--au-')) toRemove.push(name);
  }
  for (const name of toRemove) rootEl.style.removeProperty(name);
  rootEl.removeAttribute('data-au-color-scheme');

  const scheme = spec?.colorScheme ?? 'light';
  if (scheme === 'dark') rootEl.setAttribute('data-au-color-scheme', 'dark');
  else if (scheme === 'auto') rootEl.setAttribute('data-au-color-scheme', 'auto');

  // 'auto' takes its colors from THEME_CSS: inline ones would beat the media query.
  const base = scheme === 'dark' ? DARK_PARAMS : scheme === 'auto' ? {} : LIGHT_PARAMS;
  const density = spec?.density ?? 'normal';
  const scale = DENSITY_SCALE[density];
  const merged: Record<string, string | number> = { ...base, ...(spec?.params ?? {}) };
  if (density !== 'normal') {
    if (merged.rowHeight === undefined) merged.rowHeight = `${Math.round(32 * scale)}px`;
    if (merged.headerHeight === undefined) merged.headerHeight = `${Math.round(36 * scale)}px`;
    if (merged.cellHorizontalPadding === undefined)
      merged.cellHorizontalPadding = `${Math.round(12 * scale)}px`;
    // Compact scales geometry but NOT type: 13px stays readable in 26px rows,
    // and consumer projects consistently found the scaled-down font (10px)
    // too small while the density itself was right. Comfortable still scales
    // type up (capped) — larger targets read better with larger text.
    if (merged.fontSize === undefined && density !== 'compact') {
      merged.fontSize = `${Math.round(13 * Math.min(scale, 1.08))}px`;
    }
  }
  for (const [key, value] of Object.entries(merged)) {
    rootEl.style.setProperty(toCssVar(key), String(value));
  }
}

/**
 * Give an element outside the grid root (tooltip, drag ghost) the grid's theme:
 * the variables in effect on the root, whether they come from the theme option,
 * the color scheme, or the app's CSS.
 */
export function carryTheme(rootEl: HTMLElement, host: HTMLElement): void {
  const computed = getComputedStyle(rootEl);
  const names = new Set(Object.keys(LIGHT_PARAMS).map(toCssVar));
  for (let i = 0; i < rootEl.style.length; i++) {
    const name = rootEl.style.item(i);
    if (name.startsWith('--au-')) names.add(name);
  }
  for (const name of names) {
    const value = computed.getPropertyValue(name);
    if (value) host.style.setProperty(name, value);
    else host.style.removeProperty(name);
  }
  host.style.colorScheme = computed.colorScheme || '';
}
