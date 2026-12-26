import type { BaseParams } from './colDef.js';
import type { IRowNode } from './rowNode.js';

/**
 * Aggregate the status bar can show. `count` counts selected cells. The others use loaded cells
 * that hold a finite number.
 */
export type StatusBarAggregate = 'sum' | 'avg' | 'min' | 'max' | 'count';

/** Aggregates over the selected ranges. Overlapping cells count once. */
export interface RangeSummary {
  /** Number of selected cells, loaded or not. */
  cellCount: number;
  /**
   * Number of loaded cells that hold a finite number: the basis for the other aggregates. `0` when
   * the selection is over the limit of 2,000,000 cells.
   */
  numericCount: number;
  /** Sum, or `null` when there are no numeric cells. */
  sum: number | null;
  /** Average, or `null` when there are no numeric cells. */
  avg: number | null;
  /** Smallest value, or `null` when there are no numeric cells. */
  min: number | null;
  /** Largest value, or `null` when there are no numeric cells. */
  max: number | null;
  /** Number of selected rows whose data is not loaded, so their values are missing. */
  unloadedRows: number;
  /**
   * Whether values are missing, because of unloaded rows or because the selection is over the limit
   * of 2,000,000 cells.
   */
  partial: boolean;
}

/**
 * Content you supply: an element, a function that returns an element or text, or a framework
 * component.
 */
export type StatusBarSlot<TData = unknown> =
  | HTMLElement
  | ((params: BaseParams<TData>) => HTMLElement | string)
  | { readonly __frameworkComponent: unknown };

/** Status bar configuration. */
export interface StatusBarOptions<TData = unknown> {
  /** Aggregates to show, in order. Default: `['sum', 'avg', 'count']`. */
  aggregates?: StatusBarAggregate[];
  /** Show the names of the selected rows and columns. Default: `true`. */
  selection?: boolean;
  /**
   * Return the name of a row in the selection text. Default: the group key or group cell text, else
   * the first column's formatted value.
   */
  rowLabel?: (params: { node: IRowNode<TData> }) => string;
  /** Text overrides, for example for localization. */
  labels?: Partial<Record<StatusBarAggregate | 'partial', string>>;
  /**
   * Format an aggregate. Default: the first selected column's `valueFormatter`, else a localized
   * number with up to two decimals. `count` is always a localized number.
   */
  formatValue?: (params: { value: number; aggregate: StatusBarAggregate }) => string;
  /** Content for the left end of the bar. */
  left?: StatusBarSlot<TData>;
  /** Content for the right end of the bar. */
  right?: StatusBarSlot<TData>;
}
