import { createGrid, type ColDef, type GridApi, type GridOptions } from '@augrid/core';
import { makePortCalls, type PortCall } from '../data/port-calls';

/** Stands in for a server that can sort, slice, and total 2,000 port calls. */
const table = makePortCalls(2000);
type Row = Partial<PortCall> & Pick<PortCall, 'terminal' | 'tonnes'>;
type Sort = { colId: string; sort: 'asc' | 'desc' }[];

function query(rows: Row[], sort: Sort, start: number, end: number): Row[] {
  const sorted = [...rows].sort((a, b) => {
    for (const { colId, sort: dir } of sort) {
      const x = a[colId as keyof Row] ?? '';
      const y = b[colId as keyof Row] ?? '';
      if (x !== y) return (x < y ? -1 : 1) * (dir === 'asc' ? 1 : -1);
    }
    return 0;
  });
  return sorted.slice(start, end);
}
const terminals = [...new Set(table.map((call) => call.terminal))].map((terminal): Row => ({
  terminal,
  tonnes: table.reduce((sum, call) => sum + (call.terminal === terminal ? call.tonnes : 0), 0),
}));

const columns: ColDef<Row>[] = [
  { field: 'vessel', flex: 1, minWidth: 170 },
  { field: 'terminal', width: 150 },
  { field: 'cargo', width: 130 },
  { field: 'tonnes', width: 130, cellDataType: 'number', aggFunc: 'sum', valueFormatter: (p) => Number(p.value).toLocaleString('en-US') },
];

export default function (host: HTMLElement): GridApi<Row>[] {
  const bar = document.createElement('div');
  bar.className = 'example-bar';
  const note = document.createElement('output');
  host.append(bar);

  const grids: { api: GridApi<Row>; el: HTMLElement; button: HTMLButtonElement; requests: () => number }[] = [];
  const show = (index: number) => {
    grids.forEach((g, i) => {
      g.el.hidden = i !== index;
      g.button.setAttribute('aria-pressed', String(i === index));
    });
    count();
  };
  const count = () => {
    const g = grids.find((x) => !x.el.hidden);
    if (!g) return;
    let rows = 0;
    g.api.forEachNode(() => rows++);
    note.textContent = `${rows.toLocaleString('en-US')} rows in the browser, ${g.requests()} request${g.requests() === 1 ? '' : 's'}`;
  };
  const add = (label: string, options: (answer: (send: () => void) => void) => GridOptions<Row>) => {
    const el = document.createElement('div');
    el.style.cssText = 'flex: 1; min-height: 0';
    const button = document.createElement('button');
    button.textContent = label;
    host.append(el);
    bar.append(button);
    let requests = 0;
    const answer = (send: () => void) => {
      requests++;
      setTimeout(send, 300);
    };
    const api = createGrid<Row>(el, { columnDefs: columns, ...options(answer), onModelUpdated: count });
    const index = grids.push({ api, el, button, requests: () => requests }) - 1;
    button.onclick = () => show(index);
  };

  add('Client-side', () => ({ rowData: table, getRowId: (p) => p.data.id! }));
  add('Infinite', (answer) => ({
    rowModelType: 'infinite',
    getRowId: (p) => p.data.id!,
    datasource: {
      getRows: (p) => answer(() => p.success({ rowData: query(table, p.sortModel, p.startRow, p.endRow), lastRow: table.length })),
    },
  }));
  add('Server-side', (answer) => ({
    rowModelType: 'serverSide',
    getRowId: (p) => p.data.id ?? p.data.terminal,
    columnDefs: columns.map((c) => (c.field === 'terminal' ? { ...c, rowGroup: true } : c)),
    serverSideDatasource: {
      getRows: (p) => {
        const rows = p.groupKeys.length ? table.filter((call) => call.terminal === p.groupKeys[0]) : terminals;
        answer(() => p.success({ rowData: query(rows, p.sortModel, p.startRow, p.endRow), rowCount: rows.length }));
      },
    },
  }));
  bar.append(note);
  show(1);
  return grids.map((g) => g.api);
}
