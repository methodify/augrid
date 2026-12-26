import type { BaseParams } from './colDef.js';
import type { IRowNode } from './rowNode.js';

export type StatusBarAggregate = 'sum' | 'avg' | 'min' | 'max' | 'count';

/** Aggregates over the selected ranges. Overlapping cells count once. */
export interface RangeSummary {
  /** Cells selected, loaded or not. */
  cellCount: number;
  /** Loaded cells holding a finite number: the basis for sum/avg/min/max. */
  numericCount: number;
  sum: number | null;
  avg: number | null;
  min: number | null;
  max: number | null;
  /** Selected rows whose data is not loaded, so their values are missing. */
  unloadedRows: number;
  /** True when values are missing: unloaded rows, or a selection over the cell limit. */
  partial: boolean;
}

/** Host content: an element, a function returning one, or a framework component. */
export type StatusBarSlot<TData = unknown> =
  | HTMLElement
  | ((params: BaseParams<TData>) => HTMLElement | string)
  | { readonly __frameworkComponent: unknown };

export interface StatusBarOptions<TData = unknown> {
  /** Which aggregates to show, in order. Default ['sum', 'avg', 'count']. */
  aggregates?: StatusBarAggregate[];
  /** Show the selected rows and columns by name. Default true. */
  selection?: boolean;
  /** Name for a row in the selection text. Default: the group key or group-cell text, else the first column. */
  rowLabel?: (params: { node: IRowNode<TData> }) => string;
  /** Text overrides, e.g. for localization. */
  labels?: Partial<Record<StatusBarAggregate | 'partial', string>>;
  /** Default: the first selected column's valueFormatter, else a localized number. */
  formatValue?: (params: { value: number; aggregate: StatusBarAggregate }) => string;
  left?: StatusBarSlot<TData>;
  right?: StatusBarSlot<TData>;
}
