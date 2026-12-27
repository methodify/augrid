/**
 * The timetable and the train graph: one set of numbers, drawn twice. Beside
 * the table, each row's rule carries on as that station's line in the graph.
 * On a phone the graph sits under the table and follows the trains in view.
 */
import { createGrid, type CellEditorComp, type CellEditorParams, type CellEditRequestEvent, type PendingValue } from '@augrid/core';
import { siteTheme } from '../lib/grid-theme';
import { ORIGINAL, STATIONS, TRAINS, calls, reschedule, toMinutes, toTime, type Times } from './railway';

const $ = <T extends Element>(sel: string) => document.querySelector<T>(sel)!;
const host = $<HTMLElement>('#timetable');
const graph = $<SVGSVGElement>('#graph');
const say = $<HTMLElement>('#say');
const applyButton = $<HTMLButtonElement>('#apply');
const discardButton = $<HTMLButtonElement>('#discard');
const log = $<HTMLOListElement>('#requests');

const phone = matchMedia('(max-width: 759px)');
const ROW = phone.matches ? 30 : 34;
const HEAD = 58;
const COLUMN = 65;

let stored: Times = ORIGINAL.map((t) => [...t]);
let now: Times = stored;
const edits = new Map<string, number>();
let applied = false;

/* ---------- the grid ---------- */
interface Stop extends Record<string, unknown> { id: string; s: number; station: string; }
const toRows = (times: Times): Stop[] =>
  STATIONS.map((station, s) => ({ id: `s${s}`, s, station, ...Object.fromEntries(TRAINS.map((t, i) => [t.id, times[i]![s]])) }));

/** Set while a drag on the graph commits through the grid, so it takes the same path as typing. */
let handed: number | null = null;
class TimeEditor implements CellEditorComp<Stop> {
  private input = document.createElement('input');
  private typed = false;
  init(p: CellEditorParams<Stop>): void {
    this.input.className = 'au-editor-input';
    this.input.inputMode = 'numeric';
    this.input.setAttribute('aria-label', 'Departure time');
    this.typed = p.eventKey?.length === 1;
    this.input.value = handed !== null ? toTime(handed) : this.typed ? p.eventKey! : toTime(p.value as number);
  }
  getGui() { return this.input; }
  getValue() { return this.input.value; }
  afterGuiAttached() {
    if (handed !== null) return;
    this.input.focus();
    if (!this.typed) this.input.select();
  }
}

host.replaceChildren();
const api = createGrid<Stop>(host, {
  columnDefs: [
    { field: 'station', headerName: 'Station', width: phone.matches ? 154 : 164, pinned: 'left', lockPinned: true, cellClass: 'station' },
    ...TRAINS.map((t, i) => ({
      field: t.id,
      headerName: t.no,
      headerOverline: t.express ? 'Express' : 'Stopping',
      width: COLUMN,
      cellDataType: false as const,
      headerClass: t.express ? 'express' : undefined,
      cellClass: (p: { data?: Stop }) => [t.express ? 'express' : '', calls(i, p.data!.s) ? '' : 'pass'].filter(Boolean),
      editable: (p: { data?: Stop }) => calls(i, p.data!.s),
      cellEditor: TimeEditor,
      valueParser: (p: { newValue: unknown; oldValue: unknown }) => toMinutes(p.newValue) ?? p.oldValue,
      valueFormatter: (p: { data?: Stop; value: unknown }) => (calls(i, p.data!.s) ? toTime(p.value as number) : '|'),
    })),
  ],
  defaultColDef: { resizable: false, sortable: false, suppressMovable: true, suppressHeaderMenuButton: true },
  rowData: toRows(stored),
  getRowId: (p) => p.data.id,
  readOnlyEdit: true,
  cellSelection: true,
  suppressContextMenu: true,
  cellStates: { pending: { ground: 'var(--sheet-lift)', foreground: '#000', label: 'Moved, not saved' } },
  onCellEditRequest: (e) => {
    const minutes = toMinutes(typeof e.newValue === 'number' ? toTime(e.newValue) : e.newValue);
    if (minutes === null) return;
    record(e, minutes);
    edits.set(`${TRAINS.findIndex((t) => t.id === e.colId)},${e.node.data!.s}`, minutes);
    applied = false;
    update();
  },
  onCellFocused: (e) => ring(e.colId, e.rowIndex ?? -1),
  onBodyScroll: () => follow(),
  theme: siteTheme('normal', {
    backgroundColor: 'var(--sheet)', oddRowBackgroundColor: 'var(--sheet)', headerBackgroundColor: 'var(--sheet)',
    foregroundColor: 'var(--sheet-ink)', headerForegroundColor: 'var(--sheet-ink)', headerOverlineColor: 'inherit',
    borderColor: 'var(--sheet-ink)', rowBorderColor: 'var(--sheet-rule)', rowHoverColor: 'var(--sheet-hover)', pinnedColumnBorderColor: 'transparent',
    inputBackgroundColor: 'var(--sheet-lift)', focusBorderColor: 'var(--sheet-ink)',
    rangeSelectionBorderColor: 'var(--sheet-ink)', rangeSelectionBackgroundColor: 'rgba(255, 255, 255, 0.28)',
    fontSize: '17px', cellHorizontalPadding: '9px', headerOverlineFontSize: '13px', headerOverlineFontWeight: 500,
    rowHeight: ROW, headerHeight: HEAD - 12,
  }),
});
const viewport = host.querySelector<HTMLElement>('.au-body-center-vp')!;

/** Commit a time through the grid, as if it had been typed. */
function commit(t: number, s: number, minutes: number): void {
  if (minutes === stored[t]![s]) return void (edits.delete(`${t},${s}`), update()); // no change, so the grid wouldn't ask
  handed = minutes;
  api.startEditingCell({ rowIndex: s, colId: TRAINS[t]!.id });
  api.stopEditing();
  handed = null;
}

/* ---------- what the code receives ---------- */
function record(e: CellEditRequestEvent<Stop>, minutes: number): void {
  log.querySelector('.empty')?.remove();
  const li = document.createElement('li');
  const field = (name: string, value: string | number, kind: 's' | 'n', note?: string) => {
    const row = document.createElement('span');
    const v = document.createElement('span');
    v.className = `lit-${kind}`;
    v.textContent = kind === 's' ? `'${value}'` : String(value);
    row.append(`  ${name}: `, v, ',');
    if (note) {
      const c = document.createElement('span');
      c.className = 'lit-c';
      c.textContent = ` // ${note}`;
      row.append(c);
    }
    return row;
  };
  const full = document.createElement('span');
  full.className = 'full';
  full.append(
    'cellEditRequest {',
    field('node.id', e.node.id, 's', e.node.data!.station),
    field('colId', e.colId, 's', `train ${TRAINS.find((t) => t.id === e.colId)!.no}`),
    field('oldValue', Number(e.oldValue), 'n', toTime(Number(e.oldValue))),
    field('newValue', minutes, 'n', toTime(minutes)),
    field('source', e.source, 's'),
    '}',
  );
  const short = document.createElement('span');
  short.className = 'short';
  short.textContent = `Before that: '${e.node.id}', '${e.colId}', ${e.oldValue} to ${minutes}`;
  li.append(full, short);
  log.prepend(li);
  while (log.children.length > 4) log.lastElementChild!.remove();
}

/* ---------- the graph ---------- */
const el = (name: string, attrs: Record<string, string | number> = {}, text?: string) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (text !== undefined) e.textContent = text;
  return e;
};
interface TrainMarks { group: Element; was: Element; lift: Element; line: Element; no: Element; stops: ([Element, Element] | null)[]; }
let marks: TrainMarks[] = [];
let ringMark: Element;
let timeMark: Element;
let ticks: Element;
let width = 0;
/** Station spacing, top margin, and left margin; `from` and `span` are the minutes shown. */
let step = 0, head = 0, left = 0, from = 0, span = 0;
let following = false;
const x = (m: number) => left + ((m - from) / span) * (width - left);
const y = (s: number) => head + (s + 1) * step - 0.5;

function build(): void {
  width = graph.clientWidth;
  const compact = phone.matches;
  following = compact || width < 420;
  [step, head, left] = compact ? [15, 26, 118] : [ROW, HEAD, following ? 10 : 26];
  const bottom = head + STATIONS.length * step;
  graph.setAttribute('viewBox', `0 0 ${width} ${bottom + 8}`);
  graph.replaceChildren();
  const clip = el('clipPath', { id: 'graph-window' });
  clip.append(el('rect', { x: following ? left - (compact ? 0 : 10) : 0, y: 0, width, height: bottom + 8 }));
  ticks = el('g', { 'clip-path': 'url(#graph-window)' });
  graph.append(clip, ticks, el('line', { class: 'head', x1: 0, x2: width, y1: head - 0.5, y2: head - 0.5 }));
  STATIONS.forEach((name, s) => {
    graph.append(el('line', { class: 'station', x1: 0, x2: width, y1: y(s), y2: y(s) }));
    if (compact && (s === 0 || s === 4 || s === 10)) graph.append(el('text', { class: 'where', x: 20, y: y(s) - 4 }, name));
  });
  const trains = el('g', { 'clip-path': 'url(#graph-window)' });
  marks = TRAINS.map((t, i) => {
    const group = el('g', { class: `train${t.express ? ' express' : ''}`, style: `--i:${i}` });
    const was = el('path', { class: 'was' });
    const lift = el('path', { class: 'lift' });
    const line = el('path', { class: 'line', pathLength: 1 });
    const no = el('text', { class: 'no', 'text-anchor': t.express ? 'end' : 'middle' }, t.no);
    group.append(was, lift, line, no);
    const stops = STATIONS.map((_, s): [Element, Element] | null => {
      if (!calls(i, s)) return null;
      const dot = el('circle', { class: 'stop', r: compact ? (t.express ? 3 : 2.2) : t.express ? 4.2 : 3.2 });
      const hit = el('circle', { class: 'hit', r: compact ? 12 : 11, 'data-t': i, 'data-s': s });
      group.append(dot, hit);
      return [dot, hit];
    });
    trains.append(group);
    return { group, was, lift, line, no, stops };
  });
  ringMark = el('circle', { class: 'ring', r: compact ? 7 : 9, visibility: 'hidden' });
  timeMark = el('text', { class: 'moved', visibility: 'hidden' });
  trains.append(ringMark);
  graph.append(trains, timeMark);
  follow(true);
}

/** Point the graph at the trains the table is showing. */
function follow(force = false): void {
  if (!graph.isConnected || !marks.length) return;
  if (!following) {
    if (force) { from = 380; span = 240; drawTicks(); draw(); }
    return;
  }
  const at = viewport.scrollLeft / COLUMN;
  const i = Math.min(Math.floor(at), TRAINS.length - 2);
  const first = ORIGINAL[i]![0]! + (ORIGINAL[i + 1]![0]! - ORIGINAL[i]![0]!) * Math.min(1, at - i);
  span = 132;
  from = Math.min(first - 7, 600 - span + 12);
  const shown = viewport.clientWidth / COLUMN;
  marks.forEach((m, k) => m.group.classList.toggle('away', k < at - 0.6 || k > at + shown - 0.5));
  drawTicks();
  draw();
}
function drawTicks(): void {
  ticks.replaceChildren();
  const bottom = head + STATIONS.length * step;
  for (let m = Math.ceil(from / 10) * 10; m <= from + span; m += 10) {
    const kind = m % 60 === 0 ? 'hour' : m % 30 === 0 ? 'half' : 'ten';
    ticks.append(el('line', { class: kind, x1: x(m), x2: x(m), y1: head - (kind === 'ten' ? 0 : 7), y2: bottom }));
    if (kind !== 'ten' && x(m) < width - 24 && x(m) > left - 8 + (following ? 18 : 0)) ticks.append(el('text', { class: `at ${kind}`, x: x(m), y: head - (step < 20 ? 10 : 16), 'text-anchor': 'middle' }, toTime(m)));
  }
}
const path = (times: number[], start = 0) => times.slice(start).map((m, k) => `${k ? 'L' : 'M'}${x(m).toFixed(1)} ${y(start + k)}`).join('');
function draw(): void {
  marks.forEach((mark, i) => {
    const times = now[i]!;
    const base = stored[i]!;
    const first = times.findIndex((m, s) => m !== base[s]);
    mark.line.setAttribute('d', path(times));
    mark.was.setAttribute('d', first < 0 ? '' : path(base, Math.max(0, first - 1)));
    mark.lift.setAttribute('d', first < 0 ? '' : path(times, Math.max(0, first - 1)));
    mark.no.setAttribute('x', String(x(times[0]!) + (TRAINS[i]!.express ? 2 : 0)));
    mark.no.setAttribute('y', String(y(0) - (step < 20 ? 4.5 : 11)));
    mark.stops.forEach((pair, s) => pair?.forEach((c) => { c.setAttribute('cx', String(x(times[s]!))); c.setAttribute('cy', String(y(s))); }));
  });
  if (focused) ring(TRAINS[focused[0]]!.id, focused[1]);
}

/* ---------- one change, both drawings ---------- */
function update(): void {
  now = reschedule(stored, edits);
  const moved: PendingValue[] = [];
  TRAINS.forEach((t, i) => STATIONS.forEach((_, s) => {
    if (now[i]![s] !== stored[i]![s]) moved.push({ rowId: `s${s}`, colId: t.id, value: now[i]![s], from: stored[i]![s] });
  }));
  if (moved.length) api.setPendingValues(moved);
  else api.clearPendingValues();
  const { count } = api.getPendingSummary();
  applyButton.disabled = count === 0;
  discardButton.disabled = count === 0 && !applied;
  discardButton.textContent = applied ? 'Restore timetable' : 'Discard';
  const last = [...edits.keys()].pop();
  if (count && last) {
    const [t, s] = last.split(',').map(Number) as [number, number];
    const rest = count - 1;
    const trains = new Set(moved.map((m) => m.colId)).size;
    say.textContent = `Train ${TRAINS[t]!.no} leaves ${STATIONS[s]} at ${toTime(now[t]![s]!)}, not ${toTime(stored[t]![s]!)}. ` +
      (rest ? `${rest} more ${rest === 1 ? 'time moves' : 'times move'} with it${trains > 1 ? `, on ${trains} trains` : ''}. ` : '') + 'Nothing is saved yet.';
  } else {
    say.textContent = applied ? 'Applied. These are the stored times now.' : 'Every time shown is the stored one. Type a new time in a cell, or drag a stop on the graph.';
  }
  draw();
}
const store = (times: Times) => {
  stored = times.map((t) => [...t]);
  edits.clear();
  api.applyTransaction({ update: toRows(stored) });
};
applyButton.addEventListener('click', () => { store(now); applied = true; update(); });
discardButton.addEventListener('click', () => { if (applied) store(ORIGINAL); edits.clear(); applied = false; update(); });

/* Pointing at a column lights its train. Focusing a cell rings its stop. */
let lit = -1;
const light = (i: number) => {
  if (i === lit) return;
  lit = i;
  graph.classList.toggle('dim', i >= 0);
  marks.forEach((m, k) => m.group.classList.toggle('lit', k === i));
};
host.addEventListener('mouseover', (e) => {
  const cell = (e.target as Element).closest<HTMLElement>('[data-au-col], [data-au-header-col]');
  light(TRAINS.findIndex((t) => t.id === (cell?.dataset.auCol ?? cell?.dataset.auHeaderCol)));
});
host.addEventListener('mouseleave', () => light(-1));
let focused: [number, number] | null = null;
function ring(colId: string | null, s: number): void {
  const t = TRAINS.findIndex((k) => k.id === colId);
  focused = t < 0 || s < 0 || !calls(t, s) ? null : [t, s];
  ringMark?.setAttribute('visibility', focused ? 'visible' : 'hidden');
  if (!focused) return;
  ringMark?.setAttribute('cx', String(x(now[t]![s]!)));
  ringMark?.setAttribute('cy', String(y(s)));
}

/* Drag a stop along its station line. The table previews as you go; letting go sends the request. */
graph.addEventListener('pointerdown', (e) => {
  const hit = (e.target as Element).closest<SVGElement>('.hit');
  if (!hit || !e.isPrimary) return;
  e.preventDefault();
  const t = Number(hit.dataset.t);
  const s = Number(hit.dataset.s);
  const key = `${t},${s}`;
  const before = edits.get(key);
  const origin = graph.getBoundingClientRect().left;
  let to = now[t]![s]!;
  let went = false;
  graph.setPointerCapture(e.pointerId);
  graph.classList.add('dragging');
  const move = (p: PointerEvent) => {
    const m = Math.min(580, Math.round(from + ((p.clientX - origin - left) / (width - left)) * span));
    if (m === to) return;
    went = true;
    edits.delete(key);
    edits.set(key, m);
    applied = false;
    update();
    to = now[t]![s]!;
    timeMark.textContent = toTime(to);
    timeMark.setAttribute('x', String(Math.min(x(to) + 12, width - 50)));
    timeMark.setAttribute('y', String(Math.max(16, y(s) - 10)));
    timeMark.setAttribute('visibility', 'visible');
  };
  const end = (p: PointerEvent) => {
    graph.classList.remove('dragging');
    timeMark.setAttribute('visibility', 'hidden');
    graph.removeEventListener('pointermove', move);
    graph.removeEventListener('pointerup', end);
    graph.removeEventListener('pointercancel', end);
    if (!went) return;
    if (p.type === 'pointercancel') {
      if (before === undefined) edits.delete(key);
      else edits.set(key, before);
      return update();
    }
    commit(t, s, to);
  };
  graph.addEventListener('pointermove', move);
  graph.addEventListener('pointerup', end);
  graph.addEventListener('pointercancel', end);
});

/* ---------- start with one late train ---------- */
build();
if (viewport.scrollWidth > viewport.clientWidth) viewport.scrollLeft = COLUMN * 3;
// Inert while it runs, so the page doesn't open with focus in the table.
host.inert = true;
commit(3, 4, toMinutes('08:02')!);
host.inert = false;
new ResizeObserver(() => { if (graph.clientWidth !== width) build(); }).observe(graph);

// The one movement nobody asked for: the morning's trains are drawn once, in order of departure.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  graph.classList.add('drawing');
  setTimeout(() => graph.classList.remove('drawing'), 1900);
}
