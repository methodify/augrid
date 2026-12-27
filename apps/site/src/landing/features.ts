/** The feature list on the landing page. Each entry links to its documentation page. */
export interface Feature { part: string; name: string; what: string; api: string; doc: string; }
const LIST: [part: string, features: [name: string, what: string, api: string, doc: string][]][] = [
  ['Editing', [
    ['Six built-in cell editors', 'Text, number, date, select, checkbox, long text', 'cellEditor', 'editing/cell-editing'],
    ['Full-row editing', 'Edit a whole row and commit it once', 'editType', 'editing/cell-editing'],
    ['Validation', 'Return a message to reject an edit', 'validateEdit', 'editing/validation-and-undo'],
    ['Undo and redo', 'Covers typing, paste, and fill', 'undoRedoCellEditing', 'editing/validation-and-undo'],
    ['Write-back to a server', 'Edits become requests, and data stays yours', 'readOnlyEdit', 'editing/write-back'],
    ['Preview before applying', 'Show new values in place, unsaved', 'setPendingValues', 'editing/previewing-edits'],
  ]],
  ['Selection and clipboard', [
    ['Cell ranges', 'Drag, Shift, or Ctrl for several ranges', 'cellSelection', 'editing/cell-ranges'],
    ['Fill handle', 'Drag a corner to copy or extend a series', 'cellSelection.handle', 'editing/cell-ranges'],
    ['Copy, cut, and paste', 'Tab-separated text, both ways with Excel', 'copyToClipboard', 'editing/clipboard'],
    ['Status bar', 'Sum, average, and count of the selection', 'statusBar', 'tools/status-bar'],
    ['Row selection', 'Checkboxes, and groups that select their children', 'rowSelection', 'editing/row-selection'],
  ]],
  ['Grouping and pivoting', [
    ['Row grouping', 'Any depth, with totals at each level', 'rowGroup', 'rows/grouping'],
    ['Aggregation', 'Seven built in, or write your own', 'aggFunc', 'rows/grouping'],
    ['Pivoting', 'Column groups made from your values', 'pivotMode', 'rows/pivoting'],
    ['Editable pivots', 'Type into a total and get its full context', 'cellEditRequest', 'server/editable-pivot'],
    ['Tree data', 'Rows with a path instead of a group', 'treeData', 'rows/tree-data'],
  ]],
  ['Data and rows', [
    ['Server-side groups', 'Load each group when it opens', 'serverSideDatasource', 'server/server-side-rows'],
    ['Infinite scrolling', 'Rows arrive in cached blocks', 'datasource', 'server/infinite-scrolling'],
    ['Transactions', 'Add, update, and remove by row id', 'applyTransaction', 'rows/updating-data'],
    ['Virtual rows and columns', 'Only what is on screen is in the page', 'rowBuffer', 'production/performance'],
    ['Master and detail', 'Open a panel under a row', 'masterDetail', 'rows/master-detail'],
    ['Row dragging', 'Reorder rows by hand', 'rowDrag', 'rows/row-dragging'],
  ]],
  ['Columns and filters', [
    ['Pinned columns', 'Hold columns at the left or right', 'pinned', 'columns/layout'],
    ['Column groups', 'Shared headings over related columns', 'ColGroupDef', 'columns/headers'],
    ['Filters', 'Text, number, date, and set filters', 'filter', 'rows/filtering'],
    ['Side bar', 'Choose columns and set filters', 'sideBar', 'tools/side-bar'],
    ['Find in grid', 'Step through matches in any column', 'setFindText', 'tools/find'],
    ['Saved layout', 'Columns, sorting, filters, and open groups', 'getState', 'tools/saving-layout'],
  ]],
  ['Appearance and output', [
    ['Excel export', 'Typed cells, several sheets, sparklines', 'exportDataAsExcel', 'tools/excel-export'],
    ['CSV export', 'Filtered and sorted rows as plain text', 'exportDataAsCsv', 'tools/csv-export'],
    ['Sparklines', 'Lines, bars, bullets, and bands in a cell', 'sparkline', 'display/sparklines'],
    ['Cell states', 'Named states with marks and grounds', 'cellStates', 'display/cell-states'],
    ['Theming', 'CSS variables, light, dark, and density', 'theme', 'display/theming'],
  ]],
];
export const FEATURES: Feature[] = LIST.flatMap(([part, fs]) => fs.map(([name, what, api, doc]) => ({ part, name, what, api, doc })));
