import type { GridContext, IClipboardService } from '../context.js';
import type { CellRange } from '../types/base.js';
import type { Column } from '../columns/column.js';
import { loadedRow } from '../rows/rowModel.js';
import type { RowNode } from '../rows/rowNode.js';
import { seriesText, toIsoDay } from '../utils/general.js';

/**
 * Clipboard: TSV serialization of ranges / selected rows / focused cell,
 * paste routed through the editing commit funnel. Uses the async Clipboard
 * API when available, with a textarea/execCommand fallback and an internal
 * buffer (lastCopied) as the paste fallback.
 */
export class ClipboardService<TData = unknown> implements IClipboardService<TData> {
  private ctx: GridContext<TData>;
  /** Internal buffer: last copied text, used when clipboard read is unavailable. */
  private lastCopied: string | null = null;

  constructor(ctx: GridContext<TData>) {
    this.ctx = ctx;
  }

  /* ------------------------------------------------------------------ copy */

  getCopyText(includeHeaders?: boolean): string {
    return this.collect(includeHeaders).text;
  }

  /** Text to copy. Rows that haven't loaded are blank lines, so the others keep their place. */
  private collect(includeHeaders?: boolean): { text: string; unloadedRows: number } {
    const withHeaders =
      includeHeaders ?? this.ctx.options.get('copyHeadersToClipboard') === true;
    const delimiter = this.ctx.options.get('clipboardDelimiter') ?? '\t';
    const rows: string[] = [];
    const { rowModel } = this.ctx;
    const rowCount = rowModel.getRowCount();
    let unloadedRows = 0;
    const blank = (cols: number): string => {
      unloadedRows++;
      return delimiter.repeat(cols - 1);
    };

    const ranges = this.ctx.range ? this.ctx.range.getCellRanges() : [];
    if (this.ctx.range && ranges.length > 0) {
      const use = this.rangesToUse(ranges);
      const firstCols = this.columnsForColIds(use[0].colIds);
      if (withHeaders) rows.push(this.headerRow(firstCols, delimiter));
      for (const range of use) {
        const cols = this.columnsForColIds(range.colIds);
        const r0 = Math.min(range.startRowIndex, range.endRowIndex);
        const r1 = Math.max(range.startRowIndex, range.endRowIndex);
        for (let r = r0; r <= r1; r++) {
          const node = loadedRow(rowModel, r);
          if (node?.detail || r < 0 || r >= rowCount) continue;
          rows.push(node ? this.rowText(node, cols, delimiter) : blank(cols.length));
        }
      }
      return { text: rows.join('\n'), unloadedRows };
    }

    const cell = this.ctx.focus.getFocusedCell();
    // A focused pinned row (from its context menu) is not part of the selection.
    const selected = cell?.rowPinned ? [] : this.ctx.selection.getSelectedNodes();
    if (selected.length > 0) {
      const cols = this.displayedDataColumns();
      if (withHeaders) rows.push(this.headerRow(cols, delimiter));
      for (const node of this.inDisplayOrder(selected)) {
        rows.push(this.rowText(node, cols, delimiter));
      }
      return { text: rows.join('\n'), unloadedRows };
    }

    if (cell) {
      const node = cell.rowPinned
        ? (this.ctx.api.getPinnedRow(cell.rowPinned, cell.rowIndex) as RowNode<TData> | undefined)
        : loadedRow(rowModel, cell.rowIndex);
      const column = this.ctx.columnModel.getColumn(cell.colId);
      if (column && (node || (!cell.rowPinned && cell.rowIndex < rowCount))) {
        if (withHeaders) rows.push(this.headerRow([column], delimiter));
        rows.push(node ? this.rowText(node, [column], delimiter) : blank(1));
      }
      return { text: rows.join('\n'), unloadedRows };
    }
    return { text: '', unloadedRows };
  }

  copy(includeHeaders?: boolean): void {
    const { text, unloadedRows } = this.collect(includeHeaders);
    this.lastCopied = text;
    this.writeToClipboard(text);
    if (unloadedRows > 0) {
      this.ctx.events.dispatch({
        type: 'copyIncomplete',
        api: this.ctx.api,
        context: this.ctx.options.get('context'),
        unloadedRows,
      });
    }
  }

  /* ------------------------------------------------------------------- cut */

  cut(): void {
    this.copy();
    this.ctx.editing.batch(() => this.clearCopied());
    this.ctx.scheduleRender();
  }

  private clearCopied(): void {
    const ranges = this.ctx.range ? this.ctx.range.getCellRanges() : [];
    if (this.ctx.range && ranges.length > 0) {
      for (const range of this.rangesToUse(ranges)) {
        const r0 = Math.min(range.startRowIndex, range.endRowIndex);
        const r1 = Math.max(range.startRowIndex, range.endRowIndex);
        for (let r = r0; r <= r1; r++) {
          const node = loadedRow(this.ctx.rowModel, r);
          if (!node) continue;
          for (const colId of range.colIds) {
            this.ctx.editing.commitValue(node, colId, null, 'cut');
          }
        }
      }
    } else if (!this.ctx.focus.getFocusedCell()?.rowPinned) {
      // Pinned rows are not editable: cutting one only copies.
      const selected = this.ctx.selection.getSelectedNodes();
      if (selected.length > 0) {
        const cols = this.displayedDataColumns().filter((c) => c.isEditable());
        for (const node of this.inDisplayOrder(selected)) {
          for (const col of cols) {
            this.ctx.editing.commitValue(node, col.colId, null, 'cut');
          }
        }
      } else {
        const cell = this.ctx.focus.getFocusedCell();
        if (cell) {
          const node = loadedRow(this.ctx.rowModel, cell.rowIndex);
          if (node) this.ctx.editing.commitValue(node, cell.colId, null, 'cut');
        }
      }
    }
  }

  /* ------------------------------------------------------------------ paste */

  paste(): void {
    void this.pasteAsync();
  }

  /** Async worker behind paste(); exposed for tests to await. */
  async pasteAsync(): Promise<void> {
    if (this.ctx.options.is('suppressClipboardPaste')) return;
    const text = await this.readFromClipboard();
    if (text == null || text === '' || this.ctx.destroyed) return;

    // The events bracket the paste even when it ends early or a callback throws.
    this.dispatchPasteEvent('pasteStart');
    try {
      this.ctx.editing.batch(() => this.applyPaste(text));
    } finally {
      this.dispatchPasteEvent('pasteEnd');
    }
    this.ctx.scheduleRender();
  }

  private applyPaste(text: string): void {
    const delimiter = this.ctx.options.get('clipboardDelimiter') ?? '\t';
    const matrix = parseMatrix(text, delimiter);
    if (matrix.length === 0) return;

    // Anchor: latest range top-left, else focused cell.
    const ranges = this.ctx.range ? this.ctx.range.getCellRanges() : [];
    const latest = ranges.length > 0 ? ranges[ranges.length - 1] : null;
    let anchorRow: number;
    let anchorColId: string;
    if (latest) {
      anchorRow = Math.min(latest.startRowIndex, latest.endRowIndex);
      anchorColId = latest.colIds[0];
    } else {
      const cell = this.ctx.focus.getFocusedCell();
      if (!cell || cell.rowPinned) return; // no anchor, or not editable → abort
      anchorRow = cell.rowIndex;
      anchorColId = cell.colId;
    }

    const displayed = this.displayedDataColumns();
    const anchorColIdx = displayed.findIndex((c) => c.colId === anchorColId);
    if (anchorColIdx < 0) return;

    const processFrom = this.ctx.options.get('processCellFromClipboard');
    const commit = (node: RowNode<TData>, colId: string, cellText: string): void => {
      if (processFrom) {
        const value = processFrom({ value: cellText, node, colId });
        this.ctx.editing.commitValue(node, colId, value, 'paste', false);
      } else {
        this.ctx.editing.commitValue(node, colId, cellText, 'paste', true);
      }
    };

    const rowCount = this.ctx.rowModel.getRowCount();
    const singleCell = matrix.length === 1 && matrix[0].length === 1;
    const latestIsMulti =
      latest !== null &&
      (latest.startRowIndex !== latest.endRowIndex || latest.colIds.length > 1);

    if (singleCell && latest && latestIsMulti) {
      // Fill every cell of the active range with the single value.
      const value = matrix[0][0];
      const r0 = Math.min(latest.startRowIndex, latest.endRowIndex);
      const r1 = Math.max(latest.startRowIndex, latest.endRowIndex);
      for (let r = r0; r <= r1; r++) {
        const node = loadedRow(this.ctx.rowModel, r);
        if (!node) continue;
        for (const colId of latest.colIds) commit(node, colId, value);
      }
    } else {
      // Tile the matrix from the anchor.
      let maxCols = 0;
      let targetRow = anchorRow - 1;
      for (const line of matrix) {
        // An open detail panel takes no line; copying leaves it out as well.
        while (++targetRow < rowCount && loadedRow(this.ctx.rowModel, targetRow)?.detail);
        if (targetRow >= rowCount) break;
        const node = loadedRow(this.ctx.rowModel, targetRow);
        if (!node) continue;
        if (line.length > maxCols) maxCols = line.length;
        for (let c = 0; c < line.length; c++) {
          const col = displayed[anchorColIdx + c];
          if (!col) break; // past the last displayed column
          commit(node, col.colId, line[c]);
        }
      }
      // Set range to the pasted extent.
      if (this.ctx.range) {
        const endRow = Math.min(targetRow, rowCount - 1);
        const colIds = displayed
          .slice(anchorColIdx, anchorColIdx + Math.max(maxCols, 1))
          .map((c) => c.colId);
        if (endRow >= anchorRow && colIds.length > 0) {
          this.ctx.range.clearCellSelection();
          this.ctx.range.addCellRange({
            startRowIndex: anchorRow,
            endRowIndex: endRow,
            colIds,
          });
        }
      }
    }

  }

  destroy(): void {
    this.lastCopied = null;
  }

  /* ---------------------------------------------------------------- helpers */

  /** Multiple ranges stack vertically only when column counts match; else latest wins. */
  private rangesToUse(ranges: CellRange[]): CellRange[] {
    if (ranges.length <= 1) return ranges;
    const width = ranges[0].colIds.length;
    const same = ranges.every((r) => r.colIds.length === width);
    return same ? ranges : [ranges[ranges.length - 1]];
  }

  private columnsForColIds(colIds: string[]): Column<TData>[] {
    const out: Column<TData>[] = [];
    for (const id of colIds) {
      const c = this.ctx.columnModel.getColumn(id);
      if (c) out.push(c);
    }
    return out;
  }

  /** Displayed columns excluding the synthetic selection checkbox column. */
  private displayedDataColumns(): Column<TData>[] {
    return this.ctx.columnModel
      .getDisplayedColumns()
      .filter((c) => c.colId !== 'au-selection-col');
  }

  /** Sort by rowIndex; nodes without a display index keep their set order. */
  private inDisplayOrder(nodes: RowNode<TData>[]): RowNode<TData>[] {
    return [...nodes].sort((a, b) =>
      a.rowIndex >= 0 && b.rowIndex >= 0 ? a.rowIndex - b.rowIndex : 0,
    );
  }

  private headerRow(cols: Column<TData>[], delimiter: string): string {
    return cols.map((c) => quoteField(c.getHeaderName(), delimiter)).join(delimiter);
  }

  private rowText(node: RowNode<TData>, cols: Column<TData>[], delimiter: string): string {
    const parts: string[] = [];
    for (const col of cols) parts.push(quoteField(this.cellText(node, col), delimiter));
    return parts.join(delimiter);
  }

  private cellText(node: RowNode<TData>, col: Column<TData>): string {
    const raw = this.ctx.values.getValue(node, col);
    const processFor = this.ctx.options.get('processCellForClipboard');
    const value = processFor ? processFor({ value: raw, node, colId: col.colId }) : raw;
    return stringify(value);
  }

  private dispatchPasteEvent(type: 'pasteStart' | 'pasteEnd'): void {
    this.ctx.events.dispatch({
      type,
      api: this.ctx.api,
      context: this.ctx.options.get('context'),
      source: 'clipboard',
    });
  }

  private writeToClipboard(text: string): void {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav?.clipboard?.writeText) {
      nav.clipboard.writeText(text).catch(() => this.execCommandCopy(text));
    } else {
      this.execCommandCopy(text);
    }
  }

  private execCommandCopy(text: string): void {
    if (typeof document === 'undefined') return;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    (this.ctx.rootEl ?? document.body).appendChild(ta);
    try {
      ta.select();
      document.execCommand('copy');
    } catch {
      // swallow: internal buffer already holds the text
    } finally {
      ta.remove();
    }
  }

  private async readFromClipboard(): Promise<string | null> {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav?.clipboard?.readText) {
      try {
        return await nav.clipboard.readText();
      } catch {
        return this.lastCopied;
      }
    }
    return this.lastCopied;
  }
}

/* ------------------------------------------------------------ pure helpers */

/** Raw value → clipboard text: '' for null, ISO yyyy-mm-dd for dates. */
function stringify(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return toIsoDay(value);
  // Sparkline series: emit the underlying numbers (space-separated so they
  // survive a comma/tab delimiter) rather than '[object Object]'.
  if (Array.isArray(value)) return seriesText(value);
  return String(value);
}

/**
 * Quote a field the way spreadsheets do when it holds a delimiter or line break
 * (or would read as a quoted field), so one cell stays one cell.
 */
function quoteField(text: string, delimiter: string): string {
  if (!text.includes(delimiter) && !/[\n\r]/.test(text) && !text.startsWith('"')) return text;
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * Split clipboard text into a matrix; a trailing empty line is trimmed. A field
 * that starts with a quote runs to its closing quote, with "" for a quote in it.
 * Without a closing quote before a delimiter or line end, it is plain text.
 */
function parseMatrix(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let i = 0;
  const endsField = (at: number): boolean =>
    at >= text.length || text.startsWith(delimiter, at) || text[at] === '\n' || text.startsWith('\r\n', at) || (text[at] === '\r' && at === text.length - 1);
  while (i < text.length) {
    let field: string | null = null;
    if (text[i] === '"') {
      let close = text.indexOf('"', i + 1);
      while (close >= 0 && text[close + 1] === '"') close = text.indexOf('"', close + 2);
      if (close >= 0 && endsField(close + 1)) {
        field = text.slice(i + 1, close).replace(/""/g, '"');
        i = close + 1;
      }
    }
    if (field === null) {
      const start = i;
      while (!endsField(i)) i++;
      field = text.slice(start, i);
    }
    row.push(field);
    if (i < text.length && text.startsWith(delimiter, i)) {
      i += delimiter.length;
      if (i < text.length) continue;
      row.push(''); // the text ends right after a delimiter
    }
    rows.push(row);
    row = [];
    i += text.startsWith('\r\n', i) ? 2 : 1;
  }
  return rows;
}
