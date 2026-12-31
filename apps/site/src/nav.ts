/** The documentation's table of contents: the one place that sets order and grouping. */
export interface NavItem {
  slug: string;
  title: string;
}
export interface NavSection {
  title: string;
  items: NavItem[];
}

const s = (title: string, base: string, items: [string, string][]): NavSection => ({
  title,
  items: items.map(([slug, t]) => ({ slug: `${base}/${slug}`, title: t })),
});

export const NAV: NavSection[] = [
  s('Start here', 'start', [
    ['introduction', 'What AuGrid is'],
    ['quick-start', 'Quick start'],
    ['react', 'React'],
    ['web-component', 'Web component and other frameworks'],
    ['concepts', 'How the grid thinks'],
    ['choosing-a-row-model', 'Choosing a row model'],
  ]),
  s('Columns', 'columns', [
    ['defining-columns', 'Defining columns'],
    ['values', 'Getting, formatting, and parsing values'],
    ['layout', 'Width, order, and pinning'],
    ['headers', 'Headers and column groups'],
    ['spanning', 'Cell spanning'],
  ]),
  s('Rows', 'rows', [
    ['updating-data', 'Updating data'],
    ['sorting', 'Sorting'],
    ['filtering', 'Filtering'],
    ['grouping', 'Grouping and aggregation'],
    ['pivoting', 'Pivoting'],
    ['tree-data', 'Tree data'],
    ['master-detail', 'Master and detail'],
    ['row-dragging', 'Row dragging'],
    ['pinned-rows-and-pagination', 'Pinned rows and pagination'],
  ]),
  s('Selecting and editing', 'editing', [
    ['row-selection', 'Row selection'],
    ['cell-ranges', 'Cell ranges and the fill handle'],
    ['clipboard', 'Clipboard'],
    ['cell-editing', 'Cell editing'],
    ['validation-and-undo', 'Validation and undo'],
    ['write-back', 'Server write-back'],
    ['previewing-edits', 'Previewing an edit'],
    ['keyboard', 'Keyboard'],
  ]),
  s('Server data', 'server', [
    ['infinite-scrolling', 'Infinite scrolling'],
    ['server-side-rows', 'Server-side groups'],
    ['editable-pivot', 'Editable pivot'],
  ]),
  s('Showing data', 'display', [
    ['cell-renderers', 'Cell renderers'],
    ['cell-styling', 'Styling cells and rows'],
    ['cell-links', 'Cell links'],
    ['cell-states', 'Cell states'],
    ['sparklines', 'Sparklines and in-cell marks'],
    ['tooltips', 'Tooltips'],
    ['theming', 'Theming and density'],
  ]),
  s('Tools around the grid', 'tools', [
    ['menus', 'Column and context menus'],
    ['side-bar', 'Side bar'],
    ['status-bar', 'Status bar'],
    ['find', 'Find in grid'],
    ['excel-export', 'Excel export'],
    ['csv-export', 'CSV export'],
    ['saving-layout', 'Saving the layout'],
  ]),
  s('In production', 'production', [
    ['performance', 'Performance'],
    ['accessibility', 'Accessibility'],
    ['typescript', 'TypeScript'],
    ['limits', 'Limits and what is not built'],
  ]),
  s('Reference', 'reference', [
    ['grid-options', 'Grid options'],
    ['column-definitions', 'Column definitions'],
    ['grid-api', 'Grid API'],
    ['events', 'Events'],
    ['theme-variables', 'Theme variables'],
    ['types', 'Types'],
  ]),
];

export const FLAT = NAV.flatMap((sec) => sec.items.map((i) => ({ ...i, section: sec.title })));
export const href = (slug: string) => `/docs/${slug}/`;
