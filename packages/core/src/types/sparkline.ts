/**
 * In-cell charts. Set `ColDef.sparkline` to draw a column's cells as charts. The cell value is the
 * series: compute it with `valueGetter` if needed.
 */

/** Mark to draw. `bar`, `bullet`, and `delta` read a single number. The others read an array. */
export type SparklineType =
  | 'line'
  | 'area'
  | 'column'
  | 'winLoss'
  | 'band'
  | 'bar'
  | 'bullet'
  | 'delta';

/** Types whose cell value is a single number rather than a series. */
export const SCALAR_SPARKLINE_TYPES = ['bar', 'bullet', 'delta'] as const;

/**
 * One entry of a series: a number, `null` for a gap, or an `{x, y}` object. An explicit `x` plots
 * irregular axes, such as dates with missing buckets, at their true spacing.
 */
export type SparklineDatum =
  | number
  | null
  | {
      /** Horizontal position. Default: the index in the series. */
      x?: number;
      /** Value to plot. `null` leaves a gap. */
      y: number | null;
      /** Lower edge of the band around this point. `band` only. */
      low?: number | null;
      /** Upper edge of the band around this point. `band` only. */
      high?: number | null;
    };

/** One plotted point. */
export interface SparklinePoint {
  /** Horizontal position in the drawing. */
  x: number;
  /** Vertical position in the drawing. */
  y: number;
  /** Data value at this point. */
  value: number;
  /** Index within the series. */
  index: number;
}

/** Params for `target` and `baseline` callbacks. */
export interface SparklineScalarParams<TData = unknown> {
  /** Cell value, or `null` when it isn't a number. */
  value: number | null;
  /** Row data. */
  data: TData | undefined;
  /** Column id. */
  colId: string;
}

/** Dots on notable points of a `line` or `area` sparkline. */
export interface SparklineMarkers {
  /** Mark the first point. Default: `false`. */
  first?: boolean;
  /** Mark the last point. Default: `false`. */
  last?: boolean;
  /** Mark the lowest point. Default: `false`. */
  min?: boolean;
  /** Mark the highest point. Default: `false`. */
  max?: boolean;
  /** Marker radius in px. Default: `2`. */
  size?: number;
}

/**
 * How to reduce a series to one number, for sorting and for `showValue`. `slope` is the
 * least-squares trend over the points.
 */
export type SparklineSummary = 'first' | 'last' | 'min' | 'max' | 'mean' | 'sum' | 'slope';

/** Configuration of an in-cell visual. */
export interface SparklineOptions {
  /** Mark to draw. Default: `'line'`. */
  type?: SparklineType;
  /**
   * Y-axis scale. `'auto'` scales each cell to its own series, so cells are not comparable.
   * `'shared'` uses one scale for the whole column, and `'group'` one scale per row group.
   * `[min, max]` is a fixed scale. Scalar marks share the column's scale unless you set a fixed
   * one, and don't support `'group'`. Default: `'auto'`.
   */
  domain?: 'auto' | 'shared' | 'group' | [number, number];
  /**
   * Value used to sort this column. Applies to array values with the client-side row model.
   * Default: `'last'`.
   */
  sortBy?: SparklineSummary;
  /** Line color, as any CSS color. Default: the theme accent color. */
  color?: string;
  /**
   * Fill for `area` and `band`, and for positive columns and wins. Default: a translucent blue from
   * the theme variables.
   */
  fill?: string;
  /** Fill for negative columns and losses. Default: a translucent red from the theme variables. */
  negativeFill?: string;
  /** Stroke width in px. Default: `1.25`. */
  lineWidth?: number;
  /** Dots on the first, last, lowest, or highest point. `line` and `area` only. */
  markers?: SparklineMarkers;
  /** Draw a horizontal rule at this value, such as a target or zero line. Series marks only. */
  referenceValue?: number;
  /**
   * Color of the reference rule. Default: `var(--au-sparkline-reference-color)`, then a translucent
   * gray.
   */
  referenceColor?: string;
  /** Gap between columns as a fraction of the slot, from 0 to 0.9. Default: `0.25`. */
  columnGap?: number;

  /* ---- scalar marks (bar / bullet / delta) ---- */

  /** Target the value is measured against, drawn as a vertical tick. `bullet` only. */
  target?: number | ((params: SparklineScalarParams) => number | null | undefined);
  /**
   * Upper limits of the background bands, in data units. For example, `[60, 85]` shades 0 to 60 and
   * 60 to 85. `bullet` only.
   */
  bands?: number[];
  /**
   * Value to compare against, such as the prior period. The mark shows the value minus the
   * baseline. `delta` only.
   */
  baseline?: number | ((params: SparklineScalarParams) => number | null | undefined);
  /**
   * Show the change as a percentage of the baseline. There is no mark when the baseline is missing or
   * 0. `delta` only. Default: `false`.
   */
  deltaAsPercent?: boolean;
  /** Fill for positive scalar marks. Default: a translucent blue from the theme variables. */
  positiveColor?: string;
  /** Fill for negative scalar marks. Default: the `negativeFill` color. */
  negativeColor?: string;

  /* ---- value composition ---- */

  /**
   * Show a number beside the mark, formatted with the column's `valueFormatter`. Series marks show
   * the summary you name. Scalar marks show the cell value for any setting other than `false`.
   * `'value'` shows nothing on a series mark. Default: `false`.
   */
  showValue?: SparklineSummary | 'value' | false;
  /** Side the number sits on. Default: `'left'`. */
  valuePosition?: 'left' | 'right';
  /** Width reserved for the number in px. Default: `56`. */
  valueWidth?: number;
  /** Inset in px, so strokes and markers are not clipped. Default: `2`. */
  padding?: number;
  /**
   * Return an accessible label for the cell. Scalar marks pass an empty array. Default: a summary
   * with the point count, trend, minimum, and maximum, or the value for scalar marks.
   */
  ariaLabel?: (values: (number | null)[]) => string;

  /* ---- interaction (series marks) ---- */

  /**
   * Return the readout text for the hovered point. Default: the point's position in the series and
   * its formatted value.
   */
  pointLabel?: (params: { index: number; count: number; value: number; x: number | null }) => string;
  /** Turn off the hover readout and `sparklinePointClicked` for this column. Default: `false`. */
  suppressInteraction?: boolean;
}
