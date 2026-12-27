/**
 * Default theme: "aurora". Light + dark parameter sets applied as CSS
 * variables, plus scheme-conditional CSS for `auto` mode.
 */

export const LIGHT_PARAMS: Record<string, string> = {
  backgroundColor: '#ffffff',
  foregroundColor: '#181d1f',
  borderColor: '#dde2eb',
  rowBorderColor: '#eff1f6',
  headerBackgroundColor: '#f8f9fb',
  oddRowBackgroundColor: '#fcfdfe',
  rowHoverColor: '#f1f4f9',
  selectedRowBackgroundColor: '#e7f0fe',
  footerRowBackgroundColor: '#f6f8fa',
  accentColor: '#2563eb',
  focusBorderColor: '#2563eb',
  rowHoverTint: 'rgba(24, 29, 31, 0.05)',
  selectedRowTint: 'rgba(37, 99, 235, 0.12)',
  rangeSelectionBackgroundColor: 'rgba(37, 99, 235, 0.12)',
  rangeSelectionBorderColor: '#2563eb',
  valueChangeFlashColor: '#fde68a',
  inputBorderColor: '#babfc7',
  inputBackgroundColor: '#ffffff',
  overlayBackgroundColor: 'rgba(255, 255, 255, 0.66)',
  tooltipBackgroundColor: '#23272e',
  tooltipForegroundColor: '#ffffff',
};

export const DARK_PARAMS: Record<string, string> = {
  backgroundColor: '#15181c',
  foregroundColor: '#e8eaed',
  borderColor: '#33383f',
  rowBorderColor: '#23272d',
  headerBackgroundColor: '#1c2025',
  oddRowBackgroundColor: '#171a1f',
  rowHoverColor: '#20242a',
  selectedRowBackgroundColor: '#1e3a5f',
  footerRowBackgroundColor: '#1c2025',
  accentColor: '#60a5fa',
  focusBorderColor: '#60a5fa',
  rowHoverTint: 'rgba(255, 255, 255, 0.06)',
  selectedRowTint: 'rgba(96, 165, 250, 0.2)',
  rangeSelectionBackgroundColor: 'rgba(96, 165, 250, 0.16)',
  rangeSelectionBorderColor: '#60a5fa',
  valueChangeFlashColor: '#78350f',
  inputBorderColor: '#3f454d',
  inputBackgroundColor: '#1c2025',
  overlayBackgroundColor: 'rgba(21, 24, 28, 0.66)',
  tooltipBackgroundColor: '#e8eaed',
  tooltipForegroundColor: '#15181c',
};

/** Extra CSS beyond structural rules: auto color-scheme support. */
const declare = (params: Record<string, string>): string =>
  Object.entries(params)
    .map(([key, value]) => `  ${toCssVar(key)}: ${value};`)
    .join('\n');

/** camelCase param name → --au-kebab-case custom property. */
export function toCssVar(param: string): string {
  return '--au-' + param.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase();
}

export const THEME_CSS = `
.au-root[data-au-color-scheme="auto"] {
${declare(LIGHT_PARAMS)}
}
@media (prefers-color-scheme: dark) {
  .au-root[data-au-color-scheme="auto"] {
${declare(DARK_PARAMS)}
    color-scheme: dark;
  }
}
.au-root[data-au-color-scheme="dark"] { color-scheme: dark; }
`;
