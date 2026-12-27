import { createGrid, type GridApi } from '@augrid/core';

interface Order {
  id: string;
  customer: string;
  product: string;
  quantity: number;
  price: number;
}

const orders: Order[] = [
  { id: 'SO-2401', customer: 'Hoshino Camping', product: 'Ridge tent', quantity: 4, price: 289 },
  { id: 'SO-2402', customer: 'Dale Provisions', product: 'Enamel mug', quantity: 60, price: 9.5 },
  { id: 'SO-2403', customer: 'Cumbre Alta', product: 'Down quilt', quantity: 12, price: 245 },
  { id: 'SO-2404', customer: 'Alder & Finch', product: 'Headlamp', quantity: 25, price: 45 },
  { id: 'SO-2405', customer: 'Fernhill Traders', product: 'Trail stove', quantity: 8, price: 64 },
];

export default function (host: HTMLElement): GridApi<Order> {
  return createGrid<Order>(host, {
    rowData: orders,
    getRowId: (params) => params.data.id,
    columnDefs: [
      { field: 'id', headerName: 'Order', width: 100 },
      { field: 'customer', flex: 1, minWidth: 150 },
      { field: 'product', width: 120 },
      { field: 'quantity', width: 130, editable: true },
      { field: 'price', width: 100, editable: true },
      {
        colId: 'total',
        headerName: 'Total',
        width: 110,
        valueGetter: (params) => params.data!.quantity * params.data!.price,
        valueFormatter: (params) => Number(params.value).toFixed(2),
      },
    ],
    onCellValueChanged: (event) => {
      console.log(`${event.node.id} ${event.colId}: ${event.oldValue} became ${event.newValue}`);
    },
  });
}
