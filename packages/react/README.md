# @augrid/react

The React component for [AuGrid](https://augrid.dev/), a free, MIT-licensed data grid that people can sort, filter, group, edit, copy from, and export. There is no paid edition, and no feature needs a key.

[![A monthly accounts grid with grouped rows, variances against budget, trend lines in cells, and a selected range with its sum](https://augrid.dev/shots/app-close-light.webp)](https://augrid.dev/demos/close/)

**[React guide](https://augrid.dev/docs/start/react/)** | **[Live demos](https://augrid.dev/demos/)** | **[API reference](https://augrid.dev/docs/reference/grid-options/)** | **[Changelog](https://github.com/methodify/augrid/blob/main/CHANGELOG.md)**

## Install

```bash
npm install @augrid/core @augrid/react
```

You need React 18 or later. Keep both packages on the same version.

## Show a grid

```tsx
import { AuGrid, reactComponent, type CellRendererParams, type ColDef } from '@augrid/react';

interface Order {
  id: string;
  customer: string;
  quantity: number;
  status: 'open' | 'shipped';
}

const orders: Order[] = [
  { id: 'SO-2401', customer: 'Hoshino Camping', quantity: 4, status: 'open' },
  { id: 'SO-2402', customer: 'Dale Provisions', quantity: 60, status: 'shipped' },
  { id: 'SO-2403', customer: 'Alder & Finch', quantity: 25, status: 'open' },
];

function Status({ value }: CellRendererParams<Order>) {
  return <strong>{value === 'open' ? 'To ship' : 'Shipped'}</strong>;
}

const columnDefs: ColDef<Order>[] = [
  { field: 'customer', flex: 1 },
  { field: 'quantity', editable: true },
  { field: 'status', cellRenderer: reactComponent(Status) },
];

export function Orders() {
  return (
    <div style={{ height: 400 }}>
      <AuGrid<Order>
        rowData={orders}
        columnDefs={columnDefs}
        getRowId={(params) => params.data.id}
        onCellValueChanged={(event) => console.log(event.colId, event.newValue)}
      />
    </div>
  );
}
```

Click a header to sort, and double-click a quantity to edit it. There is no stylesheet to import.

## What to know first

- **Give the parent element a height.** The grid fills it, and draws only the rows that fit.
- **Every [grid option](https://augrid.dev/docs/reference/grid-options/) is a prop,** and every event is a prop that starts with `on`.
- **Keep `columnDefs` and other object props stable.** Define them outside the component, or with `useMemo`. If `columnDefs` is a new object on each render, the grid rebuilds its columns each time.
- **Wrap your own components with `reactComponent()`,** once, outside your render function. They can be cells, editors, headers, or tooltips, and they can read React context.
- **An edit changes the row object you passed in.** To keep the data in React state instead, set `readOnlyEdit` and handle `onCellEditRequest`. The [React guide](https://augrid.dev/docs/start/react/#let-react-own-the-data) shows how.
- **To call the grid's API,** use a ref (`ref.current?.api`) or `onGridReady`.
- **In Next.js,** put the grid and its column definitions in a file that starts with `'use client'`.

## Read next

- [What AuGrid does](https://augrid.dev/docs/start/introduction/): grouping, pivoting, ranges, server data, Excel export, and more
- [Defining columns](https://augrid.dev/docs/columns/defining-columns/)
- [Limits and what is not built](https://augrid.dev/docs/production/limits/): read it before you commit to the grid

AuGrid is below version 1.0, so a minor release can change the API. Pin your version, and read the [changelog](https://github.com/methodify/augrid/blob/main/CHANGELOG.md) before you update. If something doesn't work as documented, open an [issue](https://github.com/methodify/augrid/issues).

## License

[MIT](https://github.com/methodify/augrid/blob/main/LICENSE) © Bryon Williams
