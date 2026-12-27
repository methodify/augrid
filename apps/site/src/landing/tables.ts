/** The two working tables further down the landing page: the feature list and the boardings. */
import { createGrid, type CellRendererParams, type GridApi, type GridOptions } from '@augrid/core';
import { siteTheme } from '../lib/grid-theme';
import { href } from '../nav';
import { FEATURES, type Feature } from './features';
import { BOARDINGS, DAYS, type Boarding } from './railway';

const $ = <T extends Element>(sel: string) => document.querySelector<T>(sel)!;
const small = matchMedia('(max-width: 700px)').matches;

/** Build each table shortly before it scrolls into view. */
function whenNear(el: Element, start: () => void): void {
  const io = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { io.disconnect(); start(); } }, { rootMargin: '600px' });
  io.observe(el);
}

/* ---------- features ---------- */
const featureHost = $<HTMLElement>('#feature-grid');
whenNear(featureHost, () => {
  let query = '';
  featureHost.replaceChildren();
  const link = (p: CellRendererParams<Feature>) => {
    if (!p.data) return String(p.node.key);
    const a = document.createElement('a');
    a.href = href(p.data.doc);
    a.textContent = p.data.name;
    return a;
  };
  const api = createGrid<Feature>(featureHost, {
    columnDefs: [
      { field: 'part', rowGroup: true, hide: true },
      { field: 'what', headerName: 'What it does', flex: 1, minWidth: 240, hide: small },
      { field: 'api', headerName: 'Name in the API', ...(small ? { flex: 1, minWidth: 130 } : { width: 212 }) },
    ],
    autoGroupColumnDef: { headerName: 'Feature', width: small ? 204 : 268, cellRendererParams: { innerRenderer: link } },
    defaultColDef: { suppressHeaderMenuButton: true },
    rowData: FEATURES,
    groupDefaultExpanded: -1,
    isExternalFilterPresent: () => query !== '',
    doesExternalFilterPass: (n) => Object.values(n.data!).join(' ').toLowerCase().includes(query),
    overlayNoRowsTemplate: 'No feature matches that.',
    theme: siteTheme('normal', { fontSize: '17px', rowHeight: 36 }),
  });
  const found = $<HTMLElement>('#feature-count');
  const input = $<HTMLInputElement>('#feature-find');
  const search = () => {
    query = input.value.trim().toLowerCase();
    api.onFilterChanged();
    let n = 0;
    api.forEachNodeAfterFilter((node) => { if (!node.group) n++; });
    found.textContent = query ? `${n} of ${FEATURES.length} features` : '';
  };
  input.addEventListener('input', search);
  if (input.value) search();
});

/* ---------- boardings, grouped and pivoted ---------- */
const boardHost = $<HTMLElement>('#board-grid');
const views = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')];
const number = new Intl.NumberFormat('en');
const format = (p: { value: unknown }) => (p.value == null ? '' : number.format(p.value as number));
interface Count { district: string; station: string; part: string; day: string; boardings: number; }

const shared = {
  cellSelection: true,
  groupDefaultExpanded: 1,
  grandTotalRow: 'bottom',
  suppressAggFuncInHeader: true,
  defaultColDef: { suppressHeaderMenuButton: true },
  statusBar: { aggregates: ['sum', 'avg', 'min', 'max', 'count'], formatValue: ({ value }) => number.format(Math.round(value)) },
  getRowClass: (p) => (p.node.level <= 0 ? 'top-level' : undefined),
} satisfies GridOptions<any>;
const look = () => siteTheme('normal', { fontSize: '17px', rowHeight: 36, groupRowBackgroundColor: 'var(--paper)', groupRowFontWeight: 500, statusBarHeight: '40px' });

const VIEWS: Record<string, () => GridApi<any>> = {
  week: () => createGrid<Boarding>(boardHost, {
    ...shared,
    theme: look(),
    rowData: BOARDINGS,
    autoGroupColumnDef: {
      headerName: 'Boardings', width: small ? 176 : 250, pinned: small ? 'left' : undefined,
      cellRendererParams: { innerRenderer: (p: CellRendererParams<Boarding>) => (p.node.group ? String(p.node.key ?? 'Total') : (p.data?.part ?? 'Total')) },
    },
    columnDefs: [
      { field: 'district', rowGroup: true, hide: true },
      { field: 'station', rowGroup: true, hide: true },
      ...DAYS.map((d) => ({
        field: d, cellDataType: 'number' as const, aggFunc: 'sum', valueFormatter: format, excelNumberFormat: '#,##0',
        ...(small ? { width: 84 } : { minWidth: 76, flex: 1 }),
        ...(d === 'Sat' ? { columnRule: { width: 1 } } : {}),
      })),
      { colId: 'week', headerName: 'Week', cellDataType: 'number', aggFunc: 'sum', valueGetter: (p) => p.data && DAYS.reduce((n, d) => n + p.data![d], 0), width: 112, valueFormatter: format, columnRule: { style: 'double' }, excelNumberFormat: '#,##0' },
      {
        field: 'weeks', headerName: 'Last 12 weeks', sortable: false, ...(small ? { width: 210 } : { minWidth: 180, flex: 2 }),
        aggFunc: ({ values }) => (values as (number[] | null)[]).reduce<number[]>((sum, v) => (v ? v.map((n, i) => n + (sum[i] ?? 0)) : sum), []),
        sparkline: { type: 'line', markers: { last: true } },
      },
    ],
  }),
  pivot: () => createGrid<Count>(boardHost, {
    ...shared,
    theme: look(),
    rowData: BOARDINGS.flatMap((r) => DAYS.map((d, i) => ({ district: r.district, station: r.station, part: r.part, day: i < 5 ? 'Weekdays' : 'Weekend', boardings: r[d] }))),
    pivotMode: true,
    autoGroupColumnDef: { headerName: 'Boardings', width: small ? 176 : 250, pinned: small ? 'left' : undefined },
    columnDefs: [
      { field: 'district', rowGroup: true },
      { field: 'station', rowGroup: true },
      { field: 'day', pivot: true, pivotIndex: 0 },
      { field: 'part', pivot: true, pivotIndex: 1 },
      { field: 'boardings', headerName: 'Boardings', aggFunc: 'sum', cellDataType: 'number', width: small ? 124 : 174, valueFormatter: format },
    ],
  }),
};
let board: GridApi<any> | undefined;
function show(view: string): void {
  board?.destroy();
  boardHost.replaceChildren();
  const grid = (board = VIEWS[view]!());
  // Start with something selected, so the totals bar has figures to show.
  requestAnimationFrame(() => {
    if (grid.isDestroyed()) return;
    const colIds = view === 'week' ? ['Tue', 'Wed', 'Thu'] : grid.getDisplayedColumns().slice(1, 4).map((c) => c.getColId());
    grid.addCellRange({ startRowIndex: 1, endRowIndex: 4, colIds });
  });
  for (const b of views) b.setAttribute('aria-pressed', String(b.dataset.view === view));
}
whenNear(boardHost, () => show('week'));
for (const b of views) b.addEventListener('click', () => show(b.dataset.view!));
$('#board-excel').addEventListener('click', () => {
  if (!board) show('week');
  const grid = board!;
  const payload = grid.getSheetDataForExcel({
    sheetName: 'Boardings', nativeSparklines: true,
    // Plain rows have an empty group cell, so say which groups they are in.
    processCellForExcel: ({ value, node, colId }) =>
      colId === 'au-group-col' && node.data ? `${node.data.district}, ${node.data.station}, ${node.data.part}` : (value as string | number | null),
  });
  // The file has one header row. In the pivot, name each column after its day and time.
  grid.getDisplayedColumns().forEach((c, i) => {
    const keys = grid.getPivotCellContext(0, c.getColId())?.pivotKeys ?? [];
    if (keys.length) payload.sheet.rows[0]![i]!.value = keys.map((k) => k.key).join(', ');
  });
  void grid.exportMultipleSheetsAsExcel({ fileName: 'boardings.xlsx', sheets: [payload] });
});
