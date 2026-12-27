import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuGrid } from '@augrid/react';
import type { AuGridRef } from '@augrid/react';
import type { CellEditorComp, CellEditorParams, CellStateDefs, ColDef, GetContextMenuItemsParams, GridApi, IRowNode, MenuItemDef, PendingValue, RowDragEvent, StatusBarOptions } from '@augrid/core';
import { onSchemeChange, siteTheme } from '../../lib/grid-theme';
import { Board, done, endOf, fixed, moveTo, planned, refuse } from './board';
import { Hatches, hatchesHeight } from './hatches';
import type { Desk } from './hatches';
import { BERTHS, HIGH_WATER, NOW, berthOf, clock, makeDay, readTime, shareCranes, signed, span, stamp, total } from './plan';
import type { Call, Vessel } from './plan';
import { DAYS_SCALE, stripHeader, vesselStrip } from './strip';
import './harbor.css';

const TIGHT = 45; // minutes to spare before a tide window closes
const mark = {
  missed: 'M7 1 H9 V10 H7 Z M7 12 H9 V15 H7 Z',
  tight: 'M8 1.5 L15 14 H1 Z M8 5 L3.6 12.5 H12.4 Z',
  held: 'M4 3 H7 V13 H4 Z M9 3 H12 V13 H9 Z',
  up: 'M8 3 L14 13 L2 13 Z',
  down: 'M8 13 L2 3 L14 3 Z',
  customs: 'M3 7 H13 V14 H3 Z M5 7 V4.5 A3 3 0 0 1 11 4.5 V7 H9.5 V4.5 A1.5 1.5 0 0 0 6.5 4.5 V7 Z',
};
/* Key order is priority. Every state has a shape or a word of its own, so none depends on color. */
const STATES: CellStateDefs = {
  'missed-moving': { mark: mark.missed, markColor: '#8a0018', foreground: '#8a0018', label: 'Would miss its tide' },
  missed: { mark: mark.missed, markColor: 'var(--red)', foreground: 'var(--red)', label: 'Misses its tide' },
  'pending-up': { mark: mark.up, label: 'Later, not dropped yet' },
  'pending-down': { mark: mark.down, label: 'Earlier, not dropped yet' },
  tight: { mark: mark.tight, label: `Less than ${TIGHT} minutes to spare` },
  held: { mark: mark.held, label: 'On hold', hatch: true },
  customs: { mark: mark.customs, label: 'Customs holds' },
  over: { mark: mark.missed, markColor: 'var(--red)', foreground: 'var(--red)', label: 'More reefers than free plugs' },
  pending: { ground: 'var(--yellow)', foreground: '#000' },
  changed: { underline: true },
};
const LEGEND: [string, string][] = [['Misses its tide', mark.missed], ['Under 45 min to spare', mark.tight], ['On hold', mark.held], ['Customs', mark.customs]];

function legend(): HTMLElement {
  const e = document.createElement('span');
  e.className = 'harbor-legend';
  e.innerHTML = `${LEGEND.map(([t, d]) => `<span><svg viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>${t}</span>`).join('')}<span><u>16:40</u> Changed since the plan was published</span>`;
  return e;
}

/** Edits a time as people write it: 14:30, or Tue 02:10. */
class TimeEditor implements CellEditorComp<Vessel> {
  private input = document.createElement('input');
  init(p: CellEditorParams<Vessel>) {
    this.input.className = 'harbor-time';
    this.input.value = p.eventKey ?? stamp(p.value as number);
  }
  getGui = () => this.input;
  getValue = () => readTime(this.input.value) ?? Number.NaN;
  afterGuiAttached() {
    this.input.focus();
    this.input.select();
  }
}

const status = (v: Vessel, c: Call) =>
  v.sailed != null ? 'Sailed' : v.started != null ? (v.hold > 0 ? 'On hold' : 'Working') : v.hold > 0 ? 'On hold' : NOW > v.eta + 60 ? 'At anchor' : c.start - NOW < 120 ? 'Arriving' : 'Due';

const StripHeader = stripHeader(DAYS_SCALE);
const TIMES = ['start', 'finish', 'sails'] as const;

export function Harbor() {
  const grid = useRef<AuGridRef<Vessel>>(null);
  const [board] = useState(() => {
    const { order, published } = makeDay();
    return new Board(order, published);
  });
  const [, repaint] = useState(0);
  const [message, setMessage] = useState('');
  const [scheme, setScheme] = useState(0);
  const theme = useMemo(
    () => siteTheme('normal', { cellMarkGutter: '13px', cellHorizontalPadding: '9px', detailBackgroundColor: 'var(--paper)', rowHeight: 32, headerHeight: 38, cellUnderlineColor: 'var(--ink)', cellHatchColor: 'var(--rule)', rowBorderColor: 'var(--raster)', statusBarFontSize: '14.5px' }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheme],
  );
  const [initial] = useState(() => board.order);

  /** Repaints whatever the plan touches, and keeps an open hatch grid in place. */
  const show = useCallback(() => {
    const api = grid.current?.api;
    if (!api) return;
    api.setGridOption('rowData', board.order);
    const cells: { rowId: string; colId: string }[] = [];
    for (const v of board.order) for (const c of api.getDisplayedColumns()) cells.push({ rowId: v.id, colId: c.getColId() });
    api.refreshCells({ cells });
    desk.open.forEach((h) => h.update());
    repaint((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  const change = useCallback((what: string, fn: () => void) => {
    const missedBefore = board.missed().length;
    const moved = board.change(fn);
    const missed = board.missed().length;
    const tide = missed > missedBefore ? ` ${missed} ships now miss their tide.` : missed < missedBefore ? (missed === 0 ? ' Every ship makes its tide.' : ` ${missedBefore - missed} fewer ${missedBefore - missed === 1 ? 'ship misses its' : 'ships miss their'} tide.`) : '';
    setMessage(`${what} ${moved.length === 0 ? 'No sailing time moves.' : `${moved.length} sailing ${moved.length === 1 ? 'time moves' : 'times move'}.`}${tide}`);
    show();
  }, [board, show]);

  const [desk] = useState<Desk>(() => ({
    board, theme: () => siteTheme('compact', { backgroundColor: 'transparent', oddRowBackgroundColor: 'transparent', headerBackgroundColor: 'transparent', rowBorderColor: 'var(--rule)', cellHorizontalPadding: '9px', borderColor: 'transparent' }), open: new Set(),
    tell: setMessage, edit: (v, what, fn) => change(`${v.name}: ${what}`, fn),
  }));

  useEffect(() => onSchemeChange(() => { setScheme((n) => n + 1); desk.open.forEach((h) => h.restyle()); }), [desk]);

  /* ---------------------------------------------------------------- actions */
  const setCranes = (v: Vessel, n: number) => change(`${v.name} works with ${n} ${n === 1 ? 'crane' : 'cranes'}.`, () => { v.cranes = n; shareCranes(v); });
  const place = (id: string, slot: number, berth?: string) => {
    const v = board.ship(id);
    const at = board.order.indexOf(v);
    const was = v.berth;
    const r = moveTo(board.order, id, slot, berth);
    if ('error' in r) return setMessage(r.error);
    if (r.order.findIndex((x) => x.id === id) === at && r.order[at]!.berth === was) return;
    const to = r.order.find((x) => x.id === id)!.berth;
    const queue = r.order.filter((x) => x.berth === to);
    const i = queue.findIndex((x) => x.id === id);
    change(`${v.name} is ${i === 0 ? 'first' : `after ${queue[i - 1]!.name}`} at ${to.toLowerCase()}.`, () => board.accept(r.order));
  };
  const actions = useRef({ setCranes, place });
  actions.current = { setCranes, place };

  const validateEdit = useCallback(({ node, colId, newValue }: { node: IRowNode<Vessel>; colId: string; newValue: unknown }) => {
    const v = node.data!;
    if (colId === 'berth') return refuse(v, String(newValue));
    if (colId === 'cranes') {
      const has = berthOf(v.berth).cranes.length;
      return Number(newValue) > has ? `${v.berth} has ${has} cranes.` : null;
    }
    if (colId === 'eta' && !Number.isFinite(newValue)) return 'Enter a time as 14:30, or with a day as Tue 02:10.';
    return null;
  }, []);

  const onEdit = useCallback((e: { node: IRowNode<Vessel>; colId: string; newValue: unknown }) => {
    const v = e.node.data!;
    if (e.colId === 'berth' && e.newValue !== v.berth) actions.current.place(v.id, endOf(board.order, String(e.newValue)), String(e.newValue));
    if (e.colId === 'cranes' && Number(e.newValue) !== v.cranes) actions.current.setCranes(v, Number(e.newValue));
    if (e.colId === 'eta' && e.newValue !== v.eta) change(`${v.name} is due ${stamp(e.newValue as number)}.`, () => (v.eta = e.newValue as number));
  }, [board, change]);

  const menu = useCallback((p: GetContextMenuItemsParams<Vessel>): (MenuItemDef<Vessel> | 'separator' | 'copy' | 'csvExport')[] => {
    const v = p.node?.data;
    if (!v) return ['copy', 'csvExport'];
    const { place, setCranes } = actions.current;
    const max = berthOf(v.berth).cranes.length;
    const at = board.order.indexOf(v);
    const left = v.sailed != null;
    const hold = (min: number) => change(min ? `${v.name} is on hold for ${span(min)}.` : `${v.name} is released.`, () => (v.hold = min));
    return [
      { name: 'Add a crane', disabled: left || v.cranes >= max, action: () => setCranes(v, v.cranes + 1) },
      { name: 'Release a crane', disabled: left || v.cranes <= 1, action: () => setCranes(v, v.cranes - 1) },
      'separator',
      { name: 'Hold work', disabled: left, subMenu: [60, 120, 240].map((m) => ({ name: `For ${m / 60} ${m === 60 ? 'hour' : 'hours'}`, checked: v.hold === m, action: () => hold(m) })) },
      { name: 'Release the hold', disabled: v.hold === 0, action: () => hold(0) },
      { name: v.customs ? `Clear ${v.customs} customs ${v.customs === 1 ? 'hold' : 'holds'}` : 'No customs holds', disabled: v.customs === 0, action: () => change(`${v.name}: customs holds cleared.`, () => (v.customs = 0)) },
      'separator',
      { name: 'Serve earlier', disabled: fixed(v) || at === 0, action: () => place(v.id, at - 1) },
      { name: 'Serve later', disabled: fixed(v) || at === board.order.length - 1, action: () => place(v.id, at + 2) },
      { name: 'Move to berth', disabled: fixed(v), subMenu: BERTHS.map((b) => ({ name: b.name, checked: b.name === v.berth, disabled: refuse(v, b.name) != null, shortcut: `${b.length} m`, action: () => place(v.id, endOf(board.order, b.name), b.name) })) },
      'separator', 'copy', 'csvExport',
    ];
  }, [board, change]);

  /* --------------------------------------------------------------- dragging */
  const lastDrop = useRef('');
  /** The slot a drop means, counted in ships: open hatch grids take up slots of their own. */
  const slotOf = (e: RowDragEvent<Vessel>) => {
    const over = e.overNode;
    if (!over) return -1;
    const i = board.order.findIndex((v) => v.id === over.data!.id);
    if (over.detail) return i + 1;
    if (e.overIndex < e.api.getDisplayedRowCount() - 1) return i;
    // The last row reports the same index for a drop before and after it.
    const box = document.querySelector(`.harbor-grid [data-au-row-id="${over.id}"]`)?.getBoundingClientRect();
    return box && e.y > box.top + box.height / 2 ? i + 1 : i;
  };
  const clear = (api: GridApi<Vessel>) => {
    lastDrop.current = '';
    board.preview = null;
    api.clearPendingValues();
  };
  const onDragMove = useCallback((e: RowDragEvent<Vessel>) => {
    const slot = slotOf(e);
    const key = `${e.node.id}:${slot}`;
    if (key === lastDrop.current) return;
    lastDrop.current = key;
    const r = moveTo(board.order, e.node.id, slot);
    if ('error' in r) {
      board.preview = null;
      e.api.clearPendingValues();
      setMessage(r.error);
      return;
    }
    const now = board.plan;
    // Schedule on the copies, then list every cell that would change.
    const next = new Board(r.order, board.published).plan;
    board.preview = next;
    const entries: PendingValue[] = [];
    for (const v of r.order) {
      const a = now[v.id]!;
      const b = next[v.id]!;
      const put = (colId: string, value: unknown, from: unknown) => value !== from && entries.push({ rowId: v.id, colId, value, from });
      for (const t of TIMES) put(t, b[t], a[t]);
      put('spare', board.spare(v.id, next), board.spare(v.id, now));
      put('berth', v.berth, board.ship(v.id).berth);
      put('cranes', v.cranes, board.ship(v.id).cranes);
      if (a.start !== b.start || a.sails !== b.sails) entries.push({ rowId: v.id, colId: 'clock', value: b, from: a });
    }
    e.api.setPendingValues(entries);
    const moved = board.order.filter((v) => now[v.id]!.sails !== next[v.id]!.sails).length;
    const missed = board.missed(next).length;
    setMessage(entries.length === 0 ? 'Nothing changes here.' : `Drop to move ${moved} sailing ${moved === 1 ? 'time' : 'times'}. ${missed === 0 ? 'Every ship makes its tide.' : `${missed} ${missed === 1 ? 'ship misses its' : 'ships miss their'} tide.`}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);
  const onDragEnd = useCallback((e: RowDragEvent<Vessel>) => {
    const slot = slotOf(e);
    clear(e.api);
    setMessage('');
    if (slot >= 0) actions.current.place(e.node.id, slot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);
  const onDragLeave = useCallback((e: RowDragEvent<Vessel>) => { clear(e.api); setMessage(''); }, [board]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------------------------------------------------------- columns */
  const columnDefs = useMemo<ColDef<Vessel>[]>(() => {
    const call = (v: Vessel) => board.view[v.id]!;
    const old = (v: Vessel) => board.published[v.id]!;
    const late = (v: Vessel) => (board.spare(v.id) ?? 0) < 0;
    const time = (key: (typeof TIMES)[number], headerName: string): ColDef<Vessel> => ({
      colId: key, headerName, width: 107, cellDataType: 'number',
      valueGetter: (p) => board.plan[p.data!.id]![key],
      valueFormatter: (p) => stamp(p.value as number),
      cellState: ({ data, value, pending }) => [
        ...(key === 'sails' && late(data!) ? [pending ? 'missed-moving' : 'missed'] : []),
        ...(!pending && Math.abs((value as number) - old(data!)[key]) > 0 ? ['changed'] : []),
      ],
      tooltipValueGetter: ({ data, value, pending }) => pending ? `Now ${stamp(pending.from as number)}` : value === old(data!)[key] ? null : `Published as ${stamp(old(data!)[key])}`,
    });
    return [
      { field: 'name', headerName: 'Ship', width: 170, pinned: 'left', lockPinned: true, rowDrag: true, tooltipValueGetter: ({ data }) => lastDrop.current ? null : `${data!.id}, ${data!.length} m, draft ${data!.draft.toFixed(1)} m` },
      { field: 'berth', headerName: 'Berth', width: 84, editable: (p) => !fixed(p.data!), cellEditor: 'select', cellEditorParams: { values: BERTHS.map((b) => b.name) } },
      { colId: 'status', headerName: 'Status', width: 100, valueGetter: (p) => status(p.data!, board.plan[p.data!.id]!), cellState: ({ data }) => (data!.hold > 0 && data!.sailed == null ? 'held' : null) },
      {
        colId: 'moves', headerName: 'Moves made', width: 186, cellDataType: 'number', valueGetter: (p) => done(p.data!),
        valueFormatter: (p) => (p.data ? `${(p.value as number).toLocaleString('en')} of ${planned(p.data).toLocaleString('en')}` : ''),
        sparkline: { type: 'bullet', target: (p) => planned(p.data as Vessel), domain: [0, 2000], showValue: 'value', valueWidth: 92, positiveColor: 'var(--harbor-done)' },
      },
      { field: 'cranes', headerName: 'Cranes', width: 80, cellDataType: 'number', editable: (p) => p.data!.sailed == null, cellEditor: 'select', cellEditorParams: { values: [1, 2, 3, 4] } },
      { field: 'eta', headerName: 'Due', width: 107, cellDataType: 'number', editable: (p) => !fixed(p.data!), cellEditor: TimeEditor, valueParser: (p) => p.newValue, valueFormatter: (p) => stamp(p.value as number), cellState: ({ data }) => (data!.eta !== etas[data!.id] ? 'changed' : null) },
      time('start', 'Starts'),
      time('finish', 'Finishes'),
      time('sails', 'Sails'),
      {
        colId: 'spare', headerName: 'To spare', headerTooltip: 'Time between ready to sail and the close of the booked tide window', width: 96, cellDataType: 'number',
        valueGetter: (p) => board.spare(p.data!.id, board.plan),
        valueFormatter: (p) => (p.value == null ? (p.data?.sailed != null ? '' : 'Any tide') : `${(p.value as number) < 0 ? '\u2212' : ''}${span(p.value as number)}`),
        cellClassRules: { 'harbor-quiet': (p) => p.value == null },
        cellState: ({ value, pending }) => (value == null ? null : (value as number) < 0 ? (pending ? 'missed-moving' : 'missed') : (value as number) < TIGHT ? 'tight' : null),
      },
      {
        colId: 'clock', headerName: 'Time', flex: 1, minWidth: 270, headerComponent: StripHeader,
        valueGetter: (p) => board.plan[p.data!.id], valueFormatter: () => '',
        cellRenderer: (p) => vesselStrip(p, old(p.data!).window, late(p.data!)),
        tooltipValueGetter: ({ data }) => { const c = call(data!); const w = old(data!).window; return `Alongside ${stamp(c.berthed)}\nFinishes ${stamp(c.finish)}\nSails ${stamp(c.sails)}${w && data!.sailed == null ? `\nBooked tide ${stamp(w.from)} to ${stamp(w.to)}` : ''}`; },
      },
      { colId: 'change', headerName: 'Later by', headerTooltip: 'Sailing time against the published plan', width: 98, cellDataType: 'number', valueGetter: (p) => board.plan[p.data!.id]!.sails - old(p.data!).sails, valueFormatter: (p) => signed(p.value as number) },
      {
        colId: 'reefers', headerName: 'Reefers', headerTooltip: 'Reefers for the yard. The bar shows the share of free plugs behind the berth.', width: 88, cellDataType: 'number',
        valueGetter: (p) => total(p.data!, (w) => w.reefers), cellMeter: ({ data, value }) => (data!.sailed != null ? null : (value as number) / berthOf(data!.berth).plugs),
        cellState: ({ data, value }) => (data!.sailed == null && (value as number) > berthOf(data!.berth).plugs ? 'over' : null),
        tooltipValueGetter: ({ data }) => `${berthOf(data!.berth).plugs} free plugs behind ${data!.berth.toLowerCase()}`,
      },
      { field: 'customs', headerName: 'Customs', headerTooltip: 'Containers held by customs', width: 92, cellDataType: 'number', valueFormatter: (p) => (p.value ? String(p.value) : ''), cellState: ({ value }) => (value ? 'customs' : null) },
      { field: 'draft', headerName: 'Draft', width: 82, cellDataType: 'number', valueFormatter: (p) => `${(p.value as number).toFixed(1)} m` },
      { field: 'length', headerName: 'Length', width: 86, cellDataType: 'number', valueFormatter: (p) => `${p.value} m` },
    ];
  }, [board]);
  const [etas, setEtas] = useState(() => Object.fromEntries(board.order.map((v) => [v.id, v.eta])));

  const rowClassRules = useMemo(() => ({
    'harbor-first': ({ data, node }: { data: Vessel | undefined; node: IRowNode<Vessel> }) => { const i = board.order.indexOf(data!); return !node.detail && i > 0 && board.order[i - 1]!.berth !== data!.berth; },
    'harbor-sailed': ({ data }: { data: Vessel | undefined }) => data?.sailed != null,
  }), [board]);
  const statusBar = useMemo<StatusBarOptions<Vessel>>(() => ({ aggregates: ['sum', 'count'], right: legend() }), []);

  const go = (id: string) => {
    const api = grid.current?.api;
    const node = api?.getRowNode(id);
    if (!api || !node) return;
    node.setSelected(true);
    node.setExpanded(true);
    api.ensureNodeVisible(node, 'middle');
    api.setFocusedCell(node.rowIndex, 'cranes');
  };
  const onReady = useCallback(({ api }: { api: GridApi<Vessel> }) => {
    const node = board.missed()[0] && api.getRowNode(board.missed()[0]!.id);
    node?.setSelected(true);
    if (window.innerWidth > 700) node?.setExpanded(true);
  }, [board]);

  const missed = board.missed();
  const tight = board.order.filter((v) => { const s = board.spare(v.id, board.plan); return s != null && s >= 0 && s < TIGHT; });
  const undo = () => { board.undo(); setMessage('Last change undone.'); show(); };
  const publish = () => {
    const n = missed.length;
    board.publish();
    setEtas(Object.fromEntries(board.order.map((v) => [v.id, v.eta])));
    setMessage(`Plan published at ${clock(NOW)}.${n ? ` ${n} tide ${n === 1 ? 'window' : 'windows'} booked again.` : ''}`);
    show();
  };

  return (
    <div className="harbor">
      <div className="harbor-bar">
        <p className="harbor-now"><strong>{clock(NOW)}</strong><span>Monday 14 September 2026<br />High water {clock(HIGH_WATER.at)}, {HIGH_WATER.height.toFixed(1)} m</span></p>
        <div className="harbor-issues">
          {missed.map((v) => <button key={v.id} type="button" className="harbor-issue" onClick={() => go(v.id)}><b>{v.name}</b> misses its tide by {span(board.spare(v.id, board.plan)!)}</button>)}
          {tight.map((v) => <button key={v.id} type="button" className="harbor-issue harbor-soft" onClick={() => go(v.id)}><b>{v.name}</b> has {span(board.spare(v.id, board.plan)!)} to spare</button>)}
          {missed.length + tight.length === 0 && <p>Every ship makes its tide.</p>}
        </div>
        <div className="harbor-acts">
          <button type="button" disabled={board.steps === 0} onClick={undo}>Undo</button>
          <button type="button" className="harbor-main" onClick={publish}>Publish plan</button>
        </div>
      </div>
      <p className="harbor-message" role="status">{message || 'Drag a ship to change the service order, or right-click it to add a crane, hold work, or change berth.'}</p>
      <div className="harbor-grid">
        <AuGrid<Vessel>
          ref={grid}
          theme={theme}
          columnDefs={columnDefs}
          defaultColDef={DEFAULTS}
          rowData={initial}
          getRowId={getRowId}
          context={desk}
          cellStates={STATES}
          rowClassRules={rowClassRules}
          rowSelection="singleRow"
          cellSelection
          masterDetail
          detailCellRenderer={Hatches}
          detailRowHeight={detailHeight}
          readOnlyEdit
          validateEdit={validateEdit}
          onCellEditRequest={onEdit}
          onCellEditRejected={(e) => setMessage(e.error)}
          getContextMenuItems={menu}
          rowDragText={dragText}
          onRowDragMove={onDragMove}
          onRowDragEnd={onDragEnd}
          onRowDragLeave={onDragLeave}
          statusBar={statusBar}
          onGridReady={onReady}
        />
      </div>
    </div>
  );
}

const DEFAULTS: ColDef<Vessel> = { sortable: false, suppressHeaderMenuButton: true };
const getRowId = (p: { data: Vessel }) => p.data.id;
const detailHeight = (p: { data: Vessel | undefined }) => hatchesHeight(p.data);
const dragText = (n: IRowNode<Vessel>) => n.data!.name;
