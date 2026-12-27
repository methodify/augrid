import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuGrid } from '@augrid/react';
import type { AuGridRef } from '@augrid/react';
import type { CellClassParams, CellEditRequestEvent, CellStateDefs, ColDef, ColDefOrGroup, GridApi, IRowNode } from '@augrid/core';
import { onSchemeChange, siteTheme } from '../../lib/grid-theme';
import { AREAS, clock, Market } from './market';
import type { Fill, Product } from './market';
import { change, count, euros, megawatts, parseNumber, price } from './format';
import './power.css';

const TICK_MS = 700;
const SPEEDS = [1, 10, 60];
/** While a moving column is sorted, rows change places this often at most. */
const RESORT_MS = 10_000;
const MOVING = new Set(['bid', 'ask', 'last', 'change', 'volume', 'trail', 'position', 'use', 'result', 'minutes']);
const NARROW = '(max-width: 760px)';
const WIDE_ONLY = ['minutes', 'bid', 'ask', 'auction', 'change', 'volume', 'trail', 'limit', 'result'];

const MARKS = {
  up: 'M8 4 L13.5 12.5 H2.5 Z',
  down: 'M8 12 L2.5 3.5 H13.5 Z',
  over: 'M6.6 1 H9.4 V10 H6.6 Z M6.6 12 H9.4 V15 H6.6 Z',
  soon: 'M3 1.5 H13 V4.5 L9.2 8 L13 11.5 V14.5 H3 V11.5 L6.8 8 L3 4.5 Z',
};
/** Key order is priority. */
const STATES: CellStateDefs = {
  over: { mark: MARKS.over, foreground: 'var(--red)', label: 'Over limit' },
  soon: { mark: MARKS.soon, underline: 'var(--yellow)', label: 'Closes soon' },
  closed: { foreground: 'var(--muted)' },
  shut: { foreground: 'var(--muted)', hatch: 'color-mix(in srgb, var(--rule) 55%, transparent)' },
  negative: { foreground: 'var(--red)' },
  up: { mark: MARKS.up, label: 'Last trade higher' },
  down: { mark: MARKS.down, label: 'Last trade lower' },
};

const states = (p: CellClassParams<Product>, ...more: (string | false | undefined)[]): string[] =>
  [p.data?.gate === 'closed' && 'closed', typeof p.value === 'number' && p.value < 0 && 'negative', ...more].filter((s): s is string => !!s);
const editing = (e: Partial<ColDef<Product>>): ColDef<Product> => ({
  cellDataType: 'number', cellEditor: 'text', columnGround: 'var(--tint)',
  editable: ({ data }) => data?.gate !== 'closed',
  valueParser: ({ newValue }) => parseNumber(newValue),
  cellState: ({ data }) => (data?.gate === 'closed' ? 'shut' : null),
  ...e,
});

function columns(held: Map<string, Product>, narrow: boolean): ColDefOrGroup<Product>[] {
  // Live columns sort by a snapshot, so a new price never moves the row you are reading.
  const live = (field: keyof Product): Pick<ColDef<Product>, 'comparator'> => ({
    comparator: (_a, _b, a: IRowNode<Product>, b: IRowNode<Product>) => (sortValue(held.get(a.id), field) - sortValue(held.get(b.id), field)),
  });
  const quote = (field: 'bid' | 'ask', headerName: string): ColDef<Product> => ({
    field, headerName, width: 83, cellDataType: 'number', valueFormatter: ({ value }) => price(value), ...live(field),
  });
  return [
    {
      headerName: 'Product',
      children: [
        { field: 'delivery', headerName: 'Delivery', pinned: 'left', width: narrow ? 84 : 130, valueFormatter: ({ value }) => (narrow ? String(value).slice(0, 5) : String(value)), cellClass: 'power-delivery', cellState: (p) => states(p) },
        { field: 'areaName', headerName: 'Area', pinned: 'left', width: 94, hide: true, cellState: (p) => states(p) },
        {
          field: 'minutes', headerName: 'Gate', pinned: 'left', width: 148, cellDataType: 'text', ...live('minutes'),
          headerTooltip: 'Trading ends 30 minutes before delivery starts.',
          valueFormatter: ({ data }) => (!data ? '' : data.gate === 'closed' ? 'Closed' : data.gate === 'soon' ? `Closes in ${data.minutes} min` : `Open to ${String(data.hour - 1).padStart(2, '0')}:30`),
          cellState: ({ data }) => (data?.gate === 'closed' ? 'shut' : data?.gate === 'soon' ? 'soon' : null),
        },
      ],
    },
    {
      headerName: 'Market, EUR/MWh',
      children: [
        quote('bid', 'Bid'),
        quote('ask', 'Ask'),
        { field: 'last', headerName: 'Last', width: 92, cellDataType: 'number', cellClass: 'power-last', valueFormatter: ({ value }) => price(value), cellState: (p) => states(p, p.data?.gate !== 'closed' && (p.data?.tick === 1 ? 'up' : 'down')), ...live('last') },
        { field: 'auction', headerName: 'Auction', headerTooltip: 'Day-ahead auction price', width: 84, cellDataType: 'number', valueFormatter: ({ value }) => price(value), cellState: () => 'closed' },
        { field: 'change', headerName: 'Change', headerTooltip: 'Last price against the day-ahead auction', width: 84, cellDataType: 'number', valueFormatter: ({ value }) => change(value), cellState: ({ data }) => (data?.gate === 'closed' ? 'closed' : null), ...live('change') },
        {
          field: 'trail', headerName: 'Past hour', headerTooltip: 'Trade prices over the last 60 minutes', flex: 1, minWidth: 100, valueFormatter: ({ value }) => price(value), ...live('last'),
          sparkline: { type: 'line', color: 'var(--text)', lineWidth: 1.5, markers: { last: true, size: 2.5 }, pointLabel: ({ index, value }) => (index === 59 ? `Now: ${price(value)}` : `${59 - index} min ago: ${price(value)}`) },
        },
        { field: 'volume', headerName: 'MWh', headerTooltip: 'Volume traded today', width: 74, cellDataType: 'number', valueFormatter: ({ value }) => count(value), cellState: ({ data }) => (data?.gate === 'closed' ? 'closed' : null), ...live('volume') },
      ],
    },
    {
      headerName: 'Position, MW',
      children: [
        { field: 'position', headerName: 'Net', headerTooltip: 'Bought is positive. Sold is negative.', width: 62, cellDataType: 'number', valueFormatter: ({ value }) => megawatts(value), cellState: ({ data }) => (data?.gate === 'closed' ? 'closed' : null), ...live('position') },
        editing({ field: 'limit', headerName: 'Limit', headerTooltip: 'Largest position either way. Double-click to change it.', width: 64, valueFormatter: ({ value }) => count(value) }),
        {
          field: 'use', headerName: 'Used', width: 84, cellDataType: 'number', valueFormatter: ({ value }) => `${Math.round((value as number) * 100)}%`,
          cellMeter: ({ value }) => Math.min(1, value as number), cellClassRules: { 'power-over': ({ value }) => (value as number) > 1 },
          cellState: ({ value, data }) => ((value as number) > 1 ? 'over' : data?.gate === 'closed' ? 'closed' : null), ...live('use'),
          tooltipValueGetter: ({ data }) => (data && data.use > 1 ? `${Math.abs(data.position) - data.limit} MW over the limit. Reduce the position or raise the limit.` : null),
        },
      ],
    },
    {
      headerName: 'Own order',
      children: [
        editing({ field: 'order', headerName: 'MW', headerTooltip: 'Type 10 to buy 10 MW or -10 to sell. Clear it to cancel.', width: 62, valueFormatter: ({ value }) => (value == null ? '' : megawatts(value)) }),
        editing({ field: 'price', headerName: 'Price', headerTooltip: 'Limit price in EUR/MWh', width: 90, valueFormatter: ({ value }) => price(value) }),
      ],
    },
    { headerName: 'EUR', children: [{ field: 'result', headerName: 'Open P&L', width: 97, cellDataType: 'number', valueFormatter: ({ value }) => euros(value), cellState: (p) => states(p), ...live('result') }] },
  ];
}
const sortValue = (row: Product | undefined, field: keyof Product): number => (row?.[field] as number | null) ?? -Infinity;
const getRowId = (p: { data: Product }) => p.data.id;

/** Returns why an edit can't stand, or null. */
function check(row: Product, colId: string, value: unknown): string | null {
  const v = value as number | null;
  if (Number.isNaN(v)) return 'Enter a number.';
  if (row.gate === 'closed') return `Trading for ${row.delivery} has closed.`;
  if (colId === 'limit') return v == null || !Number.isInteger(v) || v < 5 || v > 200 ? 'Enter a limit from 5 to 200 MW, in whole MW.' : null;
  if (colId === 'order') {
    if (v == null || v === 0) return null;
    if (!Number.isInteger(v) || Math.abs(v) > 100) return 'Enter an order of up to 100 MW, in whole MW.';
    const after = Math.abs(row.position + v);
    return after > row.limit && after > Math.abs(row.position) ? `${v > 0 ? 'Buying' : 'Selling'} ${Math.abs(v)} MW would take the position to ${megawatts(row.position + v)} MW. The limit is ${row.limit} MW.` : null;
  }
  if (v == null) return 'Enter a price. To cancel the order, clear its MW.';
  if (!row.order) return 'Enter the size of the order in MW first.';
  if (Math.abs(v * 100 - Math.round(v * 100)) > 1e-6) return 'Enter a price with at most two decimals.';
  if (v < -500 || v > 4000) return 'Enter a price from −500 to 4,000 EUR/MWh.';
  return Math.abs(v - row.last) > 50 ? `${price(v)} is more than 50 EUR away from the last price, ${price(row.last)}. Check the sign and the decimals.` : null;
}

export function Power() {
  const grid = useRef<AuGridRef<Product>>(null);
  const box = useRef<HTMLDivElement>(null);
  const market = useRef<Market>(null!);
  market.current ??= new Market();
  const held = useRef(new Map(market.current.rows)).current;
  const calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), []);
  const narrow = useMemo(() => matchMedia(NARROW), []);
  const [running, setRunning] = useState(!calm.matches);
  const [speed, setSpeed] = useState(1);
  const [now, setNow] = useState(market.current.seconds);
  const [area, setArea] = useState('SOL');
  const [text, setText] = useState('');
  const [said, setSaid] = useState<{ text: string; bad?: boolean }>({ text: '14:00–15:00 is 6 MW over its limit. An order to sell 15 MW is waiting.' });
  const [sorted, setSorted] = useState<string | null>(null);
  const live = useRef({ area, sorted, at: 0 });
  live.current.area = area;
  live.current.sorted = sorted;
  const [, bump] = useState(0);
  useEffect(() => onSchemeChange(() => bump((n) => n + 1)), []);
  const scheme = document.documentElement.dataset.theme;
  const finished = market.current.over;

  const theme = useMemo(
    () => siteTheme('normal', {
      rowHeight: 41, headerHeight: 31, fontSize: '16px', cellHorizontalPadding: '8px', cellMarkGutter: '14px', cellMarkSize: '10px', cellMarkInset: '4px', cellMeterHeight: '5px', cellMeterColor: 'var(--power-meter)',
      statusBarHeight: '34px', rangeSelectionBackgroundColor: 'var(--power-range)', rangeSelectionBorderWidth: '1.5px',
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheme],
  );
  const columnDefs = useMemo(() => columns(held, narrow.matches), [held, narrow]);
  const rowData = useMemo(() => [...market.current.rows.values()], []);

  const totals = useMemo(() => document.createElement('span'), []);
  const total = useCallback(() => {
    const rows = [...market.current.rows.values()].filter((r) => live.current.area === 'ALL' || r.area === live.current.area);
    const sum = (f: 'position' | 'result') => rows.reduce((a, r) => a + r[f], 0);
    totals.textContent = `Net position ${megawatts(sum('position'))} MWh. Open P&L ${euros(sum('result'))} EUR.`;
  }, [totals]);
  useEffect(total, [total, area]);
  const statusBar = useMemo(() => ({ left: totals, rowLabel: ({ node }: { node: IRowNode<Product> }) => node.data?.delivery.slice(0, 5) ?? '' }), [totals]);

  const resort = useCallback(() => {
    live.current.at = performance.now();
    for (const [id, row] of market.current.rows) held.set(id, row);
    grid.current?.api?.refreshClientSideRowModel('sort');
  }, [held]);
  const report = useCallback((fills: Fill[]) => {
    const f = fills[fills.length - 1];
    if (f) setSaid({ text: `${clock(market.current.seconds)} ${f.size > 0 ? 'Bought' : 'Sold'} ${Math.abs(f.size)} MW ${f.area} ${f.delivery} at ${price(f.price)}.` });
  }, []);
  const send = useCallback((changed: Product[], traded: string[]) => {
    const api = grid.current?.api;
    api?.applyTransactionAsync({ update: changed }, () => {
      total();
      const rowNodes = traded.map((id) => api.getRowNode(id)).filter((n) => n !== undefined);
      if (rowNodes.length && !calm.matches) api.flashCells({ rowNodes, colIds: ['last'] });
    });
  }, [calm, total]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      const { changed, traded, fills } = market.current.step((TICK_MS / 1000) * speed);
      if (changed.length) send(changed, traded);
      report(fills);
      setNow(market.current.seconds);
      if (market.current.over) setRunning(false);
      const busy = box.current?.matches(':hover') || !!grid.current?.api?.getEditingCells().length;
      if (live.current.sorted && !busy && performance.now() - live.current.at > RESORT_MS) resort();
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [running, speed, send, report, resort]);

  const restart = () => {
    market.current = new Market();
    grid.current?.api?.applyTransaction({ update: [...market.current.rows.values()] });
    resort();
    total();
    setNow(market.current.seconds);
    setRunning(true);
    setSaid({ text: 'The day starts again at 09:42.' });
  };

  const isExternalFilterPresent = useCallback(() => live.current.area !== 'ALL', []);
  const doesExternalFilterPass = useCallback((n: IRowNode<Product>) => n.data?.area === live.current.area, []);
  const choose = (id: string) => {
    live.current.area = id;
    setArea(id);
    const api = grid.current?.api;
    api?.clearCellSelection();
    api?.setColumnsVisible(['areaName'], id === 'ALL');
    // The area column takes the place of the auction price, which Change already measures against.
    api?.setColumnsVisible(['auction'], id !== 'ALL' && !narrow.matches);
    api?.onFilterChanged();
  };
  const onGridReady = ({ api }: { api: GridApi<Product> }) => {
    if (narrow.matches) api.setColumnsVisible(WIDE_ONLY, false);
    api.addCellRange({ startRowIndex: 1, endRowIndex: 5, colIds: ['position'] });
  };
  useEffect(() => {
    const fit = () => grid.current?.api?.setColumnsVisible(live.current.area === 'ALL' ? WIDE_ONLY.filter((c) => c !== 'auction') : WIDE_ONLY, !narrow.matches);
    narrow.addEventListener('change', fit);
    return () => narrow.removeEventListener('change', fit);
  }, [narrow]);

  const validateEdit = useCallback(({ node, colId, newValue }: { node: IRowNode<Product>; colId: string; newValue: unknown }) => check(market.current.rows.get(node.id)!, colId, newValue), []);
  const onCellEditRequest = useCallback((e: CellEditRequestEvent<Product>) => {
    const colId = e.colId as 'limit' | 'order' | 'price';
    const value = (e.newValue as number | null) || (colId === 'price' ? (e.newValue as number | null) : null);
    const { row, fill } = market.current.amend(e.node.id, { [colId]: value });
    send([row], fill ? [row.id] : []);
    if (fill) return report([fill]);
    const side = (row.order ?? 0) > 0 ? 'Buy' : 'Sell';
    setSaid({
      text: colId === 'limit' ? `Limit for ${row.areaName} ${row.delivery} is ${row.limit} MW.`
        : row.order ? `${side} ${Math.abs(row.order)} MW ${row.areaName} ${row.delivery} at ${price(row.price)} is waiting.` : `Order for ${row.areaName} ${row.delivery} canceled.`,
    });
  }, [send, report]);

  return (
    <div className="power">
      <div className="power-bar">
        <p className="power-clock"><strong>{clock(now)}</strong> <span>Delivery 18 June 2026</span></p>
        <div className="power-run">
          <button type="button" onClick={() => (finished ? restart() : setRunning((r) => !r))}>{finished ? 'Start again' : running ? 'Pause' : 'Resume'}</button>
          <label>Speed{' '}
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              {SPEEDS.map((s) => <option key={s} value={s}>{s === 1 ? 'Real time' : `${s} times`}</option>)}
            </select>
          </label>
        </div>
        <div className="power-areas" role="group" aria-label="Market area">
          {[...AREAS, { id: 'ALL', name: 'All areas' }].map((a) => (
            <button key={a.id} type="button" aria-pressed={area === a.id} onClick={() => choose(a.id)}>{a.name}</button>
          ))}
        </div>
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Filter products" aria-label="Filter products" />
      </div>
      <div className="power-grid" ref={box}>
        <AuGrid<Product>
          ref={grid} theme={theme} rowData={rowData} columnDefs={columnDefs} getRowId={getRowId} cellStates={STATES}
          cellSelection statusBar={statusBar} readOnlyEdit suppressHeaderMenuButton quickFilterText={text} tooltipShowDelay={350}
          overlayNoRowsTemplate="No product matches. Clear the filter or choose another area."
          isExternalFilterPresent={isExternalFilterPresent} doesExternalFilterPass={doesExternalFilterPass}
          validateEdit={validateEdit} onCellEditRequest={onCellEditRequest} onCellEditRejected={(e) => setSaid({ text: e.error, bad: true })}
          onSortChanged={(e) => {
            const col = e.sortModel.find((s) => MOVING.has(s.colId))?.colId;
            setSorted(col ?? null);
            if (col) resort();
          }}
          onGridReady={onGridReady}
        />
      </div>
      <div className="power-foot">
        <p role="status" className={said.bad ? 'power-bad' : undefined}>{said.text}</p>
        {sorted && <p className="power-sort">Rows move every 10 seconds at most, and stay still while you point at them. <button type="button" onClick={resort}>Sort now</button></p>}
      </div>
    </div>
  );
}
