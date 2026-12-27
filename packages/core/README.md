# @augrid/core

AuGrid is a data grid for web applications: a table that people can sort, filter, group, edit, copy from, and export. It is free under the MIT license. There is no paid edition, and no feature needs a key.

This package is the whole grid. It works with or without a framework, depends on no other package, and includes TypeScript types. For React, add [`@augrid/react`](https://www.npmjs.com/package/@augrid/react).

[![A monthly accounts grid with grouped rows, variances against budget, trend lines in cells, and a selected range with its sum](https://augrid.dev/shots/app-close-light.webp)](https://augrid.dev/demos/close/)

**[Documentation](https://augrid.dev/docs/start/introduction/)** | **[Live demos](https://augrid.dev/demos/)** | **[API reference](https://augrid.dev/docs/reference/grid-options/)** | **[Changelog](https://github.com/methodify/augrid/blob/main/CHANGELOG.md)**

## Install

```bash
npm install @augrid/core
```

## Create a grid

Give the grid an element with a height. It fills the element, and draws only the rows that fit.

```html
<div id="grid" style="height: 400px"></div>
```

Then pass your rows and describe the columns:

```ts
import { createGrid, type CellRendererParams } from '@augrid/core';

interface Order {
  id: string;
  country: string;
  customer: string;
  quantity: number;
  price: number;
}

const orders: Order[] = [
  { id: 'SO-2401', country: 'Japan', customer: 'Hoshino Camping', quantity: 4, price: 289 },
  { id: 'SO-2402', country: 'Canada', customer: 'Dale Provisions', quantity: 60, price: 9.5 },
  { id: 'SO-2403', country: 'Canada', customer: 'Alder & Finch', quantity: 25, price: 45 },
];

const api = createGrid<Order>(document.querySelector<HTMLElement>('#grid')!, {
  rowData: orders,
  getRowId: (params) => params.data.id,
  columnDefs: [
    { field: 'country', rowGroup: true },
    { field: 'quantity', editable: true, aggFunc: 'sum' },
    { field: 'price', editable: true },
  ],
  autoGroupColumnDef: {
    headerName: 'Country and customer',
    flex: 1,
    cellRendererParams: {
      // Group rows have no data, so they show their country.
      innerRenderer: (params: CellRendererParams<Order>) => params.data?.customer ?? null,
    },
  },
  suppressAggFuncInHeader: true,
  groupDefaultExpanded: -1,
  cellSelection: { handle: 'fill' },
  onCellValueChanged: (event) => console.log(event.colId, event.oldValue, event.newValue),
});
```

You now have orders grouped by country, with a total quantity for each. Click a header to sort. Double-click a quantity to edit it, and the total follows. Drag across cells to select them, and press Ctrl+C to copy them into a spreadsheet.

There is no stylesheet to import. `createGrid()` returns the API: use it to change options, read the selection, export, and call `api.destroy()` when you remove the grid.

The [quick start](https://augrid.dev/docs/start/quick-start/) goes from an empty folder to a running page.

## What it does

| To | Read |
|---|---|
| Arrange columns | [Pin, resize, and reorder](https://augrid.dev/docs/columns/layout/), [column groups that open and close](https://augrid.dev/docs/columns/headers/) |
| Explore data | [Sorting](https://augrid.dev/docs/rows/sorting/), [filtering](https://augrid.dev/docs/rows/filtering/), [grouping and totals](https://augrid.dev/docs/rows/grouping/), [pivoting](https://augrid.dev/docs/rows/pivoting/), [tree data](https://augrid.dev/docs/rows/tree-data/), [detail panels](https://augrid.dev/docs/rows/master-detail/) |
| Edit as in a spreadsheet | [Cell editing](https://augrid.dev/docs/editing/cell-editing/), [clipboard](https://augrid.dev/docs/editing/clipboard/), [ranges and the fill handle](https://augrid.dev/docs/editing/cell-ranges/), [validation and undo](https://augrid.dev/docs/editing/validation-and-undo/) |
| Keep the data on your server | [Infinite scrolling](https://augrid.dev/docs/server/infinite-scrolling/), [server-side groups](https://augrid.dev/docs/server/server-side-rows/), [saving edits](https://augrid.dev/docs/editing/write-back/) |
| Show more in a cell | [Sparklines](https://augrid.dev/docs/display/sparklines/), [cell states](https://augrid.dev/docs/display/cell-states/), [your own renderers](https://augrid.dev/docs/display/cell-renderers/), [themes and density](https://augrid.dev/docs/display/theming/) |
| Take data out | [Excel export](https://augrid.dev/docs/tools/excel-export/), [CSV export](https://augrid.dev/docs/tools/csv-export/) |

## Use it with a framework

- **React:** install [`@augrid/react`](https://www.npmjs.com/package/@augrid/react).
- **Vue, Svelte, and others:** call `createGrid()` in a component of your own. The [guide](https://augrid.dev/docs/start/web-component/) has the code.
- **HTML:** call `defineAuGridElement()`, then use the `<au-grid>` element.

## Before you choose it

- The package contains ES modules only. `require()` doesn't work.
- It has no charts beyond sparklines, no formulas between cells, and no right-to-left layout. [Limits](https://augrid.dev/docs/production/limits/) has the whole list.
- AuGrid is below version 1.0, so a minor release can change the API. Pin your version, and read the [changelog](https://github.com/methodify/augrid/blob/main/CHANGELOG.md) before you update.

If something doesn't work as documented, open an [issue](https://github.com/methodify/augrid/issues).

## License

[MIT](https://github.com/methodify/augrid/blob/main/LICENSE) © Bryon Williams
