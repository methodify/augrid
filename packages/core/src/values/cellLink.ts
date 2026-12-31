import type { Column } from '../columns/column.js';
import type { GridContext } from '../context.js';
import type { RowNode } from '../rows/rowNode.js';
import type { CellLink } from '../types/colDef.js';
import { linkUrl } from '../utils/link.js';

/** The link the column's `link` gives this cell, with its full address. Null if there is none, or it isn't safe. */
export function cellLink<TData>(
  ctx: GridContext<TData>,
  node: RowNode<TData>,
  column: Column<TData>,
  value: unknown,
): CellLink | null {
  const colDef = column.getColDef();
  if (!colDef.link || node.data === undefined || node.footer || node.detail || node.__loading) return null;
  const result = colDef.link({
    api: ctx.api,
    context: ctx.options.get('context'),
    data: node.data,
    node,
    column,
    colDef,
    value,
  });
  const link = typeof result === 'string' ? { url: result } : result;
  const url = linkUrl(link?.url);
  return url === null ? null : { ...link, url };
}
