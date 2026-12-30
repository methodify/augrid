/** What a block-loading model knows about how many rows there are. */
export interface RowCount {
  /** The count, or null while the end is unknown. */
  known: number | null;
  /** `known` was read off a short block, not reported by the datasource. */
  inferred: boolean;
  /** Rows to show while the end is unknown. Grows as blocks load. */
  virtual: number;
}

/** Update `count` for a block of `length` rows at `startRow`. `reported` is the datasource's own total. */
export function countBlock(count: RowCount, startRow: number, size: number, length: number, reported?: number): void {
  const { known } = count;
  if (reported != null && reported >= 0) {
    count.known = reported;
    count.inferred = false;
  } else if (length < size && (known == null || count.inferred)) {
    // A short block is the last one. Blocks beyond the end come back empty, so an earlier end
    // wins, and only an end inside this block can move further down.
    const end = startRow + length;
    if (known == null || end < known || (known >= startRow && known <= startRow + size)) count.known = end;
    count.inferred = true;
  } else if (count.inferred && startRow + size >= known!) {
    // A refreshed block filled up: there may be more rows again.
    count.known = null;
    count.inferred = false;
    count.virtual = startRow + size * 2;
  } else if (known == null) {
    count.virtual = Math.max(count.virtual, startRow + length + (length === size ? size : 0));
  }
}
