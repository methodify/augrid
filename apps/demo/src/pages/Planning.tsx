import { useMemo, useRef, useState } from 'react';
import { AuGrid, reactComponent } from '@augrid/react';
import type { AuGridRef } from '@augrid/react';
import type {
  CellEditRequestEvent,
  CellStateDefs,
  ColDefOrGroup,
  PendingValue,
  ServerSideDatasource,
  ThemeSpec,
} from '@augrid/core';
import type { PageProps } from '../App';

/** One row as the (pretend) server sends it: a key path and a figure per period. */
interface PlanRow {
  id: string;
  name: string;
  group: boolean;
  [period: string]: unknown;
}

const PERIODS = Array.from({ length: 24 }, (_, i) => {
  const d = new Date(2026, i, 1);
  return {
    id: `p${i}`,
    label: d.toLocaleString('en', { month: 'short' }),
    band: `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`,
  };
});
const NOW = 4;
const COMMIT = 8;
const TREE: Record<string, string[]> = {
  '': ['Bags', 'Belts', 'Hats', 'Gloves', 'Scarves'],
  Bags: ['Totes', 'Clutches', 'Backpacks'],
  Belts: ['Leather', 'Woven'],
  Hats: ['Caps', 'Beanies', 'Fedoras'],
  Gloves: ['Lined', 'Driving'],
  Scarves: ['Silk', 'Wool'],
};
const seed = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** In-memory stand-in for a planning server: leaves are truth, parents are sums. */
function createServer() {
  const leaves = new Map<string, number[]>();
  for (const parent of TREE['']!)
    for (const child of TREE[parent]!)
      leaves.set(`${parent}/${child}`, PERIODS.map((_, i) => 100 + ((seed(parent + child) >>> (i % 13)) % 400)));
  const value = (id: string, p: number): number =>
    leaves.get(id)?.[p] ?? TREE[id]!.reduce((a, c) => a + leaves.get(`${id}/${c}`)![p]!, 0);
  const row = (id: string): PlanRow => {
    const r: PlanRow = { id, name: id.split('/').pop()!, group: !id.includes('/') };
    PERIODS.forEach((p, i) => (r[p.id] = value(id, i)));
    return r;
  };
  const datasource: ServerSideDatasource<PlanRow> = {
    getRows: ({ groupKeys, startRow, endRow, success }) => {
      const parent = groupKeys.join('/');
      const ids = (TREE[parent] ?? []).map((n) => (parent ? `${parent}/${n}` : n));
      setTimeout(() => success({ rowData: ids.slice(startRow, endRow).map(row), rowCount: ids.length }), 60);
    },
  };
  /** Every cell an edit moves: the cell, its parent, or its children pro rata. */
  const preview = (id: string, p: number, next: number): PendingValue[] => {
    const colId = PERIODS[p]!.id;
    const entry = (rowId: string, v: number): PendingValue => ({ rowId, colId, value: v, from: value(rowId, p) });
    if (id.includes('/')) {
      const parent = id.split('/')[0]!;
      return [entry(id, next), entry(parent, value(parent, p) + next - value(id, p))];
    }
    const total = value(id, p) || 1;
    return [
      entry(id, next),
      ...TREE[id]!.map((c) => entry(`${id}/${c}`, Math.round((value(`${id}/${c}`, p) * next) / total))),
    ];
  };
  const apply = (entries: PendingValue[]) => {
    for (const e of entries) {
      const leaf = leaves.get(e.rowId);
      if (leaf) leaf[Number(e.colId.slice(1))] = e.value as number;
    }
  };
  return { datasource, preview, apply };
}

// Key order is priority: the first listed state with a mark wins the gutter.
const STATES: CellStateDefs = {
  over: {
    mark: 'M7 1 H9 V10 H7 Z M7 12 H9 V15 H7 Z',
    markColor: 'var(--demo-red, #c62828)',
    foreground: 'var(--demo-red, #c62828)',
    label: 'Over limit',
  },
  'pending-up': { mark: 'M8 3 L14 13 L2 13 Z', label: 'Moves up, not applied' },
  'pending-down': { mark: 'M8 13 L2 3 L14 3 Z', label: 'Moves down, not applied' },
  pinned: {
    mark: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="5" r="3.5" fill="none" stroke="#000" stroke-width="2"/><path d="M7 8h2v7H7z"/></svg>',
    label: 'Pinned',
  },
  changed: { mark: 'M8 4 A4 4 0 1 0 8 12 A4 4 0 1 0 8 4 Z', label: 'Changed by you', underline: true },
  na: { hatch: true },
  note: { flag: true },
};

const fmt = new Intl.NumberFormat('en');

function Legend() {
  return <span>● changed &nbsp; ▲▼ moves, not applied &nbsp; ▨ not applicable</span>;
}

export function Planning({ theme }: PageProps) {
  const gridRef = useRef<AuGridRef<PlanRow>>(null);
  const server = useMemo(createServer, []);
  const changed = useRef(new Set<string>()).current;
  const [draft, setDraft] = useState<{ entries: PendingValue[]; cell: string } | null>(null);
  const [moves, setMoves] = useState(0);

  const gridTheme = useMemo<ThemeSpec>(
    () => ({
      ...theme,
      params: {
        ...theme.params,
        cellMarkGutter: '14px',
        rangeSelectionBorderWidth: '1px',
        rangeSelectionBorderColor: 'var(--au-foreground-color)',
        rangeSelectionBackgroundColor: 'rgba(120, 130, 145, .18)',
        focusBorderColor: 'var(--au-foreground-color)',
        pinnedColumnBorderColor: 'var(--au-border-color)',
      },
    }),
    [theme],
  );

  const columnDefs = useMemo<ColDefOrGroup<PlanRow>[]>(() => {
    const bands = new Map<string, ColDefOrGroup<PlanRow>[]>();
    PERIODS.forEach((p, i) => {
      const closed = i < NOW;
      const list = bands.get(p.band) ?? [];
      bands.set(p.band, list);
      list.push({
        field: p.id,
        headerName: p.label,
        headerOverline: closed ? 'actual' : i === NOW ? 'now' : i === COMMIT ? 'commit' : undefined,
        columnGround: closed ? 'var(--demo-closed, rgba(120, 130, 145, .16))' : undefined,
        columnRule: i === NOW ? {} : i === COMMIT ? { style: 'double' } : undefined,
        width: 96,
        cellDataType: 'number',
        editable: !closed,
        valueFormatter: ({ value, node }) =>
          node.id === 'Hats/Fedoras' && i < 3 ? '' : value == null ? '' : fmt.format(value as number),
        tooltipValueGetter: ({ pending }) =>
          pending ? `${fmt.format(pending.from as number)} → ${fmt.format(pending.value as number)}` : null,
        cellMeter: ({ node, value }) => (node.id === 'Gloves' ? Math.min(1, (value as number) / 900) : null),
        cellState: ({ node, value }) => {
          const s: string[] = [];
          if (node.id === 'Hats/Fedoras' && i < 3) return 'na';
          if ((value as number) > 1100) s.push('over');
          if (changed.has(`${node.id}:${p.id}`)) s.push('changed');
          if (seed(node.id + p.id) % 17 === 0) s.push('pinned');
          if (seed(p.id + node.id) % 23 === 0) s.push('note');
          return s;
        },
      });
    });
    return [
      { field: 'group', rowGroup: true, hide: true },
      ...[...bands].map(([headerName, children]) => ({ headerName, children: children as never })),
    ];
  }, [changed]);

  const onCellEditRequest = (e: CellEditRequestEvent<PlanRow>) => {
    const next = Number(e.newValue);
    if (!Number.isFinite(next)) return;
    const entries = server.preview(e.node.id, Number(e.colId.slice(1)), next);
    e.api.setPendingValues(entries);
    setMoves(e.api.getPendingSummary().count);
    setDraft({ entries, cell: `${e.node.id}:${e.colId}` });
  };

  const finish = (apply: boolean) => {
    const api = gridRef.current?.api;
    if (!api || !draft) return;
    if (apply) {
      server.apply(draft.entries);
      changed.add(draft.cell);
      const done = () => {
        api.removeEventListener('modelUpdated', done);
        api.clearPendingValues();
        api.refreshCells({ cells: draft.entries });
      };
      api.addEventListener('modelUpdated', done);
      api.refreshServerSideStore();
      api.refreshServerSideStore({ groupKeys: [draft.cell.split(/[/:]/)[0]!] });
    } else api.clearPendingValues();
    setDraft(null);
  };

  return (
    <div className="demo-page">
      <p className="demo-note">
        Edit an open period: every cell the edit moves shows its new value before anything is applied. Expand a group to
        see its share.{' '}
        {draft && (
          <>
            <strong>1 edit, {moves} cells move, not applied.</strong>{' '}
            <button onClick={() => finish(true)}>Apply</button> <button onClick={() => finish(false)}>Cancel</button>
          </>
        )}
      </p>
      <div className="demo-grid">
        <AuGrid<PlanRow>
          ref={gridRef}
          theme={gridTheme}
          rowModelType="serverSide"
          serverSideDatasource={server.datasource}
          columnDefs={columnDefs}
          getRowId={getRowId}
          isServerSideGroup={isGroup}
          getServerSideGroupKey={groupKey}
          autoGroupColumnDef={GROUP_COL}
          cellStates={STATES}
          cellSelection
          suppressHeaderMenuButton
          readOnlyEdit
          statusBar={STATUS}
          onCellEditRequest={onCellEditRequest}
        />
      </div>
    </div>
  );
}

const getRowId = (p: { data: PlanRow }) => p.data.id;
const isGroup = (d: PlanRow) => d.group;
const groupKey = (d: PlanRow) => d.name;
const GROUP_COL = {
  headerName: 'Product',
  pinned: 'left' as const,
  width: 170,
  cellRendererParams: { innerRenderer: (p: { data?: PlanRow }) => p.data?.name ?? '' },
};
const STATUS = { right: reactComponent(Legend) };
