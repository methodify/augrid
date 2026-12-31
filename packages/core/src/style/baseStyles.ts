/**
 * Structural CSS — layout-critical rules only. Visual polish lives in
 * themes.ts on top of the --au-* custom properties defined here.
 */
export const BASE_CSS: string = `
.au-root {
  --au-row-height: 32px;
  --au-header-height: 36px;
  --au-spacing: 8px;
  --au-font-size: 13px;
  --au-icon-size: 16px;

  position: relative;
  display: flex;
  flex-direction: row;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  font-size: var(--au-font-size);
  font-family: var(--au-font-family, system-ui, -apple-system, sans-serif);
  color: var(--au-foreground-color, #181d1f);
  background: var(--au-background-color, #fff);
  border: 1px solid var(--au-border-color, #dde2eb);
  border-radius: var(--au-wrapper-border-radius, 8px);
  outline: none;
  user-select: none;
  cursor: default;
}
.au-root *, .au-root *::before, .au-root *::after { box-sizing: border-box; }
.au-main {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  position: relative;
  display: flex;
  flex-direction: column;
}

/* ---------- side bar ---------- */
.au-sidebar-host { flex: none; display: flex; }
.au-sidebar-host.au-sidebar-left { order: -1; }
.au-sidebar {
  display: flex;
  height: 100%;
  border-left: 1px solid var(--au-border-color, #dde2eb);
}
.au-sidebar-left .au-sidebar {
  border-left: none;
  border-right: 1px solid var(--au-border-color, #dde2eb);
  flex-direction: row-reverse;
}
.au-sidebar-buttons {
  flex: none;
  width: 26px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 8px;
  background: var(--au-header-background-color, #f8fafd);
}
.au-sidebar-btn {
  writing-mode: vertical-rl;
  padding: 8px 4px;
  cursor: pointer;
  border-radius: 3px;
  opacity: .75;
  white-space: nowrap;
}
.au-sidebar-btn:hover { opacity: 1; }
.au-sidebar-btn.au-selected {
  opacity: 1;
  color: var(--au-accent-color, #2563eb);
  background: var(--au-row-hover-color, #f1f4f9);
}
.au-sidebar-panel {
  width: 240px;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  border-right: 1px solid var(--au-border-color, #dde2eb);
  border-left: 1px solid var(--au-border-color, #dde2eb);
  font-size: var(--au-font-size, 13px);
}
.au-panel-search {
  margin: 8px;
  padding: 4px 8px;
  font: inherit;
  border: 1px solid var(--au-border-color, #dde2eb);
  border-radius: 4px;
  background: var(--au-background-color, #fff);
  color: inherit;
}
.au-panel-section-title {
  padding: 8px 10px 4px;
  font-weight: 600;
  opacity: .7;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: .04em;
}
.au-panel-col-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  cursor: grab;
}
.au-panel-col-row:hover { background: var(--au-row-hover-color, #f1f4f9); }
.au-panel-col-label { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.au-panel-drop-zone {
  margin: 4px 8px 8px;
  min-height: 34px;
  padding: 4px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-content: flex-start;
  border: 1px dashed var(--au-border-color, #dde2eb);
  border-radius: 4px;
}
.au-panel-drop-zone.au-drag-over { border-color: var(--au-accent-color, #2563eb); background: var(--au-row-hover-color, #f1f4f9); }
.au-panel-zone-empty { opacity: .5; padding: 2px 4px; font-size: 12px; }
.au-panel-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border: 1px solid var(--au-border-color, #dde2eb);
  border-radius: 10px;
  background: var(--au-header-background-color, #f8fafd);
  cursor: grab;
  max-width: 100%;
}
.au-panel-chip-x { cursor: pointer; opacity: .6; padding: 0 2px; }
.au-panel-chip-x:hover { opacity: 1; }
.au-panel-filter-entry { padding: 4px 10px 8px; border-bottom: 1px solid var(--au-border-color, #dde2eb); }
.au-panel-filter-head { display: flex; align-items: center; gap: 6px; padding: 4px 0; font-weight: 600; }
.au-panel-filter-active { width: 7px; height: 7px; border-radius: 50%; background: var(--au-accent-color, #2563eb); }
.au-panel-filter-clear { margin-left: auto; cursor: pointer; opacity: .6; }
.au-panel-filter-clear:hover { opacity: 1; }
.au-panel-filter-body .au-floating-filter-input,
.au-panel-filter-body input, .au-panel-filter-body button {
  width: 100%;
  font: inherit;
}

/* ---------- header ---------- */
.au-header {
  display: flex;
  flex: none;
  overflow: hidden;
  background: var(--au-header-background-color, #f8f8f8);
  border-bottom: 1px solid var(--au-border-color, #dde2eb);
}
.au-header-left, .au-header-right { flex: none; position: relative; overflow: hidden; }
.au-header-center-vp { flex: 1 1 auto; overflow: hidden; position: relative; }
.au-header-center { position: relative; height: 100%; will-change: transform; }
.au-header-cell {
  position: absolute;
  top: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 var(--au-cell-padding-right, var(--au-cell-horizontal-padding, 12px)) 0 var(--au-cell-padding-left, var(--au-cell-horizontal-padding, 12px));
  font-weight: var(--au-header-font-weight, 600);
  color: var(--au-header-foreground-color, inherit);
  overflow: hidden;
  white-space: nowrap;
}
.au-header-stack { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; justify-content: center; }
.au-header-stack > .au-header-cell-label { flex: 0 0 auto; }
.au-header-overline {
  flex: none;
  font-size: var(--au-header-overline-font-size, 10px);
  font-weight: var(--au-header-overline-font-weight, 400);
  color: var(--au-header-overline-color, inherit);
  line-height: 1.2;
}
.au-header-cell.au-cell-number .au-header-stack { align-items: flex-end; }
.au-header-stack > .au-header-cell-label { max-width: 100%; }
.au-header-cell-label { flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; display: flex; align-items: center; gap: 4px; min-width: 0; }
.au-header-cell-text { overflow: hidden; text-overflow: ellipsis; }
.au-header-cell.au-sortable { cursor: pointer; }
.au-header-group-cell { justify-content: center; }
.au-header-group-cell[data-au-col-group] { cursor: pointer; }
.au-header-group-toggle { flex: none; font-size: 1.25em; line-height: 1; opacity: .6; }
.au-header-group-cell[data-au-col-group]:hover .au-header-group-toggle { opacity: 1; }
.au-sort-indicator { flex: none; display: inline-flex; align-items: center; opacity: .85; }
.au-sort-indicator:empty { display: none; }
.au-sort-order { font-size: 10px; opacity: .6; margin-left: 1px; }
.au-header-resize {
  position: absolute;
  right: -4px;
  top: 0;
  width: 8px;
  height: 100%;
  cursor: col-resize;
  z-index: 2;
}
.au-floating {
  display: flex;
  flex: none;
  overflow: hidden;
  border-bottom: 1px solid var(--au-border-color, #dde2eb);
  background: var(--au-header-background-color, #f8f8f8);
}
.au-floating-left, .au-floating-right { flex: none; position: relative; overflow: hidden; }
.au-floating-center-vp { flex: 1 1 auto; overflow: hidden; position: relative; }
.au-floating-center { position: relative; height: 100%; will-change: transform; }
.au-floating-cell {
  position: absolute; top: 0; height: 100%;
  display: flex; align-items: center;
  padding: 0 4px;
}
.au-floating-cell input, .au-floating-cell select {
  width: 100%;
  height: calc(100% - 10px);
  font: inherit;
  padding: 0 6px;
  border: 1px solid var(--au-input-border-color, #babfc7);
  border-radius: var(--au-input-border-radius, 4px);
  background: var(--au-input-background-color, #fff);
  color: inherit;
  outline: none;
  min-width: 0;
}

/* ---------- body ---------- */
.au-body { flex: 1 1 auto; display: flex; min-height: 0; position: relative; }
.au-body-left, .au-body-right { flex: none; position: relative; overflow: hidden; z-index: 1; }
.au-body-left {
  box-shadow: 1px 0 0 var(--au-pinned-column-border-color, transparent),
    var(--au-pinned-left-shadow, 2px 0 4px -2px rgba(0,0,0,.12));
}
.au-body-right {
  box-shadow: -1px 0 0 var(--au-pinned-column-border-color, transparent),
    var(--au-pinned-right-shadow, -2px 0 4px -2px rgba(0,0,0,.12));
}
/* The same edge, continued through header, floating filters and pinned rows. */
.au-header-left, .au-floating-left, .au-pinned-row-left { z-index: 1; box-shadow: 1px 0 0 var(--au-pinned-column-border-color, transparent); }
.au-header-right, .au-floating-right, .au-pinned-row-right { z-index: 1; box-shadow: -1px 0 0 var(--au-pinned-column-border-color, transparent); }
.au-pinned-container { position: absolute; top: 0; left: 0; right: 0; will-change: transform; }
.au-body-center-vp { flex: 1 1 auto; overflow: auto; position: relative; min-width: 0; }
/* Isolated: rows with a rowSpan cell carry a z-index. */
.au-center-spacer { position: relative; isolation: isolate; }
.au-fullwidth-wrap {
  position: absolute; inset: 0; overflow: hidden;
  pointer-events: none; z-index: 2;
}
.au-fullwidth-container {
  position: absolute; top: 0; left: 0; right: 0;
  pointer-events: none; will-change: transform;
}
.au-fullwidth-container .au-row { pointer-events: auto; }
.au-fullwidth-cell { left: 0; width: 100%; }
/* Framework component mount wrapper (one per mount; removed as a node). */
.au-fw-mount { display: contents; }

/* ---------- rows / cells ---------- */
.au-row {
  position: absolute;
  left: 0;
  display: block;
  width: 100%;
  border-bottom: 1px solid var(--au-row-border-color, #eff1f6);
  font-weight: var(--au-cell-font-weight, inherit);
  background: var(--au-background-color, #fff);
  contain: layout paint;
}
.au-row.au-row-odd { background: var(--au-odd-row-background-color, var(--au-background-color, #fff)); }
.au-row.au-row-group { background: var(--au-group-row-background-color, var(--au-background-color, #fff)); }
.au-row.au-row-group.au-row-odd {
  background: var(--au-group-row-background-color, var(--au-odd-row-background-color, var(--au-background-color, #fff)));
}
.au-row.au-row-hover, .au-row.au-row-group.au-row-hover {
  background: var(--au-row-hover-color, #f1f4f9);
  --au-i-row-tint: var(--au-row-hover-tint, rgba(24, 29, 31, .05));
}
.au-row.au-row-selected, .au-row.au-row-group.au-row-selected {
  background: var(--au-selected-row-background-color, #e7f0fe);
  --au-i-row-tint: var(--au-selected-row-tint, rgba(37, 99, 235, .12));
}
.au-row.au-row-group { font-weight: var(--au-group-row-font-weight, 500); }
.au-row.au-row-footer { font-weight: 600; background: var(--au-footer-row-background-color, #f8f8f8); }
.au-cell {
  position: absolute;
  top: 0;
  height: 100%;
  display: flex;
  align-items: center;
  padding: 0 var(--au-cell-padding-right, var(--au-cell-horizontal-padding, 12px)) 0 var(--au-cell-padding-left, var(--au-cell-horizontal-padding, 12px));
  overflow: hidden;
  white-space: nowrap;
}
/* Mark gutter: headers and cells reserve the same space, so figures line up
   whether or not a cell has a mark. The grid's own columns don't need it. */
.au-cell:not([data-au-col^="au-"]),
.au-header-cell:not(.au-header-group-cell):not([data-au-header-col^="au-"]) {
  padding-left: calc(var(--au-cell-mark-gap, var(--au-cell-padding-left, var(--au-cell-horizontal-padding, 12px))) + var(--au-cell-mark-gutter, 0px));
}
.au-cell-value { overflow: hidden; text-overflow: ellipsis; flex: 1 1 auto; min-width: 0; }
.au-cell-link { color: var(--au-link-color, var(--au-accent-color, #2563eb)); text-decoration: underline; text-underline-offset: 2px; }
.au-cell.au-cell-number, .au-header-cell.au-cell-number .au-header-cell-label { justify-content: flex-end; }
/* The value span flex-grows to fill the cell, so container justify-content
   alone can't right-align numbers — the text inside must align too. Same for
   inline editor inputs, so numbers don't jump left while editing. */
.au-cell.au-cell-number .au-cell-value { text-align: right; }
.au-cell.au-cell-number .au-editor-input { text-align: right; }
.au-cell.au-cell-wrap { white-space: normal; align-items: flex-start; padding-top: 4px; padding-bottom: 4px; }
.au-cell-focus {
  outline: none;
  box-shadow: inset 0 0 0 var(--au-focus-border-width, 2px) var(--au-focus-border-color, #2563eb);
  z-index: 1;
}
.au-cell.au-cell-inline-editing:not([data-au-col^="au-"]) { padding: 0; }
.au-cell-inline-editing { padding: 0; overflow: visible; z-index: 3; }
.au-cell-inline-editing > input, .au-cell-inline-editing > select, .au-cell-inline-editing > textarea {
  width: 100%; height: 100%; font: inherit;
  padding: 0 var(--au-cell-padding-right, var(--au-cell-horizontal-padding, 12px)) 0 var(--au-cell-padding-left, var(--au-cell-horizontal-padding, 12px));
  border: 2px solid var(--au-focus-border-color, #2563eb);
  background: var(--au-input-background-color, #fff);
  color: inherit;
  outline: none;
}
.au-cell-flash { animation: au-flash var(--au-cell-flash-duration, .7s) ease-out; }
@keyframes au-flash {
  0% { background-color: var(--au-value-change-flash-color, #fde68a); }
}

/* ---------- cell paint order ----------
   column ground, state ground / hatch  : the cell's own background
   row + range tint                     : ::before, z-index -1 (needs isolation)
   value and mark                       : content
   underline, meter, corner flag        : ::after
   column rules, then range frames      : .au-overlay-layer, above all rows */
.au-cell-ground, .au-range-selected { isolation: isolate; }
.au-column-ground { background-color: var(--au-i-column-ground); }
.au-state-fill {
  background-image:
    var(--au-i-hatch, linear-gradient(transparent, transparent)),
    linear-gradient(var(--au-i-ground, transparent), var(--au-i-ground, transparent));
}
.au-state-fg { color: var(--au-i-fg); }
.au-state-weight { font-weight: var(--au-i-weight); }
.au-cell-ground::before, .au-range-selected::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background:
    linear-gradient(var(--au-i-range-tint, transparent), var(--au-i-range-tint, transparent)),
    linear-gradient(var(--au-i-cell-tint, transparent), var(--au-i-cell-tint, transparent));
}
/* Cells without a ground of their own already show the row's color. */
.au-cell-ground { --au-i-cell-tint: var(--au-i-row-tint, transparent); }
.au-range-selected { --au-i-range-tint: var(--au-range-selection-background-color, rgba(37,99,235,.12)); }
/* The underline and meter stand clear of a line along the cell's bottom edge. */
.au-cell-focus { --au-i-foot: var(--au-focus-border-width, 2px); }
.au-range-bottom { --au-i-foot: var(--au-range-selection-border-width, 2px); }
.au-cell-focus.au-range-bottom { --au-i-foot: max(var(--au-focus-border-width, 2px), var(--au-range-selection-border-width, 2px)); }
.au-cell-decor::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(var(--au-cell-meter-color, var(--au-accent-color, #2563eb)) 0 0)
      left bottom var(--au-i-foot, 0px) / var(--au-i-meter, 0%) var(--au-cell-meter-height, 2px) no-repeat,
    linear-gradient(90deg, var(--au-i-underline, transparent) var(--au-i-underline-on, 100%), transparent 0)
      left bottom var(--au-i-foot, 0px) / var(--au-i-underline-period, 100%) var(--au-i-underline-width, var(--au-cell-underline-width, 2px)) repeat-x,
    linear-gradient(to top right, transparent 50%, var(--au-i-flag, transparent) 50%)
      right top / var(--au-cell-flag-size, 6px) var(--au-cell-flag-size, 6px) no-repeat;
}
.au-cell-mark {
  position: absolute;
  top: 0;
  bottom: 0;
  left: var(--au-cell-mark-inset, 4px);
  width: var(--au-cell-mark-gutter, 0px);
  background: var(--au-i-mark-color, var(--au-cell-mark-color, currentColor));
  -webkit-mask: var(--au-i-mark) center / var(--au-cell-mark-size, 10px) var(--au-cell-mark-size, 10px) no-repeat;
  mask: var(--au-i-mark) center / var(--au-cell-mark-size, 10px) var(--au-cell-mark-size, 10px) no-repeat;
  pointer-events: none;
}

/* ---------- overlays ---------- */
.au-overlay-layer { position: absolute; left: 0; top: 0; width: 0; height: 0; z-index: 2000000000; pointer-events: none; }
.au-range-frame {
  position: absolute;
  z-index: 1;
  border: 0 solid var(--au-range-selection-border-color, #2563eb);
}
.au-frame-top { border-top-width: var(--au-range-selection-border-width, 2px); }
.au-frame-right { border-right-width: var(--au-range-selection-border-width, 2px); }
.au-frame-bottom { border-bottom-width: var(--au-range-selection-border-width, 2px); }
.au-frame-left { border-left-width: var(--au-range-selection-border-width, 2px); }
.au-column-rule { position: absolute; border-left: var(--au-i-rule); pointer-events: none; }
.au-rule-band { flex: none; position: relative; height: 0; z-index: 3; pointer-events: none; }
.au-rule-strip { position: absolute; left: 0; right: 0; display: flex; }
.au-rule-side { flex: none; position: relative; overflow: hidden; }
.au-rule-center-vp { flex: 1 1 auto; position: relative; overflow: hidden; }
.au-rule-center { position: absolute; left: 0; top: 0; height: 100%; will-change: transform; }
.au-fill-handle {
  position: absolute;
  /* Inside the frame's corner, so the last row and column don't clip it. */
  right: calc(-1 * var(--au-range-selection-border-width, 2px));
  bottom: calc(-1 * var(--au-range-selection-border-width, 2px));
  pointer-events: auto;
  width: 7px;
  height: 7px;
  background: var(--au-range-selection-border-color, #2563eb);
  border: 1px solid var(--au-background-color, #fff);
  cursor: crosshair;
  z-index: 4;
}

/* group cell */
.au-group-cell { display: flex; align-items: center; gap: 6px; overflow: hidden; min-width: 0; }
.au-group-expand {
  flex: none;
  width: var(--au-icon-size, 16px);
  height: var(--au-icon-size, 16px);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: transform .15s ease;
  opacity: .7;
}
.au-group-expand.au-expanded { transform: rotate(90deg); }
.au-group-expand.au-hidden { visibility: hidden; cursor: default; }
.au-master-expand { margin-right: 4px; cursor: pointer; }
.au-cell-span:not(.au-cell-ground) { background-color: var(--au-background-color, #fff); }
.au-cell-span {
  z-index: 2;
  border-bottom: 1px solid var(--au-border-color, #e3e6eb);
  align-items: flex-start; padding-top: 6px;
}
.au-row-drag { flex: none; cursor: grab; margin-right: 6px; opacity: .55; user-select: none; }
.au-row-drag:hover { opacity: 1; }
.au-row-drop-indicator {
  position: absolute; left: 0; right: 0; height: 0;
  border-top: 2px solid var(--au-accent-color, #2563eb);
  z-index: 30; pointer-events: none;
}
.au-fullwidth-row.au-detail-row {
  background: var(--au-detail-background-color, var(--au-header-background-color, #f7f8fa));
  border-bottom: 1px solid var(--au-border-color, #e3e6eb);
  overflow: auto;
}
.au-group-key { overflow: hidden; text-overflow: ellipsis; }
.au-group-count { opacity: .55; font-weight: 400; }

/* checkbox */
.au-checkbox {
  width: 15px; height: 15px;
  accent-color: var(--au-accent-color, #2563eb);
  cursor: pointer;
  margin: 0;
}

/* pinned rows */
.au-pinned-top, .au-pinned-bottom {
  display: flex; flex: none; overflow: hidden; position: relative;
  background: var(--au-background-color, #fff);
}
.au-pinned-top { border-bottom: 2px solid var(--au-border-color, #dde2eb); }
.au-pinned-bottom { border-top: 2px solid var(--au-border-color, #dde2eb); }
.au-pinned-row-left, .au-pinned-row-right { flex: none; position: relative; overflow: hidden; }
.au-pinned-row-center-vp { flex: 1 1 auto; overflow: hidden; position: relative; }
.au-pinned-row-center { position: relative; height: 100%; will-change: transform; }

/* overlay */
.au-overlay {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  background: var(--au-overlay-background-color, rgba(255,255,255,.66));
  z-index: 10;
  pointer-events: none;
}
.au-overlay[hidden] { display: none; }
.au-overlay-panel {
  pointer-events: auto;
  padding: 8px 16px;
  border-radius: 6px;
  background: var(--au-background-color, #fff);
  border: 1px solid var(--au-border-color, #dde2eb);
  box-shadow: 0 4px 16px rgba(0,0,0,.08);
}
.au-loading-spinner {
  width: 18px; height: 18px;
  border: 2px solid var(--au-border-color, #dde2eb);
  border-top-color: var(--au-accent-color, #2563eb);
  border-radius: 50%;
  display: inline-block;
  vertical-align: -4px;
  margin-right: 8px;
  animation: au-spin .8s linear infinite;
}
@keyframes au-spin { to { transform: rotate(360deg); } }

/* paging panel */
.au-paging {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding: 6px 12px;
  border-top: 1px solid var(--au-border-color, #dde2eb);
  background: var(--au-header-background-color, #f8f8f8);
}
.au-paging button {
  font: inherit;
  padding: 2px 8px;
  border: 1px solid var(--au-border-color, #dde2eb);
  border-radius: 4px;
  background: var(--au-background-color, #fff);
  color: inherit;
  cursor: pointer;
}
.au-paging button:disabled { opacity: .4; cursor: default; }
.au-paging select { font: inherit; }

/* status bar */
.au-status-bar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 16px;
  height: var(--au-status-bar-height, 22px);
  padding: 0 var(--au-cell-horizontal-padding, 12px);
  overflow: hidden;
  white-space: nowrap;
  font-size: var(--au-status-bar-font-size, 11px);
  color: var(--au-status-bar-foreground-color, inherit);
  background: var(--au-status-bar-background-color, var(--au-header-background-color, #f8f8f8));
  border-top: 1px solid var(--au-border-color, #dde2eb);
}
.au-status-slot { flex: none; display: flex; align-items: center; }
.au-status-slot:empty { display: none; }
.au-status-summary { flex: 1 1 auto; min-width: 0; overflow: hidden; display: flex; gap: 16px; font-variant-numeric: tabular-nums; }
.au-status-selection { overflow: hidden; text-overflow: ellipsis; }
.au-status-label { opacity: .65; margin-right: 4px; }
.au-status-partial { font-style: italic; opacity: .8; }

/* editor popup */
.au-editor-popup {
  position: absolute;
  z-index: 20;
  background: var(--au-background-color, #fff);
  border: 1px solid var(--au-border-color, #dde2eb);
  border-radius: 4px;
  box-shadow: 0 6px 24px rgba(0,0,0,.14);
}
/* why validateEdit keeps an editor open */
.au-editor-message {
  position: absolute;
  z-index: 21;
  max-width: min(320px, 100%);
  padding: 5px 9px;
  border-radius: 0 0 4px 4px;
  font-size: 12px;
  line-height: 1.4;
  white-space: pre-line;
  pointer-events: none;
}
.au-editor-message-stop {
  background: var(--au-editor-error-background-color, #b42318);
  color: var(--au-editor-error-foreground-color, #fff);
}
.au-editor-message-warn {
  background: var(--au-editor-warning-background-color, #fbe3a6);
  color: var(--au-editor-warning-foreground-color, #4a3200);
}
.au-cell-inline-editing > .au-editor-stop, .au-editor-stop .au-editor-popup, .au-editor-stop .au-range-frame { border-color: var(--au-editor-error-background-color, #b42318); }
.au-cell-inline-editing > .au-editor-warn, .au-editor-warn .au-editor-popup, .au-editor-warn .au-range-frame { border-color: var(--au-editor-warning-border-color, #c98a00); }

/* in-cell sparklines */
.au-sparkline-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
}
.au-sparkline-cell.au-sparkline-value-right { flex-direction: row-reverse; }
.au-sparkline-value {
  flex: none;
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
.au-sparkline {
  display: block;
  flex: 1 1 auto;
  min-width: 0;
  overflow: visible;
  pointer-events: none; /* the cell owns click/selection, not the mark */
}
/* bullet: qualitative bands, palest outermost */
.au-sparkline-band { fill: var(--au-sparkline-band-color, rgba(120, 130, 150, .13)); }
.au-sparkline-band-1 { fill: var(--au-sparkline-band-color, rgba(120, 130, 150, .2)); }
.au-sparkline-band-2 { fill: var(--au-sparkline-band-color, rgba(120, 130, 150, .28)); }
/* Target tick follows the text color so it stays legible in dark themes. */
.au-sparkline-target { fill: var(--au-sparkline-target-color, var(--au-foreground-color, #181d1f)); }
.au-sparkline-marker {
  fill: var(--au-sparkline-marker-color, var(--au-accent-color, #2563eb));
  stroke: var(--au-background-color, #fff);
  stroke-width: .75;
}
.au-sparkline-marker-min { fill: var(--au-sparkline-min-color, #dc2626); }
.au-sparkline-marker-max { fill: var(--au-sparkline-max-color, #16a34a); }
.au-sparkline-reference {
  stroke: var(--au-sparkline-reference-color, rgba(120, 130, 150, .55));
  stroke-width: 1;
  stroke-dasharray: 2 2;
}

/* loading-row skeleton (infinite / server-side blocks in flight) */
.au-cell-loading .au-skeleton {
  display: inline-block;
  width: 60%;
  max-width: 120px;
  height: 10px;
  border-radius: 5px;
  background: linear-gradient(90deg,
    var(--au-skeleton-color, rgba(140, 150, 170, .16)) 25%,
    var(--au-skeleton-highlight-color, rgba(140, 150, 170, .32)) 50%,
    var(--au-skeleton-color, rgba(140, 150, 170, .16)) 75%);
  background-size: 200% 100%;
  animation: au-shimmer 1.2s ease-in-out infinite;
}
@keyframes au-shimmer {
  from { background-position: 200% 0; }
  to { background-position: -200% 0; }
}
@media (prefers-reduced-motion: reduce) {
  .au-cell-loading .au-skeleton { animation: none; }
}

/* find-in-grid highlight */
.au-cell.au-find-match { background-color: var(--au-find-match-color, rgba(250, 204, 21, .3)); }
.au-cell.au-find-match.au-find-active {
  background-color: var(--au-find-active-color, rgba(249, 115, 22, .45));
  outline: 2px solid var(--au-accent-color, #2563eb);
  outline-offset: -2px;
}

/* header column-menu button */
.au-header-menu-btn {
  flex: none;
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: 2px;
  border-radius: 3px;
  cursor: pointer;
  opacity: 0;
  transition: opacity .12s;
}
.au-header-cell:hover .au-header-menu-btn,
.au-header-cell:focus-within .au-header-menu-btn,
.au-header-menu-btn:focus { opacity: .75; }
.au-header-menu-btn:hover { background: var(--au-row-hover-color, #f1f4f9); opacity: 1; }

/* context menu */
.au-menu {
  position: absolute;
  z-index: 30;
  min-width: 180px;
  padding: 4px;
  background: var(--au-background-color, #fff);
  border: 1px solid var(--au-border-color, #dde2eb);
  border-radius: 6px;
  box-shadow: 0 6px 24px rgba(0,0,0,.14);
  font-size: var(--au-font-size, 13px);
  user-select: none;
  outline: none;
}
.au-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 4px;
  cursor: pointer;
  outline: none;
  white-space: nowrap;
}
.au-menu-item:hover, .au-menu-item:focus { background: var(--au-row-hover-color, #f1f4f9); }
.au-menu-item[aria-disabled="true"] { opacity: .45; cursor: default; }
.au-menu-item[aria-disabled="true"]:hover { background: none; }
.au-menu-icon { flex: none; width: 16px; text-align: center; }
.au-menu-name { flex: 1 1 auto; }
.au-menu-shortcut { flex: none; opacity: .55; font-size: 11px; }
.au-menu-arrow { flex: none; opacity: .6; }
.au-menu-sep { height: 1px; margin: 4px 2px; background: var(--au-border-color, #dde2eb); }

/* column drag ghost & drop indicator */
.au-drag-ghost {
  position: fixed;
  z-index: 1000;
  pointer-events: none;
  padding: 4px 10px;
  border-radius: 4px;
  color: var(--au-foreground-color, inherit);
  background: var(--au-background-color, #fff);
  border: 1px solid var(--au-border-color, #dde2eb);
  box-shadow: 0 4px 12px rgba(0,0,0,.18);
  font-size: var(--au-font-size, 13px);
  opacity: .9;
}
.au-drop-indicator {
  position: absolute;
  top: 0;
  width: 2px;
  background: var(--au-accent-color, #2563eb);
  z-index: 5;
  pointer-events: none;
}

/* tooltip */
.au-tooltip {
  position: fixed;
  z-index: 1001;
  max-width: 320px;
  padding: 6px 10px;
  border-radius: 4px;
  background: var(--au-tooltip-background-color, #23272e);
  color: var(--au-tooltip-foreground-color, #fff);
  font-size: 12px;
  pointer-events: none;
  white-space: pre-wrap;
}
`;
