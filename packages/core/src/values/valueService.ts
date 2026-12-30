import type { GridContext } from '../context.js';
import type { Column } from '../columns/column.js';
import type { RowNode } from '../rows/rowNode.js';
import type { PendingCellInfo } from '../types/cellStates.js';
import { getPath, parseDate, setPath, toDisplayString } from '../utils/general.js';
import { buildPivotCellContext, isAggregateTarget } from './pivotContext.js';

/** What a commit knows about itself beyond the value; copied onto the event. */
export interface EditMeta {
  batchId?: number;
  warning?: string;
  confirmedWarning?: boolean;
}

/**
 * The single read/write funnel for cell values:
 * read: aggData (groups) → valueGetter → field path
 * write: readOnlyEdit? event-only : valueSetter → field path, then version bump,
 * cellValueChanged, and incremental model refresh.
 */
export class ValueService<TData = unknown> {
  private ctx: GridContext<TData>;

  constructor(ctx: GridContext<TData>) {
    this.ctx = ctx;
  }

  /** `own`: the value from the row's data, even when the row is a group with a total. */
  getValue(node: RowNode<TData>, column: Column<TData>, own = false): unknown {
    if (node.detail) return undefined; // carries its master's data, but has no cells
    const colDef = column.getColDef();

    // Pivot-generated value column: read from the node's pivot agg bucket.
    if (column.secondary) {
      return node.aggData?.[column.colId];
    }

    // Auto group column: the group key (or blank for leaves).
    if (column.isAutoGroupCol) {
      return node.group ? node.key : null;
    }

    // Group rows read aggregated values when present.
    if (!own && node.group && node.aggData && column.colId in node.aggData) {
      return node.aggData[column.colId];
    }

    const vg = colDef.valueGetter;
    if (typeof vg === 'function') {
      return vg({
        api: this.ctx.api,
        context: this.ctx.options.get('context'),
        data: node.data,
        node,
        column,
        colDef,
        getValue: (colId: string) => {
          const other = this.ctx.columnModel.getColumn(colId);
          return other ? this.getValue(node, other, own) : undefined;
        },
      });
    }
    if (typeof vg === 'string') {
      return getPath(node.data, vg);
    }
    if (colDef.field) {
      return getPath(node.data, colDef.field);
    }
    return undefined;
  }

  /**
   * The value an edit replaces: a tree data parent shows its total, but an edit
   * writes the row's own value.
   */
  getStoredValue(node: RowNode<TData>, column: Column<TData>): unknown {
    return this.getValue(node, column, node.data !== undefined);
  }

  getFormattedValue(node: RowNode<TData>, column: Column<TData>): string {
    const value = this.getValue(node, column);
    return this.formatValue(node, column, value);
  }

  formatValue(
    node: RowNode<TData>,
    column: Column<TData>,
    value: unknown,
    pending?: PendingCellInfo,
  ): string {
    const fmt = column.getColDef().valueFormatter;
    if (fmt) {
      return fmt({
        api: this.ctx.api,
        context: this.ctx.options.get('context'),
        data: node.data,
        node,
        column,
        colDef: column.getColDef(),
        value,
        ...(pending && { pending }),
      });
    }
    return toDisplayString(value);
  }

  parseValue(node: RowNode<TData>, column: Column<TData>, newValue: unknown): unknown {
    const colDef = column.getColDef();
    const oldValue = this.getStoredValue(node, column);
    if (colDef.valueParser) {
      return colDef.valueParser({
        api: this.ctx.api,
        context: this.ctx.options.get('context'),
        data: node.data,
        node,
        column,
        colDef,
        oldValue,
        newValue,
      });
    }
    // Default parsing by cell data type for string input.
    if (typeof newValue === 'string') {
      if (column.cellDataType === 'number') {
        if (newValue.trim() === '') return null;
        const n = Number(newValue);
        return Number.isNaN(n) ? newValue : n;
      }
      if (column.cellDataType === 'boolean') {
        const text = newValue.trim().toLowerCase(); // spreadsheets write TRUE
        return text === 'true' || text === '1';
      }
      if (column.cellDataType === 'date') {
        const d = parseDate(newValue);
        return Number.isNaN(d.getTime()) ? newValue : d;
      }
    }
    return newValue;
  }

  /**
   * Write a (parsed) value. Returns true if data changed (or a readOnlyEdit
   * request was dispatched).
   */
  setValue(node: RowNode<TData>, colId: string, newValue: unknown, source = 'edit', meta?: EditMeta): boolean {
    const column = this.ctx.columnModel.getColumn(colId);
    if (!column) return false;
    const colDef = column.getColDef();
    const oldValue = this.getStoredValue(node, column);

    const base = {
      api: this.ctx.api,
      context: this.ctx.options.get('context'),
      node,
      data: node.data,
      column,
      colDef,
      colId: column.colId,
      rowIndex: node.rowIndex,
      oldValue,
      newValue,
      value: newValue,
      source,
      pivot: buildPivotCellContext(this.ctx, node, column) ?? undefined,
      ...meta,
    };

    // Aggregate cells (pivot results, group-row value cells, group headers)
    // have no single backing field: commits to them are ALWAYS event-routed —
    // regardless of readOnlyEdit — and never mutate data locally. The app
    // applies the change and feeds truth back via applyTransaction/setRowData.
    if (
      isAggregateTarget(node, column, this.ctx.rowModel.type === 'serverSide') ||
      this.ctx.options.is('readOnlyEdit')
    ) {
      // Event-routed commits dispatch even when newValue EQUALS the displayed
      // value: the grid is not the writer here, the displayed value is not
      // necessarily the stored one, and typing the shown value can itself be
      // a decision (consumer case: a cell displays a recommendation; typing
      // that number adopts it). The grid cannot know an equal value carries
      // no meaning, so it must not decide. The equality short-circuit below
      // is a LOCAL-WRITE optimisation only.
      this.ctx.events.dispatch({ ...base, type: 'cellEditRequest' });
      return true;
    }

    const sameDate = oldValue instanceof Date && newValue instanceof Date && oldValue.getTime() === newValue.getTime();
    if (sameDate || Object.is(oldValue, newValue)) return false;

    let written = false;
    if (colDef.valueSetter) {
      written = colDef.valueSetter({ ...base });
    } else {
      const field = colDef.field;
      if (!field || node.data == null) return false;
      setPath(node.data, field, newValue);
      written = true;
    }
    if (!written) return false;

    node.__version++;
    this.ctx.events.dispatch({ ...base, type: 'cellValueChanged' });
    this.ctx.rowModel.onRowDataPatched([node]);
    return true;
  }
}
