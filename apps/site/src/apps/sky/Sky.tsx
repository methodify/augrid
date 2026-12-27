import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { AuGrid } from '@augrid/react';
import type { AuGridRef } from '@augrid/react';
import type { CellRendererParams, ColDef, ColumnStateItem, GridApi, IRowNode, SideBarDef, StatusBarOptions } from '@augrid/core';
import { onSchemeChange, siteTheme } from '../../lib/grid-theme';
import { Plot, colorMagnitude, skyMap } from './plot';
import type { Projection } from './plot';
import { RangeFilter } from './rangeFilter';
import type { RangeParams } from './rangeFilter';
import { CLASSES, COUNT, SIZES, degrees, fixed, hours, lightCurve, makeStars, three, tint } from './stars';
import type { Star } from './stars';
import './sky.css';

const SAVED = 'augrid-demo-sky-columns-1';
type Grouping = 'none' | 'constellation' | 'spectral';
const GROUPS: [Grouping, string][] = [['none', 'No groups'], ['constellation', 'Constellation'], ['spectral', 'Class']];

const rgb = (color: number) => `rgb(${tint(color).map(Math.round).join(' ')})`;
/** A strip of night sky with the star on it: its true color, and larger for giants. */
function starCell(p: CellRendererParams<Star>): HTMLElement | null {
  const s = p.data;
  if (!s) return null;
  const e = document.createElement('span');
  e.className = 'sky-star';
  const night = document.createElement('i');
  const disk = document.createElement('b');
  const d = s.size === 'Supergiant' ? 17 : s.size === 'Giant' ? 12 : 7;
  disk.style.width = disk.style.height = `${d}px`;
  disk.style.background = rgb(s.color);
  night.append(disk);
  e.append(night, s.type);
  return e;
}
const CLASS_COLOR: Record<string, number> = { O: -0.32, B: -0.17, A: 0.08, F: 0.43, G: 0.7, K: 1.12, M: 1.62 };
function groupKey(p: CellRendererParams<Star>): HTMLElement | null {
  if (p.data) return Object.assign(document.createElement('span'), { textContent: p.data.name });
  const key = p.valueFormatted;
  if (!(key in CLASS_COLOR)) return null;
  const e = document.createElement('span');
  e.className = 'sky-class';
  const disk = document.createElement('b');
  disk.style.background = rgb(CLASS_COLOR[key]!);
  const night = document.createElement('i');
  night.append(disk);
  e.append(night, `Class ${key}`);
  return e;
}

const isGrouped = (api: GridApi<Star>) => api.getColumns().some((c) => c.isRowGroupActive());
/** Says what a group row shows, only while there are groups. */
const total = (aggFunc: string, headerOverline: string): ColDef<Star> => ({ aggFunc, headerOverline: ({ api }) => (isGrouped(api) ? headerOverline : null) });
const range = (from: number, to: number, unit = '', log = false): ColDef<Star> => ({ filter: RangeFilter, filterParams: { from, to, unit, log } satisfies RangeParams });
const n = (digits: number) => (p: { value: unknown }) => (typeof p.value === 'number' ? fixed(p.value, digits) : '');
const COLUMNS: ColDef<Star>[] = [
  { field: 'name', headerName: 'Star', width: 102, pinned: 'left', suppressQuickFilter: false },
  { field: 'type', headerName: 'Type', headerTooltip: 'Spectral class, subtype, and luminosity class', width: 108, cellRenderer: starCell, suppressQuickFilter: false, comparator: (_a, _b, x, y) => x.data!.step - y.data!.step },
  { field: 'constellation', headerName: 'Constellation', width: 138, filter: 'set', suppressQuickFilter: false },
  { field: 'magnitude', headerName: 'Magnitude', headerTooltip: 'Apparent visual magnitude: lower is brighter', width: 138, cellDataType: 'number', valueFormatter: n(2), sort: 'asc', ...total('min', 'brightest'), ...range(-1.5, 9) },
  { field: 'distance', headerName: 'Distance', headerTooltip: 'Light years', width: 106, cellDataType: 'number', valueFormatter: (p) => (typeof p.value === 'number' ? `${three(p.value)} ly` : ''), ...total('avg', 'average'), ...range(4, 10500, 'ly', true) },
  { field: 'luminosity', headerName: 'Luminosity', headerTooltip: 'Total light, in suns', width: 132, cellDataType: 'number', valueFormatter: (p) => (typeof p.value === 'number' ? `${three(p.value)} L\u2609` : ''), ...total('max', 'highest'), ...range(0.001, 3e6, 'L\u2609', true) },
  {
    colId: 'curve', headerName: 'Light curve', headerTooltip: 'Two cycles, brighter is up. Every star has the same scale of one magnitude.', width: 136, sortable: false,
    valueGetter: (p) => (p.data ? lightCurve(p.data) : null), valueFormatter: (p) => (typeof p.value === 'number' ? `${fixed(p.value, 2)} mag` : ''),
    sparkline: { type: 'line', domain: [-0.52, 0.52], lineWidth: 1.4, color: 'var(--ink)', padding: 3 },
  },
  { field: 'variable', headerName: 'Variability', width: 146, filter: 'set', suppressQuickFilter: false },
  { field: 'amplitude', headerName: 'Varies by', headerTooltip: 'Magnitudes from brightest to faintest', width: 106, cellDataType: 'number', valueFormatter: n(2), ...total('max', 'highest'), ...range(0, 1, 'mag') },
  { field: 'period', headerName: 'Period', width: 104, cellDataType: 'number', valueFormatter: (p) => (typeof p.value === 'number' ? `${three(p.value)} d` : '') },
  { field: 'ra', headerName: 'Right ascension', width: 142, cellDataType: 'number', valueFormatter: (p) => (typeof p.value === 'number' ? hours(p.value) : '') },
  { field: 'dec', headerName: 'Declination', width: 128, cellDataType: 'number', valueFormatter: (p) => (typeof p.value === 'number' ? degrees(p.value) : ''), ...range(-90, 90, '\u00b0') },
  { field: 'absolute', headerName: 'Absolute mag.', headerTooltip: 'Magnitude at 10 parsecs', width: 130, cellDataType: 'number', valueFormatter: n(2), ...range(-9, 11) },
  { field: 'temperature', headerName: 'Temperature', width: 126, cellDataType: 'number', valueFormatter: (p) => (typeof p.value === 'number' ? `${p.value.toLocaleString('en')} K` : ''), ...range(2800, 42000, 'K', true) },
  { field: 'color', headerName: 'B\u2212V', headerTooltip: 'Color index: higher is redder', width: 82, cellDataType: 'number', valueFormatter: n(2) },
  { field: 'spectral', headerName: 'Class', width: 90, filter: 'set', hide: true },
  { field: 'size', headerName: 'Size', width: 136, filter: 'set', suppressQuickFilter: false, comparator: (a, b) => SIZES.indexOf(a as Star['size']) - SIZES.indexOf(b as Star['size']) },
];
const DEFAULTS: ColDef<Star> = { suppressQuickFilter: true };
const GROUP_COLUMN: ColDef<Star> = { headerName: 'Group', width: 226, pinned: 'left', cellRendererParams: { innerRenderer: groupKey } };
const SIDE: SideBarDef = { panels: ['columns', 'filters'], position: 'left' };
const getRowId = (p: { data: Star }) => String(p.data.index);
const groupOrder = ({ nodeA, nodeB }: { nodeA: IRowNode<Star>; nodeB: IRowNode<Star> }) => {
  const a = CLASSES.indexOf(nodeA.key as Star['spectral']);
  return a >= 0 ? a - CLASSES.indexOf(nodeB.key as Star['spectral']) : (nodeA.key ?? '').localeCompare(nodeB.key ?? '');
};
const read = (): ColumnStateItem[] | null => {
  try {
    return JSON.parse(localStorage.getItem(SAVED) ?? 'null') as ColumnStateItem[] | null;
  } catch {
    return null;
  }
};

export function Sky() {
  const [stars, setStars] = useState<Star[] | null>(null);
  // Build the catalog after the page has painted.
  useEffect(() => {
    const t = setTimeout(() => setStars(makeStars()), 30);
    return () => clearTimeout(t);
  }, []);
  return stars ? <Catalog stars={stars} /> : <p className="sky-wait">Placing {COUNT.toLocaleString('en')} stars.</p>;
}

function Catalog({ stars }: { stars: Star[] }) {
  const grid = useRef<AuGridRef<Star>>(null);
  const [scheme, setScheme] = useState(0);
  useEffect(() => onSchemeChange(() => setScheme((k) => k + 1)), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const theme = useMemo(() => siteTheme('normal', { rowHeight: 32, headerHeight: 40, cellHorizontalPadding: '11px' }), [scheme]);

  const [saved] = useState(read);
  const [grouping, setGrouping] = useState<Grouping>(() => (saved?.find((c) => c.rowGroup)?.colId as Grouping | undefined) ?? 'none');
  const [changed, setChanged] = useState(saved != null);
  const [quick, setQuick] = useState('');
  const [quickText, setQuickText] = useState('');
  const [find, setFind] = useState('');
  const [found, setFound] = useState({ total: 0, at: -1 });
  const [selected, setSelected] = useState<number[]>([]);
  const [shown, setShown] = useState(COUNT);
  const [only, setOnly] = useState<ReadonlySet<number> | null>(null);
  const visible = useRef(new Uint8Array(COUNT).fill(1));
  const [seen, setSeen] = useState(0);
  const onlyRef = useRef(only);

  const sky = useMemo(() => skyMap(stars), [stars]);
  const diagram = useMemo(() => colorMagnitude(stars), [stars]);

  useEffect(() => {
    const t = setTimeout(() => setQuickText(quick), 180);
    return () => clearTimeout(t);
  }, [quick]);
  useEffect(() => {
    const t = setTimeout(() => grid.current?.api?.setFindText(find.trim()), 180);
    return () => clearTimeout(t);
  }, [find]);

  /* ------------------------------------------------- the grid leads the plots */
  const frame = useRef(0);
  const follow = useCallback(({ api }: { api: GridApi<Star> }) => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      if (api.isDestroyed()) return;
      const next = new Uint8Array(COUNT);
      let count = 0;
      api.forEachNodeAfterFilter((node) => {
        if (node.data) { next[node.data.index] = 1; count++; }
      });
      if (count === COUNT ? visible.current.every((v) => v === 1) : same(next, visible.current)) return;
      visible.current = next;
      setShown(count);
      setSeen((k) => k + 1);
    });
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const onSelection = useCallback((e: { selectedNodes: IRowNode<Star>[] }) => setSelected(e.selectedNodes.flatMap((node) => (node.data ? [node.data.index] : []))), []);

  /* ------------------------------------------------- the plots lead the grid */
  const select = useCallback((stars: number[], add = false) => {
    const api = grid.current?.api;
    if (!api) return;
    if (!add) api.deselectAll();
    if (stars.length === 0) return;
    const nodes = stars.flatMap((i) => api.getRowNode(String(i)) ?? []);
    api.setNodesSelected({ nodes, newValue: true });
    // Bring the first of them into view, opening its group if there is one.
    const wanted = new Set(stars);
    let first: IRowNode<Star> | null = null;
    api.forEachNodeAfterFilterAndSort((node) => { if (!first && node.data && wanted.has(node.data.index)) first = node; });
    const target = first as IRowNode<Star> | null;
    if (!target) return;
    if (target.parent && target.parent.level >= 0 && !target.parent.expanded) api.setRowNodeExpanded(target.parent, true, true);
    // A group that has opened gets its height with the next frame.
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!api.isDestroyed()) api.ensureNodeVisible(target, 'middle'); }));
  }, []);

  const onReady = useCallback(({ api }: { api: GridApi<Star> }) => {
    // Open on the brightest hot stars there are: on the map, they trace the Milky Way.
    const nodes: IRowNode<Star>[] = [];
    for (const s of stars) if (s.size === 'Supergiant' && s.color < 0.05) nodes.push(api.getRowNode(String(s.index))!);
    api.setNodesSelected({ nodes, newValue: true });
  }, [stars]);

  // The quick filter reads displayed columns, and grouping hides two of them. Match the words here while it does.
  const words = useRef<string[]>([]);
  const grouped = grouping !== 'none';
  useEffect(() => {
    const next = grouped ? quickText.toLowerCase().split(/\s+/).filter(Boolean) : [];
    if (next.join(' ') === words.current.join(' ')) return;
    words.current = next;
    grid.current?.api?.onFilterChanged();
  }, [grouped, quickText]);
  const isOnly = useCallback(() => onlyRef.current != null || words.current.length > 0, []);
  const passes = useCallback((node: IRowNode<Star>) => {
    const s = node.data!;
    if (onlyRef.current && !onlyRef.current.has(s.index)) return false;
    if (words.current.length === 0) return true;
    const text = `${s.name} ${s.type} ${s.constellation} ${s.variable} ${s.size}`.toLowerCase();
    return words.current.every((w) => text.includes(w));
  }, []);
  const keep = (next: ReadonlySet<number> | null) => {
    onlyRef.current = next;
    setOnly(next);
    grid.current?.api?.onFilterChanged();
  };

  /* ----------------------------------------------------------------- layout */
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const save = useCallback(({ api }: { api: GridApi<Star> }) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (api.isDestroyed()) return;
      const state = api.getColumnState();
      const by = state.find((c) => c.rowGroup)?.colId;
      setGrouping(by === 'constellation' || by === 'spectral' ? by : 'none');
      const text = JSON.stringify(state);
      if (text === baseline.current) return;
      localStorage.setItem(SAVED, text);
      setChanged(true);
    }, 250);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  const baseline = useRef('');
  const original = useRef<ColumnStateItem[]>([]);
  const ready = useCallback((e: { api: GridApi<Star> }) => {
    original.current = e.api.getColumnState();
    baseline.current = JSON.stringify(original.current);
    const state = read();
    if (state) {
      e.api.applyColumnState({ state, applyOrder: true });
      e.api.refreshHeader();
    }
    onReady(e);
  }, [onReady]);
  const group = (by: Grouping) => {
    const api = grid.current?.api;
    if (!api) return;
    setGrouping(by);
    api.applyColumnState({
      state: [
        ...GROUPS.slice(1).map(([id]) => ({ colId: id, rowGroup: id === by, rowGroupIndex: id === by ? 0 : null })),
        // The group column names each star itself.
        { colId: 'name', hide: by !== 'none' },
        { colId: 'magnitude', sort: by === 'none' ? ('asc' as const) : null },
      ],
    });
    api.refreshHeader();
    save({ api });
  };
  const reset = () => {
    const api = grid.current?.api;
    if (!api) return;
    api.applyColumnState({ state: original.current, applyOrder: true });
    api.refreshHeader();
    localStorage.removeItem(SAVED);
    setGrouping('none');
    setChanged(false);
  };
  const clearFilters = () => {
    setQuick('');
    setQuickText('');
    keep(null);
    grid.current?.api?.setFilterModel(null);
  };

  const picked = useMemo(() => (shown === COUNT ? selected : selected.filter((i) => visible.current[i])), [selected, shown, seen]); // eslint-disable-line react-hooks/exhaustive-deps
  const label = picked.length === 1 ? `${stars[picked[0]!]!.name}, ${stars[picked[0]!]!.type}` : null;
  const about = describe(stars, picked);
  const status = useMemo<StatusBarOptions<Star>>(() => ({ aggregates: ['avg', 'min', 'max', 'count'] }), []);

  return (
    <div className="sky">
      <div className="sky-bar">
        <label className="sky-field"><span>Filter rows</span><input type="search" value={quick} placeholder="orion supergiant" onChange={(e) => setQuick(e.target.value)} /></label>
        <div className="sky-field sky-find">
          <label><span>Find</span><input type="search" value={find} placeholder="K2 III" onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey) grid.current?.api?.findPrevious(); else grid.current?.api?.findNext(); const input = e.currentTarget; setTimeout(() => input.focus(), 60); } }} /></label>
          {find.trim() !== '' && <>
            <output>{found.total === 0 ? 'None' : `${(found.at + 1).toLocaleString('en')} of ${found.total.toLocaleString('en')}`}</output>
            <button type="button" aria-label="Previous match" disabled={!found.total} onClick={() => grid.current?.api?.findPrevious()}>{'\u2191'}</button>
            <button type="button" aria-label="Next match" disabled={!found.total} onClick={() => grid.current?.api?.findNext()}>{'\u2193'}</button>
          </>}
        </div>
        <fieldset className="sky-groups">
          <legend>Group by</legend>
          {GROUPS.map(([id, name]) => <label key={id}><input type="radio" name="sky-group" checked={grouping === id} onChange={() => group(id)} /><span>{name}</span></label>)}
        </fieldset>
        <button type="button" className="sky-reset" disabled={!changed} onClick={reset} title="Your columns are saved in this browser.">Reset columns</button>
      </div>
      <div className="sky-body">
        <div className="sky-grid">
          <AuGrid<Star>
            ref={grid}
            theme={theme}
            columnDefs={COLUMNS}
            defaultColDef={DEFAULTS}
            autoGroupColumnDef={GROUP_COLUMN}
            rowData={stars}
            getRowId={getRowId}
            rowSelection="multiRow"
            cellSelection
            sideBar={SIDE}
            statusBar={status}
            quickFilterText={grouped ? '' : quickText}
            isExternalFilterPresent={isOnly}
            doesExternalFilterPass={passes}
            initialGroupOrderComparator={groupOrder}
            suppressAggFuncInHeader
            overlayNoRowsTemplate="No star matches these filters."
            onGridReady={ready}
            onModelUpdated={follow}
            onSelectionChanged={onSelection}
            onFindChanged={(e) => setFound({ total: e.totalMatches, at: e.activeIndex })}
            onColumnMoved={save}
            onColumnResized={save}
            onColumnVisible={save}
            onColumnPinned={save}
            onSortChanged={save}
            onColumnRowGroupChanged={save}
          />
        </div>
        <aside className="sky-plots" aria-label="Plots of the catalog">
          <div className="sky-facts" role="status">
            <p><strong>{(shown < COUNT ? shown : picked.length || COUNT).toLocaleString('en')}</strong> {shown < COUNT ? `of ${COUNT.toLocaleString('en')} stars` : picked.length === 1 ? 'star selected' : picked.length ? 'stars selected' : 'stars'}</p>
            <p>{shown < COUNT && picked.length > 1 ? `${picked.length.toLocaleString('en')} selected. ` : ''}{picked.length ? about : 'Drag across a plot to select stars.'}</p>
            <div>
              {picked.length > 0 && picked.length < shown && <button type="button" onClick={() => keep(new Set(picked))}>Show only these</button>}
              {picked.length > 0 && <button type="button" onClick={() => select([])}>Clear</button>}
              {shown < COUNT && <button type="button" onClick={clearFilters}>Show all</button>}
            </div>
          </div>
          <Chart name="Sky map" caption="Whole sky, equal area. Right ascension in hours." p={sky} stars={stars} visible={visible} seen={seen} shown={shown} selected={picked} label={label} select={select} ratio={0.5} />
          <Chart name="Color and magnitude" caption="Absolute magnitude by spectral class, hot to cool." p={diagram} stars={stars} visible={visible} seen={seen} shown={shown} selected={picked} label={label} select={select} padded />
        </aside>
      </div>
    </div>
  );
}

function same(a: Uint8Array, b: Uint8Array) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function describe(stars: Star[], selected: number[]): string {
  if (selected.length === 0) return '';
  if (selected.length === 1) {
    const s = stars[selected[0]!]!;
    return `${s.name} in ${s.constellation}: ${s.type}, magnitude ${fixed(s.magnitude, 2)}, ${three(s.distance)} light years.`;
  }
  const away = selected.map((i) => stars[i]!.distance).sort((a, b) => a - b);
  let bright = selected[0]!;
  for (const i of selected) if (stars[i]!.magnitude < stars[bright]!.magnitude) bright = i;
  return `Half lie beyond ${three(away[away.length >> 1]!)} light years. Brightest: ${stars[bright]!.name}, magnitude ${fixed(stars[bright]!.magnitude, 2)}.`;
}

interface ChartProps {
  name: string;
  caption: string;
  p: Projection;
  stars: Star[];
  visible: { current: Uint8Array };
  seen: number;
  shown: number;
  selected: number[];
  label: string | null;
  select: (stars: number[], add?: boolean) => void;
  ratio?: number;
  padded?: boolean;
}

/** A plot that follows the grid, and selects in it. */
function Chart({ name, caption, p, stars, visible, seen, shown, selected, label, select, ratio, padded = false }: ChartProps) {
  const box = useRef<HTMLDivElement>(null);
  const under = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const plot = useRef<Plot>(undefined);
  const drag = useRef<[number, number, number, number] | null>(null);
  const [size, setSize] = useState('');
  if (!plot.current && under.current && over.current) plot.current = new Plot(under.current, over.current, p, stars, padded);

  useEffect(() => {
    plot.current ??= new Plot(under.current!, over.current!, p, stars, padded);
    const o = new ResizeObserver(([e]) => {
      const { width, height } = e!.contentRect;
      if (width < 10 || height < 10) return;
      plot.current!.resize(width, height);
      setSize(`${width}x${height}`);
    });
    o.observe(box.current!);
    void document.fonts.ready.then(() => setSize((s) => `${s} `));
    return () => o.disconnect();
  }, [p, stars, padded]);
  useEffect(() => { if (size.trim()) plot.current?.stars(visible.current, shown); }, [size, seen, shown, visible]);
  useEffect(() => { if (size.trim()) plot.current?.marks(selected, label, drag.current); }, [size, selected, label]);

  const at = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return [Math.max(0, Math.min(r.width, e.clientX - r.left)), Math.max(0, Math.min(r.height, e.clientY - r.top))] as const;
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const [x, y] = at(e);
    drag.current = [x, y, x, y];
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    const [x, y] = at(e);
    drag.current = [drag.current[0], drag.current[1], x, y];
    plot.current!.marks(selected, label, drag.current);
  };
  const up = (e: PointerEvent) => {
    const b = drag.current;
    drag.current = null;
    if (!b) return;
    if (Math.hypot(b[2] - b[0], b[3] - b[1]) > 5) select(plot.current!.inside(b, visible.current), e.shiftKey);
    else {
      const hit = plot.current!.nearest(b[0], b[1], visible.current);
      select(hit == null ? [] : [hit], e.shiftKey);
    }
    plot.current!.marks(selected, label, null);
  };
  const key = (e: KeyboardEvent) => {
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (e.key === 'Escape') select([]);
    if (!d) return;
    e.preventDefault();
    const r = box.current!.getBoundingClientRect();
    const next = selected.length === 1 ? plot.current!.step(selected[0]!, d[0], d[1], visible.current) : plot.current!.nearest(r.width / 2, r.height / 2, visible.current, Infinity);
    if (next != null) select([next]);
  };

  return (
    <figure className={padded ? 'sky-chart sky-tall' : 'sky-chart'}>
      <div
        ref={box} className="sky-canvas" style={ratio ? { aspectRatio: 1 / ratio } : undefined} role="application" tabIndex={0}
        aria-label={`${name}. Drag to select stars. Arrow keys move from star to star.`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; }} onKeyDown={key}
      >
        <canvas ref={under} />
        <canvas ref={over} />
      </div>
      <figcaption><b>{name}</b> {caption}</figcaption>
    </figure>
  );
}
