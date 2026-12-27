import type { ThemeSpec } from '@augrid/core';

/**
 * The site's own look, applied to every grid shown on it. Colors are the page's
 * tokens from site.css, so the grid and the page change together.
 */
const LOOK = {
  backgroundColor: 'var(--paper)',
  foregroundColor: 'var(--text)',
  borderColor: 'var(--ink)',
  rowBorderColor: 'var(--raster)',
  headerBackgroundColor: 'var(--paper)',
  headerForegroundColor: 'var(--ink)',
  headerFontWeight: 700,
  oddRowBackgroundColor: 'var(--paper)',
  rowHoverColor: 'var(--tint)',
  rowHoverTint: 'transparent',
  groupRowBackgroundColor: 'var(--tint)',
  groupRowFontWeight: 650,
  footerRowBackgroundColor: 'var(--tint)',
  selectedRowBackgroundColor: 'var(--mark)',
  selectedRowTint: 'var(--range)',
  accentColor: 'var(--ink)',
  focusBorderColor: 'var(--range-line)',
  rangeSelectionBackgroundColor: 'var(--range)',
  rangeSelectionBorderColor: 'var(--range-line)',
  valueChangeFlashColor: 'var(--yellow)',
  findMatchColor: 'var(--range)',
  findActiveColor: 'var(--yellow)',
  pendingColor: 'var(--pending)',
  inputBackgroundColor: 'var(--paper)',
  inputBorderColor: 'var(--muted)',
  inputBorderRadius: '0px',
  overlayBackgroundColor: 'color-mix(in srgb, var(--paper) 72%, transparent)',
  tooltipBackgroundColor: 'var(--ink)',
  tooltipForegroundColor: 'var(--paper)',
  statusBarBackgroundColor: 'var(--paper)',
  statusBarFontSize: '15px',
  statusBarHeight: '36px',
  pinnedColumnBorderColor: 'var(--rule)',
  pinnedLeftShadow: 'none',
  pinnedRightShadow: 'none',
  sparklineFill: 'var(--range)',
  sparklineBarColor: 'var(--muted)',
  sparklineNegativeColor: 'var(--red)',
  sparklineMinColor: 'var(--red)',
  sparklineMaxColor: 'var(--ink)',
  headerOverlineFontSize: '12.5px',
  headerOverlineColor: 'var(--muted)',
  fontFamily: 'var(--table)',
  wrapperBorderRadius: '0px',
} satisfies NonNullable<ThemeSpec['params']>;

/** Normal has the site's own row heights. The other densities keep the grid's, so the difference stays honest. */
const SIZE = {
  compact: { fontSize: '15px' },
  normal: { fontSize: '16px', rowHeight: 34, headerHeight: 42 },
  comfortable: { fontSize: '17px' },
} satisfies Record<string, NonNullable<ThemeSpec['params']>>;

export function siteTheme(density: ThemeSpec['density'] = 'normal', params?: ThemeSpec['params']): ThemeSpec {
  return { colorScheme: isDark() ? 'dark' : 'light', density, params: { ...LOOK, ...SIZE[density], ...params } };
}

export const isDark = () => document.documentElement.dataset.theme === 'dark';

/** Calls back whenever the reader switches between light and dark. */
export function onSchemeChange(fn: () => void): () => void {
  const o = new MutationObserver(fn);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => o.disconnect();
}
