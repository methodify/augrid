# AuGrid Recipes

Practical patterns for common scenarios. All snippets are TypeScript against
`@augrid/core` / `@augrid/react`.

## Server-authoritative editing (write-back)

The pattern for grids whose truth lives on a server (e.g. a planning system
writing back to Microsoft Fabric). The grid never mutates data; every mutation
attempt — typing, paste, fill handle, Delete — arrives as one event.

```ts
const api = createGrid(el, {
  rowData,
  getRowId: (p) => p.data.id,          // stable ids are essential
  readOnlyEdit: true,
  columnDefs: [{ field: 'qty', editable: true, cellDataType: 'number' }],
  onCellEditRequest: async (e) => {
    // e.source: 'edit' | 'paste' | 'fill' | 'cut'
    markPending(e.node.id, e.colId);
    try {
      const updatedRow = await server.write(e.node.id, e.colId, e.newValue);
      api.applyTransaction({ update: [updatedRow] });   // server truth flows back
    } catch (err) {
      showError(err);                                   // grid still shows old value
    } finally {
      clearPending(e.node.id, e.colId);
    }
  },
});
```

Notes:
- EVERY mutation path — typing, paste, fill handle, cut, Delete — runs
  through the same editability gate: cells that aren't `editable` are
  silently skipped, never mutated. A cut/paste swept across a mixed range
  changes only the editable cells (copy still captures the whole block).
  If you want read-only cells visually distinct, style them via `cellClass`.
- Batch rapid edits server-side; the grid will happily emit many requests
  during a paste. Collect them and `applyTransaction({ update })` once.
- `validateEdit` runs before the request fires — reject bad input locally.
- `cellEditRequest` fires even when the committed value EQUALS the displayed
  value. The grid is not the writer here and the displayed value is not
  necessarily the stored one; typing the shown value can itself be a decision
  (adopting a displayed recommendation). You decide what equal means.
- Undo/redo is a client concept; with `readOnlyEdit` drive history from your
  server instead. `undoRedoCellEditing: 'host'` keeps Ctrl+Z, Ctrl+Y and the API
  methods, and dispatches `undoRequested` / `redoRequested` in place of undoing.
- Every request of one paste, fill, cut, Delete or commit has the same `batchId`.

## Live/streaming updates without jank

```ts
// High-frequency ticks: batches all transactions in a 16ms window into one
// pipeline pass + one paint.
socket.on('tick', (rows) => api.applyTransactionAsync({ update: rows }));
// Cell change flashing:
// gridOptions: { enableCellChangeFlash: true }
// Edits and transactions flash only the cells whose value changed.
```

## Editable pivot ("matrix sheet")

Pivot write-back is first-class. Mark a value column `editable` and every pivot
cell it generates becomes a write cell; all other measures stay read-only.
Commits to aggregate cells are ALWAYS event-routed (regardless of
`readOnlyEdit`) — the grid never mutates an aggregate. The event carries the
full intersection:

```ts
const opts = {
  pivotMode: true,
  columnDefs: [
    { field: 'item',  rowGroup: true },
    { field: 'color', rowGroup: true },
    { field: 'market', pivot: true },
    { field: 'store',  pivot: true },
    { field: 'onHand', aggFunc: 'sum' },                    // read-only measure
    { field: 'alloc',  aggFunc: 'sum', editable: true },    // WRITE measure
    { field: 'reason', aggFunc: 'first', editable: true },  // write ATTRIBUTE
  ],
  onCellEditRequest: async (e) => {
    const pc = e.pivot!; // PivotCellContext
    // pc.rowKeys   → [{colId:'item',key:'Crew Tee'},{colId:'color',key:'Black'}]
    // pc.pivotKeys → [{colId:'market',key:'East'},{colId:'store',key:'BOS-02'}]
    // pc.valueColId → 'alloc';  pc.level → group depth of the edited row
    const sourceRows = pc.getLeafRows();       // rows at this intersection
    const updated = await server.writeAllocation(pc, e.newValue, sourceRows);
    api.applyTransaction({ update: updated }); // truth flows back, cell recomputes
  },
};
```

Notes:
- Edits above the deepest level reach you with ALL matching source rows —
  spreading/allocation policy is yours (`getLeafRows()` gives you the targets).
- Per-cell policy (purview, level restrictions): make `editable` a callback —
  it receives `params.pivot` with the same context.
- The "reason code" pattern: any editable per-row attribute is a value column
  with `aggFunc: 'first'` — it renders per row group and round-trips like any
  write measure.
- `api.getPivotCellContext(rowIndexOrNode, colId)` resolves the same context
  anywhere (cell renderers, context menus, drill-through).
- Paste and fill-handle drags on write cells route through the same event.
- The demo's "Pivot Plan" page is this recipe running end-to-end.

## Context menu with app actions

Right-click (and Shift+F10 / the ContextMenu key) opens a built-in menu:
clipboard, pin, expand/collapse (when grouping), CSV export. Mix your own
items in with `getContextMenuItems` — on pivot/group cells the params carry
the same `PivotCellContext` as write-back events, so intersection actions
(drill-through, allocate, comment) are one callback away:

```ts
const opts = {
  getContextMenuItems: (p: GetContextMenuItemsParams<Row>) => {
    const items: (DefaultMenuItem | MenuItemDef<Row>)[] = [];
    if (p.pivot) {
      items.push({
        name: `Drill through (${p.pivot.getLeafRows().length} rows)`,
        icon: '🔎',
        action: () => openDrillThrough(p.pivot!),
      }, 'separator');
    }
    return [...items, ...p.defaultItems];   // defaults: copy/paste/pin/export…
  },
};
```

Notes:
- Item `name`/`icon` render via textContent (no HTML). `subMenu` nests;
  `disabled`, `checked`, `shortcut`, `cssClass` cover the usual affordances.
- Return `[]` to let the browser's own menu through for that cell;
  `suppressContextMenu` disables the grid menu entirely; Ctrl+right-click
  shows the browser menu unless `allowContextMenuWithControlKey`.
- `api.showContextMenu()` / `api.hideContextMenu()` drive it programmatically;
  `contextMenuVisibleChanged` fires on open/close.

## Side bar: columns chooser, pivot config, filters

```ts
createGrid(el, {
  sideBar: true,                                  // columns + filters panels
  // or: sideBar: 'filters'
  // or: sideBar: { panels: ['columns'], defaultOpen: 'columns', position: 'left' },
});
```

The **columns panel** offers visibility checkboxes, a search box, and
drag-and-drop zones for Row Groups, Values, and (in pivot mode) Column
Labels — a user-driven pivot configurator over the same
`setRowGroupColumns`/`setPivotColumns`/`setValueColumns` model the API uses.
The **filters panel** mounts every filterable column's filter inline, with
active indicators and per-column clear. Drive it programmatically with
`api.openToolPanel('columns')`, `closeToolPanel()`, `setSideBarVisible()`;
`toolPanelVisibleChanged` fires on open/close.

Every column header also gets a ⋮ menu (sort, pin, autosize, group-by, hide,
choose columns). Disable with `suppressHeaderMenuButton` (grid-wide or per
colDef).

## Find in grid

Search what the user sees — formatted values across all displayed cells:

```ts
api.setFindText('nilsson');   // recompute + highlight all matches
api.findNext();               // step active match, scrolls & focuses (wraps)
api.findPrevious();
api.getFindState();           // { text, totalMatches, activeIndex }
api.clearFind();
// event: findChanged fires on every change — drive a "3/41" counter from it.
```

Matches restyle via `.au-find-match` / `.au-find-active` (override the
`--au-find-match-color` / `--au-find-active-color` vars). Matching is
case-insensitive substring over formatted values; match sets recompute
automatically on data/filter/sort/column changes while a search is live.

## Server-side row model (lazy trees over big hierarchies)

For hierarchies too large to materialize client-side (a 7-level product tree
with 240K leaves): children are fetched per parent on expand, block-windowed
within each parent, with the SERVER computing aggregate values at every grain.

```ts
createGrid(el, {
  rowModelType: 'serverSide',
  cacheBlockSize: 100,                       // block window within each parent
  columnDefs: [
    { field: 'region', rowGroup: true },
    { field: 'store',  rowGroup: true },
    { field: 'sku' },
    { field: 'target', aggFunc: 'sum', editable: true },  // aggFunc advisory: server computes
  ],
  isServerSideGroup: (d) => d.sku === undefined,          // expandability rides on the row
  getServerSideGroupKey: (d) => d.store ?? d.region,      // null is a REAL key (blank member)
  getRowId: (p) => p.data.sku ?? `g:${p.parentKeys?.join('/')}:${p.data.store ?? p.data.region}`,
  serverSideDatasource: {
    getRows: async (p) => {
      // p.groupKeys: raw key path to the parent ([] = root) — numbers and
      // nulls round-trip losslessly. One query per expansion (per block for
      // very wide parents via p.startRow/p.endRow).
      const { rows, total } = await server.children(p.groupKeys, p.startRow, p.endRow,
                                                    p.sortModel, p.filterModel);
      p.success({ rowData: rows, rowCount: total });      // omit rowCount while unknown
    },
  },
  // Write-back at ANY grain: group-row commits are ALWAYS event-routed —
  // e.pivot.rowKeys carries the raw key path; the server decomposes.
  onCellEditRequest: async (e) => {
    await server.write(e.pivot!.rowKeys, e.pivot!.valueColId, e.newValue);
    api.refreshServerSideStore({ groupKeys: e.pivot!.rowKeys.slice(0, -1).map(k => k.key) });
  },
});
```

Notes:
- Sort/filter changes purge and refetch (server owns both); expanded paths
  re-open lazily as their parents reload.
- `api.refreshServerSideStore({ groupKeys, fromRow?, toRow? })` refetches a
  parent's loaded blocks in place — rows stay visible until replaced,
  selection carries by `getRowId`. Omit `groupKeys` to refresh every store.
  It returns a promise for `{ status, blockCount, failures, superseded }` that
  settles when every block it re-requested has loaded, failed or been
  superseded, and never rejects. Collapsed groups that are cached are
  refreshed too. A block that fails to refresh keeps its previous rows.
- `e.pivot.getLeafRows()` on a server-side group returns CACHED leaves only
  (never fetches) — decomposition belongs to your server, keyed by `rowKeys`.
- Collapsed stores stay cached; re-expanding is instant.
- The demo's "Server-Side" page runs this end-to-end, including a null
  (blank) group member and group-level write-back with decomposition.

## Excel (.xlsx) export

Zero-dependency xlsx writing — no SheetJS, no server round-trip. Values keep
their real types, so Excel can sum, sort, and filter them natively:

```ts
await api.exportDataAsExcel({ fileName: 'medals.xlsx', sheetName: 'Medals' });

const bytes = await api.getDataAsExcel();   // Uint8Array, for upload/preview
```

What lands in the file: the current view (respects sort, filter, and column
order), a styled + frozen header row, frozen pinned-left columns, an
autofilter, column widths carried over from the grid, and typed cells —
numbers as numbers, dates as real dates, booleans as booleans.

```ts
columnDefs: [
  { field: 'gold',  excelNumberFormat: '#,##0' },
  { field: 'share', excelNumberFormat: '0.0%' },
  { field: 'when' },                            // dates default to yyyy-mm-dd
]
```

Options: `allColumns`, `onlySelected`, `skipHeaders`, `suppressFreeze`,
`suppressAutoFilter`, `headerStyle` (bold/fill/color/align), and
`processCellForExcel` to rewrite values on the way out. Set
`useFormattedValues: true` when the display string *is* the data — it exports
formatter output as text instead of typed values.

### Multiple sheets (including across grids)

```ts
await api.exportMultipleSheetsAsExcel({
  fileName: 'review.xlsx',
  sheets: [
    api.getSheetDataForExcel({ sheetName: 'All rows' }),
    api.getSheetDataForExcel({ sheetName: 'Selected', onlySelected: true }),
    otherGridApi.getSheetDataForExcel({ sheetName: 'Summary' }),  // another grid
  ],
});
```

`getSheetDataForExcel` returns a self-contained payload (cells plus the style
specs they reference), so sheets built by *different* grids compose without
style collisions — styles are re-interned during the merge.

Notes:
- Export is async: the writer DEFLATE-compresses via the platform's
  `CompressionStream` when available (~8× smaller), and falls back to stored
  entries — still a valid .xlsx — where it isn't.
- Measured: 100k rows × 9 columns exports in ~0.8s to a ~4 MB file in Chrome.
- Unlike CSV there is no formula-injection concern: text lands in the shared
  string table and Excel never parses it as a formula.
- Group rows are skipped (leaf data only), matching CSV export. With pivot result
  columns, the displayed group rows are exported instead, without totals.
- The infinite and server-side row models export loaded rows only.

## Sparklines (in-cell visuals)

Declare `colDef.sparkline` and give the cell a series — the value is an array
of numbers, usually projected with a `valueGetter`:

```ts
{
  colId: 'trend',
  headerName: '13-wk demand',
  valueGetter: (p) => p.data.weeklyUnits,        // number[]
  sparkline: {
    type: 'line',                                 // 'line' | 'area' | 'column' | 'winLoss'
    markers: { last: true, min: true, max: true },
    referenceValue: 0,                            // dashed rule (target / zero)
    sortBy: 'slope',                              // see "Sorting" below
  },
}
```

### Scale: shape vs magnitude (read this one)

```ts
sparkline: { domain: 'auto' }          // default — each cell scales to itself
sparkline: { domain: 'shared' }        // one scale across the whole column
sparkline: { domain: [0, 500] }        // fixed
```

`'auto'` shows each row's **shape**, which is what a sparkline traditionally
means — but cells in the column are then **not comparable to each other**,
even though stacked in a column they look like they are. Use `'shared'` when
the question is "which row is bigger", `'auto'` when it's "which row is
trending". `'shared'` costs one pass over the row data per model update, so
it is opt-in.

Gaps are real: `null` / `NaN` break the line rather than reading as zero — a
missing week is not a zero week.

### Planning marks (scalar values)

Three marks read a **single number** instead of a series — the questions a
planning grid asks constantly:

```ts
// "how big is this row versus the others?" — Excel-style data bar
{ field: 'onHand', sparkline: { type: 'bar', showValue: 'value' } }

// "did we hit plan?" — actual vs target, the bullet graph
{ field: 'onHand', sparkline: {
    type: 'bullet',
    target: (p) => p.data.plan,     // number, or a function of the row
    bands: [50, 90],                // optional qualitative background
    showValue: 'value',
} }

// "how did we move vs last year?" — signed change
{ field: 'onHand', sparkline: {
    type: 'delta',
    baseline: (p) => p.data.lastYear,
    showValue: 'value',
} }
```

Scalar marks compare **across rows**, so they use the column-wide domain
automatically (a per-cell scale would make every bar full width). `delta`
scales over the column's *changes*, not its raw values, so the bars mean
what they look like. Bars grow left/right of a common origin, so sign is
visible in the shape, not just the colour.

And one more series mark — `band` — draws a min/max envelope with the actual
line over it (a forecast cone), from data shaped `{ y, low, high }[]`:

```ts
{ colId: 'forecast', valueGetter: (p) => p.data.forecast,
  sparkline: { type: 'band', markers: { last: true } } }
```

### Showing the number with the mark

Real planning grids show both. `showValue` renders one through the column's
own `valueFormatter`, so it matches the rest of the grid:

```ts
sparkline: { type: 'line', showValue: 'last', valuePosition: 'left', valueWidth: 64 }
```

For series marks it takes a summary (`'first' | 'last' | 'min' | 'max' |
'mean' | 'sum' | 'slope'`); for scalar marks use `'value'`.

### Hover, click-to-drill, and group scales

Series marks respond to the pointer with no configuration: hovering shows a
readout for the point under the cursor ("3/13: 1,240", via the column's
formatter — customize with `pointLabel`), and clicking a point fires
`sparklinePointClicked` with `{node, colId, index, value, x}` so your app can
drill into that bucket. Opt out per column with `suppressInteraction: true`.

```ts
sparkline: { pointLabel: (p) => `Wk ${p.index + 1}: ${p.value.toLocaleString()}` },
onSparklinePointClicked: (e) => openWeekDetail(e.data, e.index),
```

For hierarchical data there is a third scale choice: `domain: 'group'` shares
one scale within each row group — SKUs under a style compare to each other,
but styles don't distort each other's scales.

### Live sparklines in Excel exports

Because the xlsx writer is in-house, sparkline columns can export as
**native Excel sparklines** rather than flattened text — the charts stay
live in the workbook:

```ts
await api.exportDataAsExcel({ fileName: 'trends.xlsx', nativeSparklines: true });
```

The series values land in hidden trailing columns and each sparkline column
becomes an Excel sparkline group anchored to its (blank) visible cells.
Mapping: `line`/`area`/`band` → line, `column` → column, `winLoss` →
win/loss; scalar marks export their value. Gaps stay gaps
(`displayEmptyCellsAs="gap"`); `referenceValue` has no Excel equivalent and
is dropped. Without the flag, series export as space-joined text.

### Sorting, clipboard, export

An array-valued column has no natural order, so sparkline columns sort by a
**summary** of the series — `sortBy: 'last' | 'first' | 'min' | 'max' |
'mean' | 'sum' | 'slope'` (default `'last'`). `'slope'` is the least-squares
trend, i.e. "who is rising fastest". Summaries are computed once per row per
sort, not per comparison.

Copying or exporting a sparkline cell yields the underlying numbers
(space-separated), never `[object Object]`.

### Notes

- Each cell is one small SVG whose node count is **constant regardless of
  series length** (the whole series is a single path), recycled with the cell.
  Measured: 100k rows × 4 sparkline columns scrolls at ~1.3 ms/frame.
- Series may also be `{x, y}[]` — with `x` (a number or `Date`), points are
  positioned by their real x, so irregular time axes plot honestly.
- Every cell carries an `aria-label` summary ("13 points, up from 4 to 19,
  min 2, max 22"); override with `ariaLabel`.
- Theming: `--au-sparkline-color`, `--au-sparkline-fill`,
  `--au-sparkline-bar-color`, `--au-sparkline-negative-color`,
  `--au-sparkline-min-color`, `--au-sparkline-max-color`,
  `--au-sparkline-reference-color`.
- The demo's "Sparklines" page shows the same demand series under both
  scaling modes side by side.

## Cell markers ("pips") with rich hovercards

Excel-comment-style corner glyphs on cells, with a styled card on hover —
entirely app-side, no custom cell renderer needed (v0.7.0+).

**The pip** is pure CSS on a class you control:

```ts
{ field: 'revenue', cellClassRules: { 'has-finding': (p) => findings.has(key(p)) } }
```

```css
.has-finding { position: relative; }
.has-finding::after {
  content: ''; position: absolute; top: 0; right: 0;
  border: 4px solid transparent;
  border-top-color: #d9822b; border-right-color: #d9822b;
}
```

**The hovercard** rides the grid's delegated hover events — `cellMouseOver`
fires once when the pointer enters a cell, `cellMouseOut` once when it leaves
(including leaving the grid). No per-cell listeners, no pointermove
hit-testing:

```ts
onCellMouseOver: (e) => {
  const finding = findings.get(`${e.node.id}:${e.colId}`);
  if (!finding) return;
  const cellEl = (e.event?.target as Element)?.closest('[data-au-col]');
  if (cellEl) showCard(finding, cellEl.getBoundingClientRect());
},
onCellMouseOut: () => hideCard(),
```

**Header markers** use the same idea with `headerClass` for the pip and one
delegated listener pair for the card (there are no header hover events):

```ts
gridEl.addEventListener('pointerover', (e) => {
  const h = (e.target as Element).closest('[data-au-header-col]');
  if (h) showHeaderCard(h.getAttribute('data-au-header-col')!, h.getBoundingClientRect());
});
gridEl.addEventListener('pointerout', (e) => {
  if ((e.target as Element).closest('[data-au-header-col]')) hideCard();
});
```

**Stable DOM contract** (public API as of v0.7.0 — these attributes are the
ones AuGrid's own delegated handlers run on):

| Element | Selector |
| --- | --- |
| Cell | `.au-cell[role="gridcell"][data-au-col="<colId>"]` |
| Row | `[data-au-row-id="<node.id>"]` `[data-au-row-index="<displayIndex>"]` |
| Header cell | `.au-header-cell[role="columnheader"][data-au-header-col="<colId>"]` |

Two rules: **don't cache** element→row mappings (rows are virtualized and
recycled — re-read attributes per event), and don't assume one element per
row (pinned columns mean up to three band elements share one
`data-au-row-id`).

**Grid-managed alternative (v0.9.0+): `tooltipComponent`.** If you'd rather
the grid own the delay, positioning, viewport clamping, and lifecycle, give
the column a component; the resolved tooltip string gates visibility and
arrives as `params.tip`:

```ts
{
  field: 'revenue',
  tooltipValueGetter: (p) => findings.get(key(p))?.message ?? null, // null = no tooltip
  tooltipComponent: class {
    init(p) {
      const el = document.createElement('div');
      el.className = 'finding-card';
      el.textContent = `⚠ ${p.tip}`;
      return el;
    }
  },
}
// React: tooltipComponent: reactComponent(FindingCard) — p.tip as a prop.
// gridOptions: { tooltipInteraction: true } keeps the card open while the
// pointer is over it (needed for links/actions inside the card).
```

**Hover-surface precedence** (one stated order, not emergent): a series
sparkline's point readout owns its column's hover unless the column sets
`suppressInteraction`; then string/component tooltips; app-side
`cellMouseOver`/`cellMouseOut` events always fire regardless — they're data,
not a visual surface, so both approaches compose.

## Decorating group cells

The auto group column's cell (chevron + key + child count) is grid-owned;
`autoGroupColumnDef.cellRenderer` is not supported (and warns). To render the
**key content** — markers, badges, custom formatting — use `innerRenderer`
(v0.10.0+):

```ts
autoGroupColumnDef: {
  cellRendererParams: {
    innerRenderer: (p) => {
      // p.value = raw group key; p.valueFormatted = default display text
      // (including footer "Total …"); return string | HTMLElement | null.
      if (!outOfScope.has(String(p.value))) return null; // default text
      const s = document.createElement('span');
      s.textContent = `${p.valueFormatted} ⚑`;
      s.title = 'Decided while in scope';
      return s;
    },
  },
},
```

Chevron, indentation, and the `(n)` count are untouched — the hook owns only
the key span. Plain functions only (group cells rebuild as rows recycle, so a
mounted component would remount constantly).

## Master/detail, row dragging, cell spanning

**Master/detail** (v0.11.0+): leaf rows expand to a full-width detail panel.

```ts
createGrid(el, {
  masterDetail: true,
  detailCellRenderer: (p) => buildLineItemsTable(p.data),  // or reactComponent(...)
  detailRowHeight: (p) => 70 + p.data.lines.length * 24,   // number or per-row
  isRowMaster: (data) => data.lines.length > 0,            // opt rows out
});
// Chevron renders in the first data column; rowGroupOpened fires on toggle.
// Detail state is keyed by master row id — survives sort/filter/scrolling.
// A panel is rebuilt when its master row's data changes. The 10 panels that last
// scrolled out are kept; older ones unmount, so don't rely on DOM state.
// Detail rows OCCUPY display indices: getDisplayedRowAtIndex / visible-range
// walks see them. Identify with `node.detail === true` (id `detail-<masterId>`);
// `node.data` is the MASTER's data by reference — filter detail rows out of
// any per-row walk (timestamps, totals) or you'll double-count.
// detailRowHeight(fn) re-evaluates on every model refresh (transactions,
// sort, filter), not just first expand. Keyboard: on the chevron column,
// Enter toggles, ArrowRight expands, ArrowLeft collapses.
```

**Row dragging**: `rowDrag: true` on a column renders a ⠿ handle.
`rowDragManaged: true` makes the grid reorder its own row order on drop —
client-side model with no active sort, group or tree data (the handle hides otherwise,
because a managed drop couldn't be honest about where the row lands).
Unmanaged: drive your own reorder from `rowDragEnter/Move/Leave/End`
(payload: `{node, overIndex, overNode, dropPosition, y, vDirection}`; `dropPosition` is
`'after'` only below the last row). Escape cancels.

**Cell spanning**:

```ts
{ field: 'section', colSpan: (p) => (isSectionRow(p.data) ? 3 : 1) }  // covers next cols
{ field: 'region',  rowSpan: (p) => (p.data.first ? p.data.count : 1) } // extends down
```

`colSpan` clips at the pinned-region edge; covered cells render nothing.
`rowSpan` is render-layer: the cell grows over the rows below (`.au-cell-span`
paints an opaque background), as long as its first row is at most 100 rows above
the rendered ones; sorting/filtering recompute spans, so design
span groups that survive your grid's interactions.

## Cell states: marks, grounds and decorations

Name the states of a cell in the column, and describe each state once on the grid:

```ts
createGrid(el, {
  cellStates: {
    // Key order is priority: the first state that defines a property wins it.
    over:   { mark: 'M7 1H9V10H7Z M7 12H9V15H7Z', markColor: 'var(--red)', foreground: 'var(--red)', label: 'Over limit' },
    pinned: { mark: '<svg viewBox="0 0 16 16" …>…</svg>', label: 'Pinned' },
    moved:  { underline: true },      // --au-cell-underline-color / -width
    na:     { hatch: true },          // --au-cell-hatch-color
    note:   { flag: true },           // --au-cell-flag-color / -size
  },
  defaultColDef: { cellState: (p) => statesFor(p.node, p.colDef.field) },  // string | string[] | null
  theme: { params: { cellMarkGutter: '14px' } },   // 0 by default, which hides marks
});

// Something changed on a few scattered cells:
api.refreshCells({ cells: [{ rowId: 'bags', colId: 'aug' }, { rowId: 'hats', colId: 'oct' }] });
```

- One mark shows per cell, but every state keeps styling it and stays in
  `data-au-state`, so CSS and tests can match `[data-au-state~="over"]`.
- `mark` is SVG path data on a 16×16 grid, an `<svg>` string, or a CSS image. It's
  used as a mask: shape comes from alpha, color from `markColor`.
- Paint order: column ground, state ground, hatch, hover / selection / range tint,
  value and mark, underline / meter / flag, column rules, range frame.
- A `cellClass` with its own background can join in: add the class
  `au-cell-ground` and row tints paint over it too.
- `cellMeter: (p) => 0.6` draws a thin bar along the foot of the cell.

## Previewing an edit before it is applied

Pending values show in place of stored ones without touching data. Sort, filter,
aggregation, copy, export, undo and `getState()` keep using stored values.

```ts
onCellEditRequest: async (e) => {               // with readOnlyEdit
  const moved = await server.preview(e.node.id, e.colId, e.newValue);
  api.setPendingValues(moved);                  // [{ rowId, colId, value, from }]
  const { count } = api.getPendingSummary();    // "1 edit, 15 cells move, not applied"
},

// Cancel: api.clearPendingValues();

// Apply (server-side row model): save, refresh, then clear once every new row is in.
await server.apply(moved);
const { status, failures } = await api.refreshServerSideStore();
if (status === 'complete') api.clearPendingValues();
else if (status === 'failed') tell(failures);   // old rows and the preview both stay
// 'superseded': a later refresh took over; let that call clear the preview.
```

To refresh only some groups, make one call per group with different `groupKeys`
and wait for them all with `Promise.all`. Calls that cover the same rows
supersede each other.

- `rowId` is what `getRowId` returns. Rows that aren't loaded or expanded pick
  up their preview when they render.
- `from` is the stored value. It sets the direction; without it the direction is
  `unknown`. Entries where `value` equals `from` aren't counted.
- Each call replaces the whole overlay, and only cells that differ repaint.
- Cells get the states `pending` and `pending-up` / `-down` / `-same` /
  `-unknown`. List them in `cellStates` to set their look and priority. If you
  don't, they rank after your own states.
- `params.pending` reaches formatters, renderers, class rules and tooltips, so a
  tooltip can show "900 → 990" from `p.pending.from` and `p.pending.value`.

## Marking columns: over-line, ground and rule

```ts
{
  field: 'may',
  headerOverline: (p) => periodStatus(p.column.getColId()),  // "actual", "now", …
  columnGround: 'var(--closed-ground)',
  columnRule: { style: 'double' },    // side, style, width, color
}
```

Each can be a callback. Callbacks run again when the displayed columns change, when a
column group opens or closes, and on `api.refreshHeader()`. `p.columnGroups` lists the
groups around the column, outermost first, as `{ groupId, open, first, last }`, so
`(p) => (p.columnGroups[0]?.first ? { style: 'solid' } : null)` draws a line at the start
of each outer group, whichever columns are showing. The leaf header
level grows once by `headerOverlineHeight` (12px) if any displayed column has an
over-line. Rules run from the leaf header to the last row, through pinned rows.

## Status bar

```ts
createGrid(el, {
  cellSelection: true,
  statusBar: {
    aggregates: ['sum', 'avg', 'count'],
    right: reactComponent(Legend),    // element, function, or framework component
  },
});
```

Cells in overlapping ranges count once. `api.getRangeSummary()` returns the same
figures for your own UI. It never loads rows: missing ones are reported in
`unloadedRows` with `partial: true`. Style it with `--au-status-bar-height`,
`-background-color`, `-foreground-color` and `-font-size`.

## Persisting user layout

```ts
// Save. stateUpdated fires once per burst of changes, with the changed parts in e.sources:
api.addEventListener('stateUpdated', () =>
  localStorage.setItem('grid-state', JSON.stringify(api.getState())));
// Restore — either at creation:
createGrid(el, { ...opts, initialState: JSON.parse(saved) });
// or live:
api.applyState(JSON.parse(saved));
```

## React: custom cells and editors

```tsx
import { AuGrid, reactComponent } from '@augrid/react';

const Badge = (p: CellRendererParams<Row>) => <span className="badge">{p.valueFormatted}</span>;

<AuGrid<Row>
  rowData={rows}                       // memoize! identity change = data update
  columnDefs={useMemo(() => [
    { field: 'status', cellRenderer: reactComponent(Badge) },
  ], [])}
/>
```

Memoize `columnDefs`, `defaultColDef`, and callbacks — the wrapper diffs props
by identity and forwards changes to the grid.

## Server-backed scrolling (infinite model)

```ts
createGrid(el, {
  rowModelType: 'infinite',
  cacheBlockSize: 200,
  datasource: {
    getRows: async (p) => {
      const { rows, total } = await server.query({
        offset: p.startRow, limit: p.endRow - p.startRow,
        sort: p.sortModel, filter: p.filterModel,
      });
      p.success({ rowData: rows, lastRow: total });
    },
  },
});
```

Sort and filter changes purge the cache and re-query with the new model —
your server owns ordering and filtering.

`getRows` params: `startRow`/`endRow` are ROW OFFSETS (not block indexes;
`endRow` exclusive, always one `cacheBlockSize` apart), `sortModel` is
`[{ colId, sort: 'asc' | 'desc' }]`, `filterModel` is the same per-column
map as `api.getFilterModel()`. Report the total via `lastRow` when known
(else `-1`: the row count grows until a block comes back short); call `fail()` on
error, and `api.refreshInfiniteCache()` to try again.

### When server data changes underneath the cache

For server-authoritative grids (write-back decompositions, ticking values),
refresh without tearing anything down:

```ts
api.refreshInfiniteCache();                          // refetch every cached block
api.refreshInfiniteCache({ fromRow: 200, toRow: 340 }); // only blocks touching a range
```

Refresh is IN PLACE: current rows stay visible until each block's replacement
arrives, scroll/focus survive, and row selection carries across by `getRowId`.
Use `api.purgeInfiniteCache()` only for "everything changed" resets — it drops
the cache, resets the row count, and reloads from the top (scroll position is
not meaningful across a purge).

## Theming to your design system

```ts
createGrid(el, {
  theme: {
    colorScheme: 'auto',               // follows prefers-color-scheme
    density: 'compact',
    params: {
      accentColor: 'var(--brand-500)', // any CSS value, including your vars
      fontFamily: 'Inter, sans-serif',
      rowHeight: '28px',
    },
  },
});
```

Every visual knob is a `--au-*` custom property; `params` camelCase names map
directly (`accentColor` → `--au-accent-color`). Grids are styled per-instance,
so two grids with different themes coexist.

Row and header height resolve in this order: the `rowHeight` / `headerHeight`
grid option, the theme param, the density, the default. Give the height params
as a number or `px`; the grid positions rows by arithmetic, so it can't use
`rem` or `var()` there and falls back to the density.

## Multiple selection models together

Row selection (checkboxes) and cell ranges are independent and compose:

```ts
{
  rowSelection: { mode: 'multiRow', checkboxes: true, headerCheckbox: true },
  cellSelection: { handle: 'fill' },
}
```

Clipboard prefers cell ranges when present, then selected rows, then the
focused cell.
