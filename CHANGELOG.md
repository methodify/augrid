# Changelog

All notable changes to AuGrid will be documented in this file. Versions follow
[semver](https://semver.org); pre-1.0 minor versions may contain breaking changes.

## 0.17.0 — 2026-12-30

This release adds links in cells, in the grid and in Excel, and a way to keep the cell selection on
its rows. No option, method, or event was removed.

If you use React, update both packages together: `@augrid/react` 0.17 needs `@augrid/core` 0.17.

### Check before you update

- **You export columns that set `wrapText` to Excel.** They now wrap in the file too, and all cells
  of that export are aligned to the top. To export as before, call `api.getSheetDataForExcel()`,
  remove `wrapText` and `verticalAlign` from its `styleSpecs`, and pass the result to
  `api.exportMultipleSheetsAsExcel()`.
- **You keep a property of your own named `link` on column definitions.** The grid now reads it.
  Rename yours, or move it to the column's `cellRendererParams`.

### New

- Column option `link` makes each cell a link to the address it returns. The cell still shows its
  value, and Alt+Enter opens it. Only `http:`, `https:`, `mailto:`, and relative addresses work.
  `--au-link-color` sets the color. If you wrote a `cellRenderer` only to draw a link, `link` can
  replace it.
- Excel export writes links that open from the file: from a column's `link`, from
  `processCellForExcel`, which can now return `{ value, link }`, and from `link` on the cells of a
  sheet you build yourself. The cell keeps its value and type. `suppressLinkStyle` turns off the
  blue, underlined style.
- Excel cell styles take `wrapText`, `verticalAlign`, and `underline`.
- New option `cellSelectionFollowsRows` keeps the focused cell and the cell ranges on their rows
  when a group opens or closes, or after a sort, a filter, or new data. It's off by default, and
  matches rows by id, so set `getRowId`. If the focused row is hidden, its closest displayed parent
  gets the focus. A range whose rows are no longer together shrinks to the focused cell, or is
  cleared. If you move the focus back yourself in `onModelUpdated`, you can remove that code.

### Fixed

- `@augrid/core` could fail to load in Bun, because one of its files had raw control characters.

## 0.16.0 — 2026-12-30

This release makes sorting, totals, and large updates faster, and fixes problems in filters, the
row models, and full-width rows. No option, method, or event was removed. Some behaviour changed,
so read the first part before you update.

If you use React, update both packages together: `@augrid/react` 0.16 needs `@augrid/core` 0.16.

### Check before you update

- **You listen to `modelUpdated`, `sortChanged`, `filterChanged`, `rowDataUpdated`, or
  `pivotModeChanged`.** `api.applyState()`, and several options changed in one
  `updateGridOptions()` call or React render, now refresh the rows once. `modelUpdated` fires once
  instead of once per part, and the other events fire when the rows are final. Don't count
  `modelUpdated` events. A listener for another event that fires during the change, such as
  `columnMoved`, still sees the old rows, also after it applies a transaction. Read the rows in
  `modelUpdated` instead.
- **Your React cell components read data from outside their props.** A new value in one cell now
  renders that cell only. Before, it rendered every React cell in view, which could hide a missing
  subscription. Props, state, and React context work as before. If a component reads a ref, a
  module variable, or a store it doesn't subscribe to, subscribe to it, or call
  `api.refreshCells()` after a change.
- **You use `isFullWidthRow` with `rowClass`, `getRowClass`, `rowClassRules`, or `getRowStyle`.**
  They now apply to those rows too. If a rule should skip them, test for them in the callback.
  Detail panels and full-width group rows still don't get them.
- **You use pivot mode.** Pivot result columns now take over the whole definition of their value
  column, except settings that can't apply to a total. If a value column sets `flex`, `maxWidth`,
  `pinned`, `sortable: false`, `resizable: false`, or `wrapText`, its pivot columns now do the
  same. Remove the setting from the value column if you don't want it there.
- **Your row ids might not be unique.** Rows that share an id are now always one row, in the place
  of the first and with the last data. Before, `rowData` could show both. If you see fewer rows
  than before, look for a warning in the console, which names the first such id, and make
  `getRowId` return a unique one.
- **People copy from the infinite or server-side row model.** Rows that haven't loaded are now
  blank lines in the copied text, so the others keep their place. The grid no longer requests rows
  to copy, cut, clear, paste, fill, or drag over them, and it skips those rows when it writes.
  Listen to `copyIncomplete` to tell people. In row drag events, `overNode` is `undefined` if that
  row hasn't loaded.
- **You define a custom filter class inside a React component.** The grid now creates a filter
  again when its class or the contents of its `filterParams` change. A class defined inside a
  component is new on every render, so the filter would lose its state. Define it outside. Inline
  `filterParams` are fine, but a changed function in them doesn't create a new filter.
- **You save filter models.** The set filter now lists every value instead of the first 10,000,
  and keeps values that no row has. A saved model can therefore be longer, and can contain values
  that aren't in the data.
- **You count edits of date cells.** Entering the date a cell already holds no longer fires
  `cellValueChanged` or adds an undo step. With `readOnlyEdit`, `cellEditRequest` still fires.
- **You added menu items for a cell that is being edited.** A right-click in an open editor now
  shows the browser's menu, with paste and spelling, and the edit stays open. `cellContextMenu`
  still fires.
- **You use the server-side row model without `rowCount`.** A group's `allChildrenCount` goes back
  to `0` when a refresh shows that there may be more rows, until the end is known again.
- **You reach into the grid through `Grid.getContext()`.** This isn't a supported API, and parts of
  it changed: `columnModel.getAutoGroupColumn()` is gone (use `getAutoGroupColumns()[0]`), and so
  are `getAutoGroupSourceColId()` and the `options.changed` signal. `setRowHeight()` on the
  client-side row model is now `setRowHeights()`. The type-only export `SCALAR_SPARKLINE_TYPES` is
  gone too.

### New

- The `copyIncomplete` event fires when a copy or cut includes rows that haven't loaded.
  `unloadedRows` says how many.
- `rowClass`, `getRowClass`, `rowClassRules`, and `getRowStyle` apply to the rows that
  `isFullWidthRow` selects.
- These options take effect when you change them on a live grid: `rowClass`, `rowClassRules`,
  `getRowClass`, `getRowStyle`, `aggFuncs`, `suppressAggFuncInHeader`, `masterDetail`,
  `floatingFiltersHeight`, and `quickFilterMatchesFormatted`.
- The filter boxes under the headers have names for screen readers, and the set filter opens,
  closes, and works from the keyboard.

### Faster

- Sorting 100,000 rows takes about a quarter of the time in our tests, and totals with several
  group levels and a pivot take less than a third. The grid reads each value once instead of once
  per comparison or per level. A `valueGetter` still runs once per level for totals, because it can
  use the totals of the groups below.
- `api.applyState()` and changes to several options refresh the rows once. A new pivot mode in a
  saved state, a new row height, or a new `getRowHeight` function adds a refresh.
- A transaction that updates or removes many rows without `getRowId` finds them with an index.
- `api.autoSizeAllColumns()` measures all columns together, and doesn't request rows.
- The header and group checkboxes no longer read every row on each render, unless you set
  `isRowSelectable`. Auto height lays the rows out once per pass.
- React: a new value in one cell renders one cell.

### Fixed

- Server-side row model without `rowCount`: a refresh that returned more or fewer rows left the
  old end in place. On the infinite row model, an empty block could move the end down.
- Adding a very large number of rows in one transaction, from about 125,000, could exceed the
  browser's stack.
- When someone changed a checkbox in the set filter, values in the filter model that no row has
  were lost.
- A custom filter kept using its old class or `filterParams` after they changed.
- Pivot result columns lost their pinning when new data added or removed columns.
- `api.applyState()` and option changes could move the grid to an earlier page, although the final
  rows reached the page it was on.
- If a listener throws during a grouped change, the other listeners still get their events. The
  grid throws the first error again at the end.
- The side bar lost the keyboard focus, and rebuilt custom filters, when the columns changed.
- The hover color could stay on other rows after scrolling, and disappeared when the hovered row's
  own class changed.
- A row dragged over an empty grid, or over rows of different heights, uses the same positions as
  the display.
- A sparkline didn't redraw when only its x positions changed, and `domain: 'group'` had no effect
  on a band. For a grid inside a detail panel, the outer grid also showed a readout and fired
  `sparklinePointClicked`.
- Excel exports with `useFormattedValues` write a sparkline's series as numbers, as CSV does,
  unless the column has a `valueFormatter`.
- The loading spinner restarted its animation each time the grid rendered.

### Packages

- The packages no longer include compiled tests, or source maps that pointed at files they didn't
  contain. The core download is about 260 kB instead of 640 kB. The size of your application's
  bundle doesn't change because of this.

## 0.15.2 — 2026-12-30

- Fixed: closing a tooltip built with a React `tooltipComponent` threw an error in React, which
  removed the whole React app from the page unless an error boundary caught it. This affected
  every version since 0.9.0.

## 0.15.1 — 2026-12-30

- Fixed: Delete, cut, or paste over several cells could change rows you hadn't selected. It
  happened when the edited column was sorted or filtered, because the rows moved after each cell.
  Edits now go to the rows shown when the action started, and the grid sorts and filters once at
  the end.
- Pasting, filling, clearing, undoing, and redoing many cells is much faster on large grids.
- **Behaviour change:** `modelUpdated` fires once for such an action instead of once per cell.
  `cellValueChanged` still fires for each cell, before the rows are sorted, filtered, and totaled
  again. If a listener applies a transaction during the action, the displayed rows change, and
  `rowDataUpdated` fires, when the action ends.

## 0.15.0 — 2026-12-29

- `getRowHeight` works on the server-side row model, for group rows and leaf rows. Rows that
  haven't loaded use one estimate per parent, and the rows in view stay in place when real
  heights replace it. **Behaviour change:** if you set `getRowHeight` there, it now has an
  effect, and it is called without `data` for rows that haven't loaded.
- `api.resetRowHeights()` works out row heights again when `getRowHeight` depends on
  something outside the row.
- Fixed: a pending value, or `refreshCells()`, that arrived during an edit took the focus and
  caret from the open editor.
- Fixed: a tooltip stayed open over the grid after a click, a key press, or an opened menu, and
  when the pointer moved to a header. It also kept its old text after the cell changed. It now
  closes, or reads the new value.
- New READMEs for both packages, with samples that run as they are.

## 0.14.2 — 2026-12-27

- Callbacks for `columnRule`, `headerOverline`, and `columnGround` receive `columnGroups`: the
  groups around the column, whether each is open, and whether the column is the first or last
  one showing in it. They run again when a group opens or closes, so a mark can follow the
  group without new column definitions.
- Theming: `cellMarkGap` sets the space between the mark gutter and the text. Group headings and
  the grid's own columns, which have no gutter, keep `cellPaddingLeft`.
- Fixed: the range frame covered a cell's underline or meter on the bottom row of the range.
  Both now move up to clear the frame, and the focus border.

## 0.14.1 — 2026-12-26

- `underline` in `cellStates` also takes `{ color, style, width }`, so that states can differ
  in line style (`'solid'`, `'dotted'`, `'dashed'`) and width.

## 0.14.0 — 2026-12-26

Entries marked **Behaviour change** can affect code that relied on the old result.

### New

- Column groups open and close: `columnGroupShow` on their children, `openByDefault`,
  `api.setColumnGroupOpened()`, and the `columnGroupOpened` event. `getState()` has the
  open groups as `columnGroups`. `groupId` now has an effect.
- `validateEdit` can return `{ level: 'stop' | 'warn', message }`, which keeps the editor
  open with the message. Enter on the same value confirms a warning, and the change has
  `confirmedWarning: true`. Theme variables `--au-editor-error-*` and
  `--au-editor-warning-*` style the message. A string rejects and closes, as before.
- `suppressKeyboardEvent` lets the app take a key before the grid acts on it.
- `undoRedoCellEditing: 'host'` keeps no history. The undo and redo keys and API methods
  dispatch `undoRequested` and `redoRequested`.
- Ctrl+D and Ctrl+R, and `api.fillDown()` and `api.fillRight()`, fill the selected ranges.
  **Behaviour change:** with `cellSelection` on and an editable column in the range,
  Ctrl+R no longer reloads the page.
- Changes made by one action share a `batchId`, which `fillEnd` has too.
- The server-side row model saves and restores open groups through `getState()`,
  `applyState()` and `initialState`.
- Status bar: `aggregateFor` sets how each cell aggregates, `mixedAggregates` what shows
  when the rules differ, and `formatValue` receives the `nodes` behind the figure.
- Theming: `cellPaddingLeft` and `cellPaddingRight`, `cellHatchWidth` and
  `cellHatchPitch`, `fontWeight` in `cellStates`, and `showChildCount: false` in
  `autoGroupColumnDef.cellRendererParams`.

### Wrong numbers and lost data

- Group totals follow edits, filters and pivot changes. They could stay stale.
- **Behaviour change:** in tree data, the total of a parent row is its own value
  plus those of all rows below it, each counted once. Editing a parent row edits
  its own value.
- Tree data children no longer repeat after regrouping.
- **Behaviour change:** `applyTransaction({ add })` with an id that already
  exists updates that row and lists it under `update`.
- Keys, fills, pastes and Space on an open detail row no longer change or select its
  master row. Copy, paste, fill and find skip detail rows.
- **Behaviour change:** filters test a tree data parent's own value, not its total,
  which itself depends on the filter.
- A right-click selects the cell, so menu actions such as Cut and Paste no longer
  act on an earlier selection. `showContextMenu()` does the same.
- Keys typed in inputs, buttons and links inside the grid, and in a nested grid,
  no longer act on the outer grid's cells. Nested grids keep their own mouse and
  clipboard events.
- **Behaviour change:** dates are copied, edited and parsed as local days.
  Pasted booleans are parsed.
- **Behaviour change:** copied values that hold the delimiter or a line break are
  quoted, and quoted values paste as one cell.
- The `select` editor keeps a stored value that is not in its list. Shift+Enter
  adds a line break in the `largeText` editor.
- **Behaviour change:** with pivot result columns, CSV and Excel export write the
  displayed group rows, without totals.
- **Behaviour change:** CSV export writes loaded rows on the infinite and
  server-side row models. No export requests blocks. Series export as numbers
  separated by spaces.

### Columns and state

- Dragging a header to the right no longer lands one place too far.
- Group headings and floating filters follow their columns when `flex` columns resize
  with the grid.
- `flex` and `sizeColumnsToFit()` account for pinned columns. Autosize leaves room
  for the sort indicator and menu button.
- **Behaviour change:** `lockPosition: 'left' | 'right'` holds the column at that
  edge, and locked columns can't be dragged.
- **Behaviour change:** `applyColumnState()` dispatches the event for each kind of
  change, including `sortChanged`, and `defaultState` applies to columns that
  `state` does not list.
- **Behaviour change:** `resetColumnState()` resets everything, not only the order.
- **Behaviour change:** `stateUpdated` fires after any change to the state, once
  per burst, and `sources` names the changed parts, such as `'columns'`.
- `initialState` restores every part, and expanded groups wait for the first rows.
- An `aggFunc` given as a function survives saving and restoring state.
- **Behaviour change:** `setColumnWidths()` reports the source `'api'`, and a move
  that changes nothing dispatches no `columnMoved`.
- `autoGroupColumnDef` can change at runtime. Header group labels repeat over each
  separate run of their columns. Headers follow applied state and pivot changes.
- Data types are inferred for columns added after the rows.
- The "Choose columns" menu item opens the columns panel.
- **Behaviour change:** hiding a column takes it out of the selected cell ranges, so
  Delete no longer clears cells that are out of sight.
- Autosize accounts for the cell padding of the theme.
- The header keeps the keyboard focus when it is rebuilt, and Tab from a header moves to
  the next or previous header.

### Row models

- **Behaviour change:** expanding or collapsing dispatches `modelUpdated` with the
  step `'flatten'`, and the page count and find matches follow.
- Managed row drag drops at the right place with a filter or on later pages.
  **Behaviour change:** it is off with tree data.
- **Behaviour change:** in the infinite row model, a block shorter than requested,
  without `lastRow`, ends the data. `refreshInfiniteCache()` also requests failed
  blocks again.
- **Behaviour change:** the quick filter also searches the columns that rows are
  grouped or pivoted by, and works in pivot mode.
- `ensureNodeVisible()` and `ensureIndexVisible()` reach rows that a group opened in
  the same call added.
- Row drag events have `dropPosition`, which tells a drop below the last row from one
  above it.
- With `getRowId`, rows of the infinite and server-side row models that are loaded again
  after a sort, a filter or an eviction show their selection.
- Find searches loaded rows only, and its marks follow data, page and column changes.
- **Behaviour change:** changing the row groups or value columns of a server-side
  grid reloads it. Child counts repaint when they change.
- **Behaviour change:** a datasource's `destroy()` is called when it is replaced
  or the grid is destroyed.

### Rendering

- `rowSpan` cells cover the rows below them.
- **Behaviour change:** `autoHeight` rows shrink when their content does.
- **Behaviour change:** `enableCellChangeFlash` flashes the changed cells of
  transactions, and `cellFlashDuration` sets the length of the flash.
- `cellStyle` properties that a later call leaves out are cleared.
- `params.refreshCell()` redraws the cell. `refreshCells({ force: false })`
  redraws changed cells only, and `redrawRows({ rowNodes })` only those rows.
- **Behaviour change:** detail panels are rebuilt only when their master row's data
  changes, the last 10 scrolled out are kept, and clicks inside don't select a row.
- `groupDisplayType: 'groupRows'` labels its total rows.
- The group column shows the current first data column's value after a column move.
- A selected group row stays selected when the data updates.
- **Behaviour change:** your own `cellStates` rank before the built-in pending looks.
- Sparklines with a shared scale repaint when the scale changes. `deltaAsPercent`
  is implemented.
- `colorScheme: 'auto'` follows the system, also while the grid is open. Tooltips
  and drag labels use the grid's theme.
- Detail panels and other full-width rows cover the pinned columns' width too.
- The automatic scale of bullet sparklines includes their targets, and
  `domain: 'group'` works for bars, bullets and deltas.

### Mouse and keyboard

- The first click on a button in a cell renderer works. Focusing a cell no longer
  rebuilds its content.
- Clicking a row checkbox selects the row. The keyboard reaches the checkbox
  column, and `getColumn('au-selection-col')` returns it.
- **Behaviour change:** the header checkbox ignores rows that can't be selected and
  does not show on the infinite and server-side row models. Pinned and total rows
  have no checkbox.
- A fast click and double-click keeps focus in the editor.
- `singleClickEdit: false` on a column overrides the grid option. `multiSortKey`
  applies to the keyboard. Alt+Down, the menu key and Shift+F10 open the column
  menu from a header.
- **Behaviour change:** `pasteEnd` follows every `pasteStart`.
- `bodyScrollEnd` reports the direction. Tooltips work on pinned rows, and
  `tooltipInteraction` lets the pointer reach the tooltip.

### React

- The published files start with `'use client'`, so server component frameworks can
  import them.

## 0.13.1 — 2026-12-26

- **`refreshServerSideStore()` returns a promise** that settles when every block
  it re-requested has loaded, failed, or been superseded by a later request. The
  result has `status` (`complete`, `failed`, `superseded`), `blockCount`,
  `failures` and `superseded`. It never rejects, so existing calls are unaffected.
- **Fix: a failed server-side refresh keeps the previous rows.** The block was
  marked as failed, so its rows dropped out of `getRowNode()` and
  `forEachNode()`, and expanded groups in it could lose their children.

## 0.13.0 — 2026-12-26

- **Cell states.** `colDef.cellState` returns state names for a cell, written to
  `data-au-state`. The `cellStates` grid option says how each looks: `mark`,
  `ground`, `hatch`, `underline`, `flag`, `foreground`. Key order is priority.
  Marks sit in a reserved gutter (`--au-cell-mark-gutter`) shared by headers and
  cells, so figures stay aligned. `colDef.cellMeter` draws a thin foot bar.
- **Pending values.** `setPendingValues()`, `clearPendingValues()`,
  `getPendingValue()`, `getPendingSummary()` and the `pendingValuesChanged`
  event preview values in place without writing to data. Formatters, renderers,
  class rules and tooltips receive `params.pending`.
- **Exact-cell refresh:** `refreshCells({ cells: [{ rowId, colId }] })`.
- **Columns:** `columnGround`, `columnRule` and `headerOverline`, each a value or
  a callback re-read on `refreshHeader()`.
- **Range selection is one frame** above all cells, with a fill that tints a
  cell's ground instead of replacing it. New: `--au-range-selection-border-width`,
  `--au-focus-border-width`, `--au-row-hover-tint`, `--au-selected-row-tint`. The
  `au-range-top/right/bottom/left` classes remain on cells but no longer paint.
- **Status bar:** the `statusBar` option, plus `getRangeSummary()` and
  `getCellValue()`.
- **Theme variables:** `--au-header-font-weight`, `--au-header-foreground-color`,
  `--au-cell-font-weight`, `--au-group-row-font-weight`,
  `--au-group-row-background-color`, `--au-pinned-column-border-color`.
- **Fix: a declared `cellDataType` now applies on the server-side and infinite
  row models.** It was ignored there, so number columns aligned left.
  **Behavior change:** edits in those columns now arrive in `cellEditRequest`
  as numbers rather than strings.

- **Fix: theme density and height params now change real row and header
  height.** `density` and `theme.params.rowHeight` / `headerHeight` set CSS
  variables that nothing read, so rows stayed 32px and headers 36px. The
  resolution order is now: `rowHeight` / `headerHeight` grid option, theme
  param (a number or px), density, default. Runtime theme changes apply to
  every row model and to pinned rows.
  **Visible change:** grids already using `compact` go from 32px to 26px rows,
  and `comfortable` to 40px. Set `rowHeight: 32, headerHeight: 36` to keep the
  old layout.
- **Fix: range borders and the focus ring no longer cancel each other.**
  One-row ranges lost their top border, one-column ranges their left, and a
  focused cell on a range edge its focus ring.
- **Fix: client-side pivot result columns inherit more from their source
  column:** `cellClassRules`, `cellStyle`, `cellRendererParams`, `sparkline`,
  `headerClass`, `headerTooltip`, `tooltipValueGetter`, `tooltipComponent`,
  `enableCellChangeFlash`, and `excelNumberFormat`. Editing the source
  definition now updates existing result columns and keeps their widths.

## 0.12.2 — 2026-10-02

- **Fix: server-side `refreshServerSideStore()` now supersedes in-flight
  block requests.** A refresh re-requested only `loaded` blocks and did not
  retire pending requests, so a block still loading at the time of a refresh
  (typically right after swapping `serverSideDatasource`) kept its original
  request — and that stale answer, from the *old* datasource, was installed
  when it arrived; the new datasource was never asked. Blocks now carry a
  per-request token: a refresh re-requests every existing block (loaded,
  loading, or failed) and any earlier answer for that block is dropped on
  arrival. This also closes a latent race where two quick refreshes of a
  loaded block could install the older of two in-flight answers.

## 0.12.1 — 2026-10-01

- **Fix: event-routed commits now fire even when the value is unchanged.**
  `setValue` short-circuited on `Object.is(newValue, oldValue)` *before* the
  `readOnlyEdit` / aggregate-cell `cellEditRequest` dispatch — so typing the
  displayed value raised no event at all. Under `readOnlyEdit` the grid is
  not the writer and the displayed value is not necessarily the stored one;
  typing the shown value can itself be a decision (a consumer's "adopt the
  recommendation by typing it"). `cellEditRequest` now always fires on commit
  with `oldValue`/`newValue` for the consumer to judge. The short-circuit
  remains for local writes (no phantom `cellValueChanged`, no repaint).
- **Fix: master/detail expansion is keyboard-operable.** The master chevron
  column is now an expansion column for ARIA treegrid keys — Enter toggles,
  ArrowRight expands, ArrowLeft collapses — matching the auto group column.
  Previously expansion was mouse-only in flat layouts.
- Docs: master/detail recipe states that detail rows occupy display indices
  (`node.detail`, master data by reference) and that per-row
  `detailRowHeight` re-evaluates on every model refresh.

## 0.12.0 — 2026-08-11

- **Compact density no longer shrinks the font.** `density: 'compact'` kept
  scaling type down to 10px along with the geometry — consumer projects
  consistently found the density right and the text too small. Compact now
  scales row height (26px), header height, and padding as before while type
  stays at the 13px default. `theme.params.fontSize` still applies under
  compact for projects that want small type explicitly; `comfortable` is
  unchanged (type still scales up, capped at 14px). Visual default change:
  compact grids render larger text after upgrading — pin
  `params: { fontSize: '10px' }` to keep the old look.

## 0.11.0 — 2026-08-10

**Master/detail, row dragging, cell spanning** — the remaining renderer/
interaction surface.

- **Master/detail**: `masterDetail: true` + `detailCellRenderer` (+`Params`),
  `detailRowHeight` (fixed or per-row), `isRowMaster`. Detail panels ride the
  full-width row machinery; expansion is keyed by master row id and survives
  sort/filter; `rowGroupOpened` fires on toggle; chevron renders in the
  first data column.
- **Row dragging**: `rowDrag: true` on a column renders a drag handle;
  `rowDragManaged: true` reorders the client-side row order on drop (only
  with no active sort/group — the handle hides otherwise). Events
  `rowDragEnter/Move/Leave/End`; Escape cancels; drop indicator line;
  post-drag click suppression from day one.
- **Cell spanning**: `colDef.colSpan` / `colDef.rowSpan` callbacks. colSpan widens over covered cells (which render nothing),
  clipped at region edges; rowSpan grows the cell over the rows below at the
  render layer (`.au-cell-span`).
- Fix: expansion state changes (chevron rotation) now repaint recycled cells
  even when row data hasn't changed.

## 0.10.2 — 2026-08-10

- **Fix: dead expand chevrons at the deepest group level in pivot mode.**
  Active pivot never displays leaf rows (the flatten stage already treated
  leaf-only groups as "leaf-like, not expandable"), but `isNodeExpandable`
  never implemented the same rule — so the deepest group level rendered a
  chevron whose click changed nothing visible, reading as "expand is
  broken." Such groups now show no chevron and no `aria-expanded`; upper
  levels expand to subgroups exactly as before. Pivot *mode* without pivot
  columns (leaves still shown) is unaffected.

## 0.10.1 — 2026-08-08

- **Fix: headers washed out while `rowData` is empty.** The no-rows/loading
  overlay was parented to the main pane, so its translucent film
  (`rgba(255,255,255,.66)`, `z-index` above the header) covered the header
  as well as the rows: header cells kept their DOM, geometry, and computed
  styles but painted illegibly faint. Diagnosis credit to the reporter's
  pixel-level measurements — `pointer-events:none` on the overlay meant even
  `elementsFromPoint` said the header was topmost while it had zero ink. The
  overlay now lives inside the body region and covers only the rows
  viewport; headers, floating filters, and the paging bar stay fully
  painted during empty and loading states.

## 0.10.0 — 2026-08-05

- **`autoGroupColumnDef.cellRendererParams.innerRenderer`**: render the group
  cell's key content (markers, badges, custom formatting) while the grid
  keeps chevron, indentation, and child count. `params.value` is the raw
  group key, `params.valueFormatted` the default display text (including
  footer "Total …"); return `string | HTMLElement | null` (null → default).
  Works in all group display modes, footers, and tree-data leaves.
- **`autoGroupColumnDef.cellRenderer` now warns** instead of being silently
  ignored — a consumer shipped believing it rendered. Accepted-and-ignored
  configuration is a bug in its own right; the warning points at
  `innerRenderer`.

## 0.9.0 — 2026-08-04

**Editing correctness + rich tooltips** — two consumer-reported edit bugs and
the component-tooltip surface.

- **Fix: fast typing into a cell no longer loses characters.** Edit-by-typing
  installed edit state synchronously but mounted the editor on the next
  animation frame — printable keys arriving inside that one-frame window
  (ordinary typing speed: type `120` quickly and `1` was committed) landed on
  neither side of the seam. The editor now mounts synchronously on edit
  start. Regression test drives two keystrokes inside one held frame.
- **New event `cellEditRejected`**: when `validateEdit` rejects a commit, the
  grid now dispatches `{node, colId, oldValue, newValue, source, error}` —
  previously the validator's message was dropped and a rejected edit was
  indistinguishable from no edit, for the host and the user. Fires for every
  commit path (typing, paste, fill), including under `readOnlyEdit`.
- **`tooltipComponent` on ColDef**: rich tooltip content with grid-managed
  lifecycle (show delay, positioning, viewport clamping, cleanup). Works with
  `reactComponent()` in @augrid/react. The resolved
  `tooltipField`/`tooltipValueGetter` string gates visibility and arrives as
  `params.tip`; with no string source the component shows on every hover.
- **`tooltipInteraction` option**: the tooltip stays open while the pointer
  is over it (grace period to travel from cell to tooltip) — for cards with
  links/actions.
- **Hover-surface precedence is now stated, not emergent**: series-sparkline
  point readout owns its column's hover unless `suppressInteraction`; then
  string/component tooltips; app-side `cellMouseOver`/`cellMouseOut` events
  always fire (they're data, not a visual surface). Documented in RECIPES.
- Demo: the Write-back page shows validation rejection feedback and a
  component tooltip with `tooltipInteraction`.

## 0.8.1 — 2026-07-31

- **Fix: releasing a column resize (or reorder) drag no longer sorts the
  column.** The browser synthesizes a `click` from a drag's mousedown/mouseup
  pair at their common ancestor — the header cell — which then reached the
  sort handler. Both gestures now arm a one-shot click suppression consumed
  by the grid's delegated click handler (self-clearing, so no unrelated
  click is ever swallowed); clicks on the resize grip itself are inert.
  Plain clicks and sub-threshold (<4px) drags still sort normally.

## 0.8.0 — 2026-07-30

**First npm release** — `@augrid/core` and `@augrid/react` are now on the
public registry:

```
npm add @augrid/core @augrid/react
```

- Per-package READMEs and LICENSE files; package metadata (homepage → live
  demo, keywords, bugs) filled in for the registry.
- Docs cleanup: neutral comparison language and internal tracker/consumer
  references removed from all published surfaces.
- No functional changes to the grid since 0.7.1. GitHub Release tarballs
  continue to ship alongside npm for existing consumers.

## 0.7.1 — 2026-07-29

- **Fix: native Excel sparklines rendered blank in real Excel.**
  Excel sparklines ignore data in hidden rows/columns by default, and the
  exported series lives in hidden columns — so every group plotted nothing
  (the group existed: ribbon activated, anchor cells highlighted). Every
  `x14:sparklineGroup` now sets `displayHidden="1"`. Found only in real
  Excel: the file was structurally valid and opened without complaint —
  openpyxl and Excel's own repairer had nothing to object to.

## 0.7.0 — 2026-07-28

**Cell hover events + blessed DOM contract** — rich hovercards app-side.

- **`cellMouseOver` / `cellMouseOut`** events (standard grid event semantics): fire once per
  cell entry/exit off the grid's existing delegated hover path — no per-cell
  listeners. Full `CellEvent` payload (`node`, `data`, `column`, `colDef`,
  `colId`, `value`, `rowIndex`, `event`). `cellMouseOut` also fires when the
  pointer leaves the grid, and the exit event carries the entered cell's
  payload even after the row element was recycled. Same-cell mouseover
  chatter (child spans, sparkline SVGs) is silent.
- **Blessed DOM contract** (now public API, documented in RECIPES.md):
  `.au-cell[data-au-col]`, row `[data-au-row-id]`/`[data-au-row-index]`,
  `.au-header-cell[data-au-header-col]` — the attributes AuGrid's own
  delegated handlers run on.
- New recipe: cell markers ("pips") with rich hovercards — CSS-only corner
  glyphs plus an app-rendered card on the new events; header variant included.
- First-class component tooltips (`tooltipComponent`) are on the roadmap.

## 0.6.0 — 2026-07-25

**Sparkline interaction + native Excel export** — cell visuals phases 3 & 4.

- **Hover readout**: pointing at a series mark shows the value under the
  cursor (column-formatted; `pointLabel` customizes). One delegated listener
  set at the grid root — no per-cell listeners; hit-testing uses the same
  pure geometry the renderer draws with, mapped through the SVG's viewBox so
  it stays exact under flex stretching. Bars read by slot, lines by nearest
  point; gaps are skipped.
- **`sparklinePointClicked`** event: `{node, data, colId, index, value, x}` —
  click a week, drill into it. `suppressInteraction` opts a column out.
- **`domain: 'group'`**: one scale per row group (SKUs under a style compare
  to each other; styles don't), cached per group per model update.
- **`nativeSparklines: true` on Excel export**: sparkline columns become
  LIVE Excel sparklines (x14 extension) — series values in hidden trailing
  columns, one sparkline group per column anchored to the blank visible
  cells, sheet-qualified formulas that survive multi-sheet renaming, gaps
  preserved. line/area/band → line, column → column, winLoss → win/loss.
- Consistency fix: without the flag, sparkline columns now export their
  series as space-joined text in xlsx (matching CSV/clipboard) instead of
  comma-joined `String(array)`.

## 0.5.0 — 2026-07-25

**Planning marks** — cell visuals phase 2, on phase 1's scale engine.

- **`bullet`**: actual vs `target` (a number or a function of the row) with
  optional qualitative `bands` — the "did we hit plan?" mark.
- **`bar`**: Excel-style data bar. Grows left/right of a common origin when
  the domain spans zero, so sign shows in the shape and not only the colour.
- **`delta`**: signed change against a `baseline`. Scales over the column's
  CHANGES rather than its raw values, so magnitudes are comparable.
- **`band`**: min/max envelope with the actual line over it (forecast cone),
  from `{ y, low, high }[]` data; the envelope is included in the domain.
- Scalar marks use the column-wide domain automatically — they exist to
  compare rows, and a per-cell scale would make every bar full width.
- **`showValue`** composition: a number beside the mark, formatted through
  the column's own `valueFormatter` (`'value'` for scalar marks, or any
  series summary). `valuePosition`, `valueWidth`.
- Theming: `--au-sparkline-band-color`, `--au-sparkline-target-color`
  (the target tick follows the foreground colour, so it stays legible in
  dark themes).

## 0.4.0 — 2026-07-25

**Sparklines** — phase 1 of the cell-visuals surface.
Declare `colDef.sparkline`; the cell value is the series.

- Marks: `line`, `area`, `column`, `winLoss`, with first/last/min/max
  markers, a reference rule, and per-polarity fills at equal visual weight.
- **Scale is an explicit choice**: `domain: 'auto'` (per cell — shape, the
  default) | `'shared'` (one scale across the column — magnitude, making rows
  comparable) | `[min, max]`. Documented plainly, because a column of
  auto-scaled sparklines *looks* comparable and isn't.
- Gaps are real: `null`/`NaN` break the line instead of reading as zero.
  Flat series render centered rather than collapsed on an edge.
- Series may be `number[]` or `{x, y}[]` (x as number or `Date`) so irregular
  time axes plot at true spacing.
- **Sorting an array column now means something**: `sortBy: 'last' | 'first' |
  'min' | 'max' | 'mean' | 'sum' | 'slope'` (default `'last'`); `'slope'` is
  the least-squares trend. Summaries are memoized per row per sort.
- Clipboard and CSV emit the underlying series, not `[object Object]`.
- Each cell is one SVG with a **constant node count regardless of series
  length**; measured 100k rows × 4 sparkline columns at ~1.3 ms/scroll frame.
- Per-cell `aria-label` summary (overridable); themeable via `--au-sparkline-*`.

## 0.3.1 — 2026-07-24

Excel export correctness — two defects that made Excel offer to "repair"
otherwise-fine workbooks (reported against v0.3.0; lenient readers such as
openpyxl accept both forms, which is why the first release passed
validation):

- **Frozen panes**: `activePane` always claimed `bottomRight`, but a pane
  only exists if its split does. A header-row-only freeze (any grid with no
  pinned-left columns) must use `bottomLeft`, a column-only freeze
  `topRight`. Excel logged *"Repaired Records: View from
  /xl/worksheets/sheet1.xml"*. The `<selection>` now matches the same pane.
- **Sheet names**: multi-sheet workbooks could emit duplicate names (two
  `getSheetDataForExcel()` calls without `sheetName` both defaulted to
  "Sheet1"), which Excel treats as corruption. Names are now deduplicated
  ("Data", "Data (2)") within the 31-character cap, and leading/trailing
  apostrophes — also illegal — are stripped.

## 0.3.0 — 2026-07-24

**Excel (.xlsx) export** — an in-house, dependency-free writer
(ZIP container + SpreadsheetML), honoring the zero-runtime-deps rule:

- `api.exportDataAsExcel(params?)` downloads; `api.getDataAsExcel(params?)`
  returns the bytes. Both async.
- Typed cells: numbers stay numeric, dates become real Excel dates,
  booleans become booleans — Excel can sum/sort/filter without a re-import.
- Per-column number formats via `colDef.excelNumberFormat` (dates default
  to `yyyy-mm-dd`); styled + frozen header row; pinned-left columns frozen;
  autofilter; grid column widths carried over.
- Params: `allColumns`, `onlySelected`, `skipHeaders`, `sheetName`,
  `headerStyle`, `suppressFreeze`, `suppressAutoFilter`,
  `useFormattedValues`, `processCellForExcel`.
- Multi-sheet: `api.getSheetDataForExcel()` returns a composable payload and
  `api.exportMultipleSheetsAsExcel({ sheets })` merges them — sheets from
  DIFFERENT grids compose safely (styles are re-interned on merge).
- DEFLATE via the platform `CompressionStream` when available (~8× smaller),
  stored entries otherwise; both are valid .xlsx.
- Validated end-to-end against openpyxl (an independent OOXML reader),
  including a 100k-row workbook downloaded from a real browser.

## 0.2.1 — 2026-07-24

- **Server-side expand no longer flashes a block of blank rows** (consumer
  report): a store now allocates ONE loading row until its first
  block lands (or exactly the known child count when a prior load reported
  it) instead of a speculative `cacheBlockSize` allocation that pushed
  content down and snapped back.
- **Loading skeletons**: rows in in-flight blocks (server-side AND infinite
  model) render animated skeleton bars (`.au-cell-loading` / `.au-skeleton`,
  themeable via `--au-skeleton-color` / `--au-skeleton-highlight-color`;
  honors `prefers-reduced-motion`) instead of blank cells.

## 0.2.0 — 2026-07-24

**Server-side row model** (`rowModelType: 'serverSide'`) — lazy per-parent
group expansion for hierarchies too large to materialize (contract
co-designed with a consumer team):

- One `serverSideDatasource.getRows` per expansion, block-windowed within
  each parent (`cacheBlockSize`) for very wide parents.
- Raw group keys: `GroupKey = string | number | null` — blank members are
  `null`, never conflated with `''`; paths round-trip losslessly through
  expansion state, store cache keys, and `refreshServerSideStore`.
- Expandability rides on the row (`isServerSideGroup(data)`), no per-node
  probes; `getServerSideGroupKey(data)` supplies raw keys.
- Group rows carry SERVER-computed aggregates (`valueCols[].aggFunc` is
  advisory/optional; the grid never re-aggregates). `rowCount` is honest:
  exact when reported, speculative growth otherwise — never synthesized.
- Write-back at any grain: every group-row commit is event-routed
  (`cellEditRequest`) with `pivot.rowKeys` = the raw key path.
  `PivotKeyPart.key` widened to `string | number | null`.
  `getLeafRows()` on server-side groups returns cached leaves only.
- `api.refreshServerSideStore({ groupKeys?, fromRow?, toRow? })`: in-place
  refetch; selection carries across by `getRowId`. Sort/filter changes purge
  and refetch; expanded paths re-open lazily. Collapsed stores stay cached.
- Demo "Server-Side" page: Region→Store→SKU with a null member and
  group-level write-back with server decomposition.

## 0.1.3 — 2026-07-24

- **Boot-render cliff fix at high column counts** (found via a consumer's
  benchmark request): when a grid boots in an unmeasured container (hidden
  tab, display:none, not yet laid out), the render fallbacks built up to 501
  rows × ALL columns of throwaway cells — ~8s at 400 columns. Both fallbacks
  are now bounded prefixes (~100 rows × ~2400px of columns) that self-heal on
  the first measured pass. 400-column × 40-group benchmark added to the suite.
- **Infinite model, targeted refresh**:
  `api.refreshInfiniteCache({ fromRow, toRow })` refetches only the cached
  blocks a row range touches; refresh (full or ranged) is in place — rows
  stay visible until replaced, and row selection now carries across refetch
  by `getRowId`. Docs: RECIPES "Server-backed scrolling".

## 0.1.2 — 2026-07-24

- Fix: numeric columns now right-align (cells, headers, inline editor input).
  The alignment rule targeted the flex cell container, but the value span
  flex-grows to fill the cell, so numbers rendered left-aligned everywhere.
  Reported by a consumer. `cellDataType` inference is unchanged — columns with
  numeric first-row values get this automatically; declare
  `cellDataType: 'number'` to force it.

## 0.1.1 — 2026-07-23

First **externally consumable** release: built `@augrid/core` and `@augrid/react`
tarballs are attached to the GitHub Release (installable via URL with
npm/pnpm/yarn/bun — see README "Installing"). A plain git dependency on the repo
was never consumable (source-only monorepo, no `dist`); consumer report.

- Packaging: `prepack` build hooks; `repository`/`homepage`/`bugs` metadata;
  emitted ESM now uses `.js`-extensioned relative imports (strict-ESM/Node
  compatible, not just bundler-compatible).
- `@augrid/react` now declares `@augrid/core` as a **peerDependency**
  (was a hard dependency) — install both packages together.
- BREAKING (element API): importing `@augrid/core` is now safe without a DOM
  (SSR/Node). `AuGridElement` is exported as a type; the class is created
  lazily — use `defineAuGridElement()` as before, or `getAuGridElementClass()`
  if you subclassed. `sideEffects` is now `false` (better tree-shaking).

## 0.1.0 — 2026-07-22 (tag only, not consumable externally)

Initial public release: framework-agnostic core (`@augrid/core`, zero runtime
dependencies) and React wrapper (`@augrid/react`). Client-side row pipeline
(grouping, tree data, filtering, aggregation, pivot, sort), infinite row model,
virtualized DOM renderer, editing (incl. `readOnlyEdit` write-back), cell
ranges + fill handle, clipboard, CSV export, column/row state persistence,
theming, accessibility (ARIA grid/treegrid, full keyboard model).

### Highlights

- **Pivot write-back**: editable value columns generate editable pivot cells;
  every commit to an aggregate cell is event-routed via `cellEditRequest` with
  a `PivotCellContext` (`rowKeys` × `pivotKeys` × `valueColId`,
  `getLeafRows()`). See `docs/RECIPES.md` → "Editable pivot".
- **Treegrid keyboard semantics**: ArrowLeft/ArrowRight/Enter expand/collapse
  apply only on the group-header cell; all other cells navigate normally.
- **Context menu**: right-click / Shift+F10 menu with built-in items
  (clipboard, pin, expand/collapse, CSV export) and an app hook
  (`getContextMenuItems`) that receives `PivotCellContext` on pivot/group
  cells. See `docs/RECIPES.md` → "Context menu with app actions".
- **Column menu, side bar, find-in-grid**: header ⋮ menus (sort/pin/autosize/
  group/hide); `sideBar` option with a columns panel (visibility + row-group/
  value/pivot drop zones) and a filters panel; `setFindText`/`findNext`
  API with match highlighting. See `docs/RECIPES.md`.

### Known issues / migration notes

- **Expansion-state path format** (affects only users of pre-release builds):
  `getState().expandedGroups` now encodes group paths with a collision-safe
  scheme (`\u001e`-prefixed segments). Expansion state persisted by pre-fix
  builds will not restore (no crash — the paths simply don't match). If your
  app persists grid state across upgrades, drop the stored expansion state
  once; everything else in persisted state is unaffected.
- **CSV formula-injection neutralization is on by default**: exported cells
  beginning with `=`, `+`, `-`, `@`, tab, or CR are prefixed with `'`. Opt
  out with `CsvExportParams.suppressFormulaEscaping` if your pipeline needs
  raw values.
