/** Every page under /demos/. `app` entries are complete mock applications; the rest show one area of the grid each. */
export interface Demo {
  slug: string;
  title: string;
  blurb: string;
  kind: 'app' | 'feature';
  /** Related documentation pages: [slug, link text]. */
  docs: [string, string][];
}

export const DEMOS: Demo[] = [
  { slug: 'close', kind: 'app', title: 'Month-end close', blurb: 'Budget against actual for a finance team: open a department, explain a variance, and post an adjustment.', docs: [['rows/grouping', 'Grouping and aggregation'], ['editing/previewing-edits', 'Previewing an edit'], ['tools/excel-export', 'Excel export']] },
  { slug: 'power', kind: 'app', title: 'Power desk', blurb: 'Intraday electricity trading, with prices and positions that change while you work.', docs: [['rows/updating-data', 'Updating data'], ['display/sparklines', 'Sparklines and in-cell marks'], ['display/cell-states', 'Cell states']] },
  { slug: 'harbor', kind: 'app', title: 'Berth plan', blurb: 'A container terminal’s day: which ship lies where, when it sails, and what a late arrival does to the rest.', docs: [['editing/write-back', 'Server write-back'], ['rows/row-dragging', 'Row dragging'], ['rows/master-detail', 'Master and detail']] },
  { slug: 'sky', kind: 'app', title: 'Star catalog', blurb: 'Sort, filter, and explore 100,000 stars, with the table and the sky map side by side.', docs: [['rows/filtering', 'Filtering'], ['rows/sorting', 'Sorting'], ['production/performance', 'Performance']] },
  { slug: 'kitchen-sink', kind: 'feature', title: 'Kitchen sink', blurb: 'Everything at once over as many as a million rows: editing, grouping, pivoting, ranges, menus, tool panels, find, and export.', docs: [['start/concepts', 'How the grid thinks'], ['tools/side-bar', 'Side bar']] },
  { slug: 'planning', kind: 'feature', title: 'Preview an edit', blurb: 'Change one period and see every cell the edit moves before you apply it.', docs: [['editing/previewing-edits', 'Previewing an edit'], ['display/cell-states', 'Cell states']] },
  { slug: 'write-back', kind: 'feature', title: 'Server write-back', blurb: 'The grid asks, the server decides. Every edit, paste, and fill becomes a request, and the stored value comes back.', docs: [['editing/write-back', 'Server write-back']] },
  { slug: 'editable-pivot', kind: 'feature', title: 'Editable pivot', blurb: 'Type into a total. The event says exactly which rows, columns, and measure it stands for.', docs: [['server/editable-pivot', 'Editable pivot']] },
  { slug: 'server-side', kind: 'feature', title: 'Server-side groups', blurb: 'A hierarchy too large to download, loaded one parent at a time with totals computed on the server.', docs: [['server/server-side-rows', 'Server-side groups']] },
  { slug: 'infinite', kind: 'feature', title: 'Infinite scrolling', blurb: 'Rows arrive in blocks as you scroll, and the server does the sorting and filtering.', docs: [['server/infinite-scrolling', 'Infinite scrolling']] },
  { slug: 'sparklines', kind: 'feature', title: 'Sparklines', blurb: 'Lines, areas, columns, bullets, and bands inside cells, on their own scale or a shared one.', docs: [['display/sparklines', 'Sparklines and in-cell marks']] },
  { slug: 'tree-and-pivot', kind: 'feature', title: 'Tree data and pivot', blurb: 'A folder-style hierarchy above, and generated pivot columns below.', docs: [['rows/tree-data', 'Tree data'], ['rows/pivoting', 'Pivoting']] },
  { slug: 'master-detail', kind: 'feature', title: 'Master and detail', blurb: 'Open a row to see what is inside it, drag rows into a new order, and span cells across columns.', docs: [['rows/master-detail', 'Master and detail'], ['rows/row-dragging', 'Row dragging']] },
  { slug: 'benchmark', kind: 'feature', title: 'Benchmark', blurb: 'Time loading, sorting, filtering, and grouping in your own browser, on your own machine.', docs: [['production/performance', 'Performance']] },
];
