/**
 * What each theme variable does, for the reference page. The page fails the build when a variable
 * the grid reads is missing here or from a group, and when one listed here no longer exists.
 */
export const THEME_VARIABLE_DOCS: Record<string, string> = {
  // Surfaces
  '--au-background-color': 'Background of the grid, its rows, and pinned rows, and of the menus, editor popups, and message panels the grid opens.',
  '--au-foreground-color': 'Text color of the whole grid.',
  '--au-border-color': 'Outer border, the lines under the header and around pinned rows, and the borders of the side bar, menus, popups, and paging buttons.',
  '--au-accent-color': 'Checkboxes, the selected side bar tab, drop indicators, and the loading spinner, and the default for flags, meters, sparkline lines, and pending values.',
  '--au-wrapper-border-radius': 'Corner radius of the grid’s outer border.',
  '--au-detail-background-color': 'Background of the detail panel under an expanded master row.',

  // Headers
  '--au-header-background-color': 'Background of the header and the floating filters, and of the side bar tabs and the paging panel.',
  '--au-header-foreground-color': 'Text color of header cells.',
  '--au-header-font-weight': 'Weight of header text.',
  '--au-header-overline-color': 'Text color of the small line above a header label that `headerOverline` adds.',
  '--au-header-overline-font-size': 'Size of the over-line text.',
  '--au-header-overline-font-weight': 'Weight of the over-line text.',

  // Rows
  '--au-row-border-color': 'Line under each row.',
  '--au-odd-row-background-color': 'Background of every second row. Set it to the same color as `backgroundColor` for no stripes.',
  '--au-row-hover-color': 'Background of the row under the pointer, and of hovered menu items and side bar entries.',
  '--au-row-hover-tint': 'Translucent color laid over cells that have their own ground while the pointer is on the row.',
  '--au-group-row-background-color': 'Background of group rows. When it is set, group rows are not striped.',
  '--au-group-row-font-weight': 'Weight of text in group rows.',
  '--au-footer-row-background-color': 'Background of group total and grand total rows.',
  '--au-skeleton-color': 'Base color of the placeholder bar in cells whose row is still loading.',
  '--au-skeleton-highlight-color': 'Color of the light band that moves across the loading placeholder.',

  // Selection and focus
  '--au-selected-row-background-color': 'Background of a selected row.',
  '--au-selected-row-tint': 'Translucent color laid over cells that have their own ground when their row is selected.',
  '--au-range-selection-background-color': 'Fill over the cells of a selected range. Keep it translucent: it paints over cell and column grounds.',
  '--au-range-selection-border-color': 'Frame around a selected range, and the fill handle.',
  '--au-range-selection-border-width': 'Width of the frame around a selected range.',
  '--au-focus-border-color': 'Ring inside the focused cell, and the border of an inline editor.',
  '--au-focus-border-width': 'Width of the ring inside the focused cell.',

  // Cell states
  '--au-cell-mark-gap': 'Space between the mark gutter and the text, when it differs from `cellPaddingLeft`. Group headings and the grid’s own columns have no gutter, so they keep `cellPaddingLeft`.',
  '--au-cell-mark-gutter': 'Space kept at the start of every cell and header for state marks. At 0, marks are not visible.',
  '--au-cell-mark-color': 'Color of a state mark whose state sets no `markColor`.',
  '--au-cell-mark-size': 'Width and height of a state mark.',
  '--au-cell-mark-inset': 'Distance from the edge of the cell to the mark gutter.',
  '--au-cell-hatch-color': 'Diagonal lines of a state with `hatch: true`.',
  '--au-cell-hatch-width': 'Width of one hatch line.',
  '--au-cell-hatch-pitch': 'Distance from the start of one hatch line to the next.',
  '--au-cell-underline-color': 'Rule along the foot of a cell whose state has `underline: true`.',
  '--au-cell-underline-width': 'Thickness of the state underline, for states that set no `width` of their own.',
  '--au-cell-flag-color': 'Corner triangle of a state with `flag: true`.',
  '--au-cell-flag-size': 'Width and height of the corner triangle.',
  '--au-cell-meter-color': 'Bar that `cellMeter` draws along the foot of a cell.',
  '--au-cell-meter-height': 'Thickness of the `cellMeter` bar.',
  '--au-pending-color': 'Text color of a cell that previews a pending value.',
  '--au-value-change-flash-color': 'Color a cell starts from when it flashes, before fading back.',
  '--au-cell-flash-duration': 'Length of the flash animation. The `cellFlashDuration` option decides when the flash is removed, so change both to make it last longer.',
  '--au-find-match-color': 'Background of cells that match the find text.',
  '--au-find-active-color': 'Background of the current find match.',

  // Columns
  '--au-column-rule-color': 'Vertical rule of a column whose `columnRule` sets no color.',
  '--au-pinned-column-border-color': 'Line between pinned and scrolling columns, from the header to the last pinned row.',
  '--au-pinned-left-shadow': 'Box shadow that the left-pinned columns cast on the scrolling ones.',
  '--au-pinned-right-shadow': 'Box shadow that the right-pinned columns cast on the scrolling ones.',

  // Status bar
  '--au-status-bar-background-color': 'Background of the status bar.',
  '--au-status-bar-foreground-color': 'Text color of the status bar.',
  '--au-status-bar-font-size': 'Text size in the status bar.',
  '--au-status-bar-height': 'Height of the status bar.',

  // Sparklines
  '--au-sparkline-color': 'Line of `line`, `area`, and `band` marks.',
  '--au-sparkline-fill': 'Fill under an `area` line, and the range of a `band`.',
  '--au-sparkline-bar-color': 'Positive `column`, `winLoss`, `bar`, and `delta` marks, and the measure bar of a `bullet`.',
  '--au-sparkline-negative-color': 'Negative `column`, `winLoss`, `bar`, and `delta` marks.',
  '--au-sparkline-marker-color': 'Dots on the first and last points.',
  '--au-sparkline-min-color': 'Dot on the lowest point.',
  '--au-sparkline-max-color': 'Dot on the highest point.',
  '--au-sparkline-reference-color': 'Dashed line at `referenceValue`.',
  '--au-sparkline-band-color': 'Background bands of a `bullet`. Bands overlap, so use a translucent color to keep them apart.',
  '--au-sparkline-target-color': 'Target tick of a `bullet`.',

  // Inputs and overlays
  '--au-input-background-color': 'Background of floating filter inputs and inline editors.',
  '--au-input-border-color': 'Border of floating filter inputs.',
  '--au-input-border-radius': 'Corner radius of floating filter inputs.',
  '--au-editor-error-background-color': 'Background of the message under an editor that `validateEdit` keeps open with `stop`, and the border of that editor.',
  '--au-editor-error-foreground-color': 'Text color of that message.',
  '--au-editor-warning-background-color': 'Background of the message under an editor that `validateEdit` keeps open with `warn`.',
  '--au-editor-warning-foreground-color': 'Text color of that message.',
  '--au-editor-warning-border-color': 'Border of an editor that shows a warning.',
  '--au-overlay-background-color': 'Veil over the rows while the loading or no-rows message shows.',
  '--au-tooltip-background-color': 'Background of tooltips and the sparkline readout. These sit outside the grid element, so set this variable on `:root`: a theme param does not reach them.',
  '--au-tooltip-foreground-color': 'Text color of tooltips and the sparkline readout. Set it on `:root`, like the tooltip background.',

  // Type and spacing
  '--au-font-family': 'Font of the whole grid.',
  '--au-font-size': 'Text size of the grid and its menus. Include the unit.',
  '--au-cell-font-weight': 'Weight of text in rows.',
  '--au-cell-horizontal-padding': 'Space at the left and right of cells, headers, and the status bar.',
  '--au-cell-padding-left': 'Space at the left of cells and headers, when it differs from `cellHorizontalPadding`. The mark gutter adds to it.',
  '--au-cell-padding-right': 'Space at the right of cells and headers, when it differs from `cellHorizontalPadding`.',
  '--au-icon-size': 'Width and height of the area that holds a row’s expand arrow.',

  // Set by the grid
  '--au-i-cell-tint': 'Row tint passed to a cell that has its own ground.',
  '--au-i-column-ground': 'Color from `columnGround`.',
  '--au-i-fg': 'Text color from the cell’s states.',
  '--au-i-flag': 'Color of the corner triangle from the cell’s states.',
  '--au-i-ground': 'Ground color from the cell’s states.',
  '--au-i-hatch': 'Hatch pattern from the cell’s states.',
  '--au-i-mark': 'Mark image from the cell’s states, used as a mask.',
  '--au-i-mark-color': 'Mark color from the cell’s states.',
  '--au-i-meter': 'Length of the `cellMeter` bar.',
  '--au-i-range-tint': 'Range fill, set on cells inside a selected range.',
  '--au-i-row-tint': 'Hover or selection tint, set on the row.',
  '--au-i-rule': 'Border that draws a `columnRule`.',
  '--au-i-underline': 'Color of the underline from the cell’s states.',
  '--au-i-underline-width': 'Thickness of the underline from the cell’s states.',
  '--au-i-foot': 'How far the underline and meter move up to clear a range frame or the focus border.',
  '--au-i-underline-on': 'Length of one dot or dash of the underline.',
  '--au-i-underline-period': 'Distance from the start of one dot or dash to the next.',
  '--au-i-weight': 'Text weight from the cell’s states.',
};

/** Reading order of the page. Names without `--au-`. */
export const THEME_VARIABLE_GROUPS: { title: string; note?: string; names: string[] }[] = [
  {
    title: 'Surfaces',
    names: ['background-color', 'foreground-color', 'border-color', 'accent-color', 'wrapper-border-radius', 'detail-background-color'],
  },
  {
    title: 'Headers',
    names: [
      'header-background-color', 'header-foreground-color', 'header-font-weight',
      'header-overline-color', 'header-overline-font-size', 'header-overline-font-weight',
    ],
  },
  {
    title: 'Rows',
    names: [
      'row-border-color', 'odd-row-background-color', 'row-hover-color', 'row-hover-tint',
      'group-row-background-color', 'group-row-font-weight', 'footer-row-background-color',
      'skeleton-color', 'skeleton-highlight-color',
    ],
  },
  {
    title: 'Selection and focus',
    names: [
      'selected-row-background-color', 'selected-row-tint',
      'range-selection-background-color', 'range-selection-border-color', 'range-selection-border-width',
      'focus-border-color', 'focus-border-width',
    ],
  },
  {
    title: 'Cell states and highlights',
    names: [
      'cell-mark-gutter', 'cell-mark-gap', 'cell-mark-color', 'cell-mark-size', 'cell-mark-inset', 'cell-hatch-color',
      'cell-hatch-width', 'cell-hatch-pitch',
      'cell-underline-color', 'cell-underline-width', 'cell-flag-color', 'cell-flag-size',
      'cell-meter-color', 'cell-meter-height', 'pending-color', 'value-change-flash-color', 'cell-flash-duration',
      'find-match-color', 'find-active-color',
    ],
  },
  {
    title: 'Columns',
    names: ['column-rule-color', 'pinned-column-border-color', 'pinned-left-shadow', 'pinned-right-shadow'],
  },
  {
    title: 'Status bar',
    names: ['status-bar-background-color', 'status-bar-foreground-color', 'status-bar-font-size', 'status-bar-height'],
  },
  {
    title: 'Sparklines',
    names: [
      'sparkline-color', 'sparkline-fill', 'sparkline-bar-color', 'sparkline-negative-color', 'sparkline-marker-color',
      'sparkline-min-color', 'sparkline-max-color', 'sparkline-reference-color', 'sparkline-band-color', 'sparkline-target-color',
    ],
  },
  {
    title: 'Inputs and overlays',
    names: [
      'input-background-color', 'input-border-color', 'input-border-radius',
      'editor-error-background-color', 'editor-error-foreground-color', 'editor-warning-background-color',
      'editor-warning-foreground-color', 'editor-warning-border-color', 'overlay-background-color',
      'tooltip-background-color', 'tooltip-foreground-color',
    ],
  },
  {
    title: 'Type and spacing',
    names: ['font-family', 'font-size', 'cell-font-weight', 'cell-horizontal-padding', 'cell-padding-left', 'cell-padding-right', 'icon-size'],
  },
  {
    title: 'Set by the grid',
    note: 'The grid writes these on its own elements to carry a cell’s states from the column definition to the stylesheet. You may meet them in the browser’s developer tools. Do not set them.',
    names: [
      'i-cell-tint', 'i-column-ground', 'i-fg', 'i-flag', 'i-foot', 'i-ground', 'i-hatch', 'i-mark', 'i-mark-color',
      'i-meter', 'i-range-tint', 'i-row-tint', 'i-rule', 'i-underline', 'i-underline-width',
      'i-underline-on', 'i-underline-period', 'i-weight',
    ],
  },
];
