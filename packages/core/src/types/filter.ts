import type { IRowNode } from './rowNode.js';
import type { IColumn } from './column.js';
import type { GridApi } from './api.js';

/* Filter models are plain serializable objects that hold the whole filter state. */

/**
 * Text filter operators. Matching ignores case. Blank cells pass only `blank`, `notContains`, and
 * `notEqual`.
 */
export type TextFilterOperator =
  | 'contains'
  | 'notContains'
  | 'equals'
  | 'notEqual'
  | 'startsWith'
  | 'endsWith'
  | 'blank'
  | 'notBlank';

/**
 * Number filter operators. `inRange` includes both ends. Blank and non-numeric cells fail every
 * operator except `blank` and `notBlank`.
 */
export type NumberFilterOperator =
  | 'equals'
  | 'notEqual'
  | 'greaterThan'
  | 'greaterThanOrEqual'
  | 'lessThan'
  | 'lessThanOrEqual'
  | 'inRange'
  | 'blank'
  | 'notBlank';

/**
 * Date filter operators. They compare calendar days and ignore the time. `inRange` includes both
 * ends. Blank cells pass only `blank` and `notEqual`.
 */
export type DateFilterOperator =
  | 'equals'
  | 'notEqual'
  | 'before'
  | 'after'
  | 'inRange'
  | 'blank'
  | 'notBlank';

/** One text filter condition. */
export interface TextFilterCondition {
  /** Operator. */
  type: TextFilterOperator;
  /** Text to match. Not used by `blank` and `notBlank`. */
  filter?: string;
}
/** One number filter condition. */
export interface NumberFilterCondition {
  /** Operator. */
  type: NumberFilterOperator;
  /** Number to compare with, or the lower bound for `inRange`. */
  filter?: number;
  /** Upper bound for `inRange`. */
  filterTo?: number;
}
/** One date filter condition. */
export interface DateFilterCondition {
  /** Operator. */
  type: DateFilterOperator;
  /** Date to compare with, as `yyyy-mm-dd`, or the lower bound for `inRange`. */
  dateFrom?: string;
  /** Upper bound for `inRange`, as `yyyy-mm-dd`. */
  dateTo?: string;
}

/**
 * Model shared by the text, number, and date filters. The built-in filter inputs write a single
 * condition: `contains` for text, `equals` for numbers and dates. Set other operators or several
 * conditions through the API.
 */
export interface SimpleFilterModel<C> {
  /** Which filter evaluates the conditions. */
  filterType: 'text' | 'number' | 'date';
  /** Conditions to evaluate. An empty array passes every row. */
  conditions: C[];
  /** How to combine several conditions. Default: `'AND'`. */
  operator?: 'AND' | 'OR';
}

/** Text filter model. */
export type TextFilterModel = SimpleFilterModel<TextFilterCondition> & { filterType: 'text' };
/** Number filter model. */
export type NumberFilterModel = SimpleFilterModel<NumberFilterCondition> & {
  /** Identifies a number filter. */
  filterType: 'number';
};

/** Date filter model. */
export type DateFilterModel = SimpleFilterModel<DateFilterCondition> & { filterType: 'date' };

/** Set filter model: a row passes when its value is in the list. */
export interface SetFilterModel {
  /** Identifies a set filter. */
  filterType: 'set';
  /** Selected values, as strings. `null` selects blank cells. An empty array passes no rows. */
  values: (string | null)[];
}

/** Model of a custom filter component. */
export interface CustomFilterModel {
  /** Identifies a custom filter. */
  filterType: 'custom';
  /**
   * State of the component, in a format it defines. The model must be serializable if you persist
   * grid state.
   */
  model: unknown;
}

/** Filter model of one column. */
export type FilterModel =
  | TextFilterModel
  | NumberFilterModel
  | DateFilterModel
  | SetFilterModel
  | CustomFilterModel;

/** Active filter models by column id. */
export type FilterModelMap = Record<string, FilterModel>;

/* ------------------------------------------------------- custom filter comp */

/** Params passed to `FilterComp.init()`. */
export interface FilterParams<TData = unknown> {
  /** Grid API. */
  api: GridApi<TData>;
  /** The `context` grid option. */
  context: unknown;
  /** Column being filtered. */
  column: IColumn<TData>;
  /** Id of the column being filtered. */
  colId: string;
  /** Return the unformatted cell value of a row in this column. */
  getValue(node: IRowNode<TData>): unknown;
  /**
   * Report a new filter state to the grid, which stores it and filters again. Pass `null` to clear
   * the filter.
   */
  onModelChange(model: unknown | null): void;
  /** The column's `filterParams`. */
  colParams: unknown;
}

/**
 * Custom filter component. The grid stores the model and calls the component to test rows. The
 * interface is optional: without `getGui()`, drive the filter through the API. Row tests run with
 * the client-side row model only. Other row models pass the model to the datasource.
 */
export interface FilterComp<TData = unknown> {
  /** Called once, before any other method. */
  init(params: FilterParams<TData>): void;
  /** Return whether a row passes. Called only while the column has a model. */
  doesFilterPass(node: IRowNode<TData>, value: unknown): boolean;
  /**
   * Return the component's state. Not called by the grid yet: report changes through
   * `params.onModelChange()`.
   */
  getModel(): unknown | null;
  /** Receive the stored model, or `null` when the filter is cleared. */
  setModel(model: unknown | null): void;
  /** Return the element to show in the floating filter row and the filters tool panel. */
  getGui?(): HTMLElement;
  /** Called when the grid is destroyed. */
  destroy?(): void;
}
