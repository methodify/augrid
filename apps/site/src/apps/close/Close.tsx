import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { AuGrid } from '@augrid/react';
import type { AuGridRef } from '@augrid/react';
import type { CellClassParams, CellEditRequestEvent, CellFocusedEvent, CellStateDefs, ColDef, ColDefOrGroup, GridApi, IRowNode, PendingValue, StatusBarOptions } from '@augrid/core';
import { onSchemeChange, siteTheme } from '../../lib/grid-theme';
import { accountById, accounts, openingBooks, statement, STATUS_TEXT, THRESHOLD, isOver } from './ledger';
import type { Books, Line } from './ledger';
import { amountFor, money, parseAmount, percent, varianceFor } from './format';
import './close.css';

type Draft = ReadonlyMap<string, number>;
type View = 'all' | 'over' | 'todo';
type Depth = 'lines' | 'accounts' | 'centers';

const PREVIEWED = ['adjustment', 'actual', 'variance', 'variancePct', 'forecastVariance', 'priorPct'] as const;
const NARROW = '(max-width: 760px)';
/** Columns a phone has no room for. */
const WIDE_ONLY = ['budget', 'variancePct', 'forecast', 'forecastVariance', 'prior', 'priorPct', 'trend'];
const MONTHS = ['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'];
const OPEN_FIRST = ['opex', 'selling', '6310'];

const MARKS = {
  late: 'M8 1 A7 7 0 1 0 8 15 A7 7 0 1 0 8 1 Z M8 3 A5 5 0 1 1 8 13 A5 5 0 1 1 8 3 Z M7 4.5 H9 V7.6 L11.4 9.6 L10.2 11 L7 8.5 Z',
  over: 'M6.6 1 H9.4 V10 H6.6 Z M6.6 12 H9.4 V15 H6.6 Z',
  locked: 'M4 7 V5 A4 4 0 0 1 12 5 V7 H13.5 V15 H2.5 V7 Z M6 7 H10 V5 A2 2 0 0 0 6 5 Z',
  waiting: 'M1.5 2 H14.5 V11.5 H8.5 L5 15 V11.5 H1.5 Z',
  signed: 'M2 8.6 L4 6.6 L6.8 9.4 L12.4 3.6 L14.3 5.5 L6.8 13.2 Z',
};
/** Key order is priority: a preview keeps its ground, but gives up the mark to a warning. */
const STATES: CellStateDefs = {
  typed: { ground: 'var(--yellow)', foreground: '#000', label: 'Your entry, not applied' },
  pending: { ground: 'var(--mark)', foreground: 'var(--ink)' },
  adverse: { mark: MARKS.over, markColor: 'var(--red)', foreground: 'var(--red)', label: 'Over threshold, less profit than budget' },
  favorable: { mark: MARKS.over, label: 'Over threshold, more profit than budget' },
  'pending-up': { mark: 'M8 3 L14 13 L2 13 Z', label: 'Rises, not applied' },
  'pending-down': { mark: 'M8 13 L2 3 L14 3 Z', label: 'Falls, not applied' },
  late: { mark: MARKS.late, label: 'Includes a late posting' },
  waiting: { mark: MARKS.waiting, markColor: 'var(--red)', foreground: 'var(--red)', label: 'Waiting for an explanation' },
  signed: { mark: MARKS.signed, foreground: 'var(--muted)', label: 'Signed off' },
  locked: { mark: MARKS.locked, markColor: 'var(--muted)', hatch: 'color-mix(in srgb, var(--rule) 55%, transparent)', label: 'Locked' },
  note: { flag: 'var(--ink)' },
};

const Mark = ({ d }: { d: string }) => (
  <svg className="close-mark" viewBox="0 0 16 16" aria-hidden="true"><path d={d} fillRule="evenodd" /></svg>
);

const minus = { 'close-negative': (p: CellClassParams<Line>) => typeof p.value === 'number' && p.value < 0 && Math.abs(p.value) > (p.data?.kind === 'ratio' ? 0.0005 : 0.5) };
const amount = (field: keyof Line, headerName: string, width: number, more: ColDef<Line> = {}): ColDef<Line> => ({
  field, headerName, width, cellDataType: 'number', cellClassRules: minus, excelNumberFormat: EXCEL_AMOUNT,
  valueFormatter: ({ value, data }) => amountFor(data, value), ...more,
});
const variance = (field: keyof Line, headerName: string, width: number, more: ColDef<Line> = {}): ColDef<Line> =>
  amount(field, headerName, width, { valueFormatter: ({ value, data }) => varianceFor(data, value), ...more });
/** Amounts are whole thousands and margins are fractions, so one format can serve both. */
const EXCEL_AMOUNT = '[>=1]#,##0;[<=-1](#,##0);0.0%';
const EXCEL_SHARE = '0.0%;(0.0%);0.0%';

const columnDefs: ColDefOrGroup<Line>[] = [
  {
    headerName: 'September 2026',
    children: [
      amount('adjustment', 'Entry', 92, {
        headerTooltip: 'Type an adjusting entry. Enter an extra cost as -25 or (25).',
        cellEditor: 'text',
        editable: ({ data }) => data?.kind === 'center' && !data.locked,
        valueParser: ({ newValue }) => parseAmount(String(newValue ?? '')),
        cellState: ({ data, pending }) => (data?.kind !== 'center' ? null : data.locked ? 'locked' : pending ? 'typed' : null),
        tooltipValueGetter: ({ data }) =>
          data?.kind === 'center' ? (data.locked ? 'Signed off. Reopen the account to post an entry.' : 'Double-click to enter an adjustment.') : null,
      }),
      amount('actual', 'Actual', 82, {
        cellState: ({ data }) => (data?.late ? 'late' : null),
        tooltipValueGetter: ({ data, pending }) => (pending ? moved(data, pending) : (data?.late ?? null)),
      }),
    ],
  },
  {
    headerName: 'Against budget',
    children: [
      amount('budget', 'Budget', 81),
      variance('variance', 'Variance', 82, {
        headerTooltip: 'Actual minus budget. Parentheses mean less profit than planned.',
        cellState: ({ data, value }) => {
          if (data?.kind !== 'account') return null;
          const v = value as number;
          const states = isOver(v, data.budget === 0 ? null : v / Math.abs(data.budget)) ? [v < 0 ? 'adverse' : 'favorable'] : [];
          return data.note ? [...states, 'note'] : states;
        },
        tooltipValueGetter: ({ data, pending }) => (pending ? moved(data, pending) : (data?.note ?? null)),
      }),
      {
        field: 'variancePct', headerName: 'Variance %', width: 132, cellDataType: 'number', excelNumberFormat: EXCEL_SHARE,
        headerTooltip: 'Variance as a share of budget, worked out from the totals at each level. The bar ends at 20%.',
        valueFormatter: ({ value }) => percent(value as number | null),
        sparkline: { type: 'bar', domain: [-0.2, 0.2], showValue: 'value', valueWidth: 54, positiveColor: 'var(--close-more)', negativeColor: 'var(--close-less)' },
      },
    ],
  },
  { headerName: 'Against forecast', children: [amount('forecast', 'Forecast', 81), variance('forecastVariance', 'Variance', 82)] },
  {
    headerName: 'Against last year',
    children: [
      amount('prior', 'Sep 2025', 93),
      amount('priorPct', 'Change', 84, { valueFormatter: ({ value }) => percent(value as number | null), excelNumberFormat: EXCEL_SHARE }),
    ],
  },
  {
    headerName: 'Trend',
    children: [{
      field: 'trend', headerName: '12 months', flex: 1, minWidth: 100,
      headerTooltip: 'October 2025 to September 2026, on the scale of each line. Up means more profit.',
      valueFormatter: ({ value, data }) => amountFor(data, value),
      sparkline: { type: 'line', color: 'var(--text)', lineWidth: 1.5, markers: { last: true, size: 2.5 }, pointLabel: ({ index, value }) => `${MONTHS[index]}: ${Math.abs(value) < 1 ? percent(value) : money(value)}` },
    }],
  },
  {
    headerName: 'Review',
    children: [{
      field: 'review', headerName: 'Status', width: 152, cellDataType: 'text',
      cellState: ({ data }) => (data?.status === 'waiting' || data?.status === 'signed' ? data.status : null),
      cellClassRules: { 'close-quiet': ({ data }) => data?.kind === 'line' },
      tooltipValueGetter: ({ data }) => data?.note ?? null,
    }],
  },
];
const moved = (row: Line | undefined, p: { from: unknown; value: unknown }): string => `${amountFor(row, p.from)} becomes ${amountFor(row, p.value)}. Not applied.`;

const rowClassRules = {
  'close-total': (p: { data?: Line }) => p.data?.kind === 'total',
  'close-ratio': (p: { data?: Line }) => p.data?.kind === 'ratio',
  'close-line': (p: { data?: Line }) => p.data?.kind === 'line',
  'close-center': (p: { data?: Line }) => p.data?.kind === 'center',
};
const getDataPath = (d: Line) => d.path;
const getRowId = (p: { data: Line }) => p.data.id;
const labelOf = (d: Line | undefined): string => (d ? (d.code ? `${d.code} ${d.name}` : d.name) : '');

/** Cells whose figure differs between two statements. */
function differences(before: Line[], after: Line[]): PendingValue[] {
  return after.flatMap((row, i) =>
    PREVIEWED.filter((f) => row[f] !== before[i]![f]).map((f) => ({ rowId: row.id, colId: f, value: row[f], from: before[i]![f] ?? 0 })),
  );
}
const withDraft = (books: Books, draft: Draft): Books => ({ ...books, adjustments: new Map([...books.adjustments, ...draft]) });

export function Close() {
  const grid = useRef<AuGridRef<Line>>(null);
  const [books, setBooks] = useState(openingBooks);
  const [draft, setDraft] = useState<Draft>(new Map([['6310-2', -84]]));
  const [focused, setFocused] = useState('6310');
  const [view, setView] = useState<View>('all');
  const [depth, setDepth] = useState<Depth | ''>('');
  const [said, setSaid] = useState('');
  const [entryNo, setEntryNo] = useState(118);
  const [, bump] = useState(0);
  useEffect(() => onSchemeChange(() => bump((n) => n + 1)), []);
  const scheme = document.documentElement.dataset.theme;

  const rows = useMemo(() => statement(books), [books]);
  const preview = useMemo(() => (draft.size ? statement(withDraft(books, draft)) : rows), [books, draft, rows]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const after = useMemo(() => new Map(preview.map((r) => [r.id, r])), [preview]);
  const firstRows = useRef(rows).current;
  const live = useRef({ rows, view });
  live.current = { rows, view };

  const theme = useMemo(
    () => siteTheme('compact', {
      fontSize: '15px', rowHeight: 28, headerHeight: 29, cellHorizontalPadding: '6px', cellMarkGutter: '14px', cellMarkSize: '11px', cellMarkInset: '3px',
      groupRowBackgroundColor: 'var(--paper)', groupRowFontWeight: 400, statusBarHeight: '32px',
      rangeSelectionBackgroundColor: 'var(--close-range)', rangeSelectionBorderWidth: '1.5px',
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheme],
  );
  const narrow = useMemo(() => matchMedia(NARROW), []);
  const groupColumn = useMemo<ColDef<Line>>(
    () => ({
      headerName: 'Statement line', pinned: 'left', width: narrow.matches ? 172 : 276, sortable: false,
      cellRendererParams: { innerRenderer: (p: { data?: Line }) => (narrow.matches ? (p.data?.name ?? '') : labelOf(p.data)) },
      tooltipValueGetter: ({ data }) => (data?.kind === 'account' ? `${labelOf(data)}. Owner: ${accountById.get(data.id)!.owner}` : null),
    }),
    [narrow],
  );
  const statusBar = useMemo<StatusBarOptions<Line>>(
    () => ({ rowLabel: ({ node }) => node.data?.name ?? '', left: () => '€ thousand. Costs in parentheses.' }),
    [],
  );

  // The ledger is the source: the grid gets the changed rows, then the preview on top.
  useEffect(() => {
    const api = grid.current?.api;
    if (!api) return;
    let changed = false;
    for (const row of rows) {
      const node = api.getRowNode(row.id);
      if (!node || node.data === row) continue;
      node.setData(row);
      changed = true;
    }
    // The hierarchy never changes, so only the filter has to look at the new rows.
    if (changed) api.refreshClientSideRowModel('filter');
  }, [rows]);
  useEffect(() => {
    const api = grid.current?.api;
    if (!api) return;
    if (draft.size) api.setPendingValues(differences(rows, preview));
    else api.clearPendingValues();
  }, [rows, preview, draft]);

  const passes = useCallback((row: Line | undefined): boolean => {
    if (!row || row.kind === 'total' || row.kind === 'ratio') return true;
    if (!row.account) return false;
    const a = live.current.rows.find((x) => x.id === row.account)!;
    return live.current.view === 'over' ? a.over : a.status !== 'signed';
  }, []);
  const isExternalFilterPresent = useCallback(() => live.current.view !== 'all', []);
  const doesExternalFilterPass = useCallback((n: IRowNode<Line>) => passes(n.data), [passes]);
  const expandTo = (d: Depth) => {
    const api = grid.current?.api;
    if (!api) return;
    if (d === 'centers') return api.expandAll();
    api.collapseAll();
    if (d === 'accounts') api.forEachNode((n) => { if (n.data?.kind === 'line') api.setRowNodeExpanded(n, true); });
  };
  const show = (v: View) => {
    live.current.view = v;
    setView(v);
    setSaid('');
    grid.current?.api?.clearCellSelection();
    grid.current?.api?.onFilterChanged();
    expandTo(v === 'all' ? 'lines' : 'accounts');
    setDepth(v === 'all' ? 'lines' : 'accounts');
  };

  const onGridReady = ({ api }: { api: GridApi<Line> }) => {
    for (const id of OPEN_FIRST) { const n = api.getRowNode(id); if (n) api.setRowNodeExpanded(n, true); }
    const at = (id: string) => api.getRowNode(id)!.rowIndex;
    api.addCellRange({ startRowIndex: at('rnd'), endRowIndex: at('other'), colIds: narrow.matches ? ['actual'] : ['variance'] });
    api.setPendingValues(differences(rows, preview));
    const typed = api.getRowNode('6310-2');
    if (typed) api.ensureNodeVisible(typed);
  };
  useEffect(() => {
    const fit = () => grid.current?.api?.setColumnsVisible(WIDE_ONLY, !narrow.matches);
    fit();
    narrow.addEventListener('change', fit);
    return () => narrow.removeEventListener('change', fit);
  }, [narrow]);

  const onCellFocused = useCallback((e: CellFocusedEvent<Line>) => {
    const row = e.rowIndex == null ? undefined : e.api.getDisplayedRowAtIndex(e.rowIndex)?.data;
    if (row) setFocused(row.account ?? row.id);
  }, []);
  const onCellEditRequest = useCallback((e: CellEditRequestEvent<Line>) => {
    const next = e.newValue as number | null;
    if (typeof next !== 'number') return;
    setSaid('');
    setDraft((d) => {
      const m = new Map(d);
      if (next === (e.data?.adjustment ?? 0)) m.delete(e.node.id);
      else m.set(e.node.id, next);
      return m;
    });
  }, []);
  const validateEdit = useCallback(
    ({ newValue }: { newValue: unknown }) => {
      if (typeof newValue !== 'number') return null;
      if (Number.isNaN(newValue)) return 'Enter an amount in thousands of euros, such as -25 or (25).';
      return Math.abs(newValue) > 5000 ? 'An entry over €5,000k needs group approval. Enter a smaller amount.' : null;
    },
    [],
  );

  const account = accountById.get(focused);
  const row = byId.get(focused) ?? byId.get('operating')!;
  const shown = after.get(row.id)!;
  const entry = [...draft].map(([id, next]) => {
    const a = accountById.get(id.split('-')[0]!)!;
    return { id, a, center: a.centers.find((c) => c.id === id)!.name, change: next - (books.adjustments.get(id) ?? 0) };
  });
  const setStatus = (id: string, status: 'signed' | 'review') => {
    setBooks((b) => ({ ...b, status: new Map(b.status).set(id, status) }));
    setSaid(status === 'signed' ? `${accountById.get(id)!.name} signed off.` : `${accountById.get(id)!.name} reopened.`);
  };
  const explain = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = String(new FormData(e.currentTarget).get('note') ?? '').trim();
    if (!text || !account) return;
    setBooks((b) => ({ ...b, notes: new Map(b.notes).set(account.id, text), status: new Map(b.status).set(account.id, 'review') }));
    setSaid(`Explanation saved for ${account.name}.`);
  };
  const apply = () => {
    setBooks((b) => {
      const status = new Map(b.status);
      for (const { a } of entry) {
        const now = after.get(a.id)!;
        status.set(a.id, now.over && !b.notes.has(a.id) ? 'waiting' : 'review');
      }
      return { ...withDraft(b, draft), status };
    });
    setSaid(`Entry AE-${entryNo} posted.`);
    setEntryNo((n) => n + 1);
    setDraft(new Map());
  };
  const discard = () => { setDraft(new Map()); setSaid('Entry discarded. Nothing was posted.'); };
  const exportView = () =>
    grid.current?.api?.exportDataAsExcel({
      fileName: 'close-2026-09.xlsx', sheetName: 'September 2026', nativeSparklines: true, suppressAutoFilter: true,
      processCellForExcel: ({ value, node, colId }) => (node.data && !(colId in node.data) ? '   '.repeat(node.level) + labelOf(node.data) : (value as number | string | null)),
    });

  const count = (s: string) => accounts.filter((a) => books.status.get(a.id) === s).length;
  const over = rows.filter((x) => x.over).length;
  const profit = [byId.get('operating')!, after.get('operating')!] as const;
  const margin = [byId.get('operating-margin')!, after.get('operating-margin')!] as const;
  const needsNote = !!account && row.over && !books.notes.has(account.id);

  return (
    <div className="close">
      <div className="close-bar">
        <p className="close-period"><strong>Arnsund Pumps, September 2026</strong> {count('signed')} of {accounts.length} accounts signed off. Locks 7 October.</p>
        <div className="close-views" role="group" aria-label="Lines to show">
          {([['all', 'All lines'], ['over', `Over threshold (${over})`], ['todo', `Not signed off (${accounts.length - count('signed')})`]] as [View, string][]).map(([v, text]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => show(v)}>{text}</button>
          ))}
        </div>
        <label className="close-depth">Open to{' '}
          <select value={depth} onChange={(e) => { setDepth(e.target.value as Depth); expandTo(e.target.value as Depth); }}>
            {depth === '' && <option value="">Your selection</option>}
            <option value="lines">Statement lines</option>
            <option value="accounts">Accounts</option>
            <option value="centers">Cost centers</option>
          </select>
        </label>
        <button type="button" className="close-export" onClick={exportView}>Export to Excel</button>
      </div>
      <div className="close-grid">
        <AuGrid<Line>
          ref={grid} theme={theme} rowData={firstRows} columnDefs={columnDefs} autoGroupColumnDef={groupColumn} defaultColDef={DEFAULTS}
          treeData getDataPath={getDataPath} getRowId={getRowId} cellStates={STATES} rowClassRules={rowClassRules}
          cellSelection statusBar={statusBar} readOnlyEdit suppressHeaderMenuButton tooltipShowDelay={350}
          isExternalFilterPresent={isExternalFilterPresent} doesExternalFilterPass={doesExternalFilterPass} validateEdit={validateEdit}
          onGridReady={onGridReady} onCellFocused={onCellFocused} onCellEditRequest={onCellEditRequest}
          onCellEditRejected={(e) => setSaid(e.error)} onRowGroupOpened={() => setDepth('')}
        />
      </div>
      <div className="close-foot">
        <section className="close-about" aria-label="Selected line">
          <h2>{labelOf(row)}{account && <span>{account.owner}, {STATUS_TEXT[books.status.get(account.id)!].toLowerCase()}</span>}</h2>
          <p>
            Actual {amountFor(shown, shown.actual)}, budget {amountFor(shown, shown.budget)}. {Math.abs(shown.variance) < 0.0005
              ? 'On budget.'
              : <>Variance {varianceFor(shown, shown.variance)}{shown.variancePct != null && `, ${percent(shown.variancePct)} of budget`}: {shown.variance < 0 ? 'less' : 'more'} profit than planned.</>}
          </p>
          {account && shown.over && !row.over && !books.notes.has(account.id) && (
            <p>With your entry, the variance passes the threshold of €{THRESHOLD.amount}k and {THRESHOLD.share * 100}%, so it needs an explanation.</p>
          )}
          {account?.late && <p><Mark d={MARKS.late} /> {account.late}</p>}
          {account && books.notes.has(account.id) && <p className="close-note">{books.notes.get(account.id)}</p>}
          {needsNote && (
            <form onSubmit={explain} key={account.id}>
              <input name="note" required aria-label={`Explanation for ${account.name}`} placeholder="Explain the variance" autoComplete="off" />
              <button type="submit">Save explanation</button>
            </form>
          )}
          {account && !needsNote && (row.locked
            ? <button type="button" onClick={() => setStatus(account.id, 'review')}>Reopen account</button>
            : entry.some((x) => x.a.id === account.id)
              ? null
              : <button type="button" onClick={() => setStatus(account.id, 'signed')}>Sign off account</button>)}
        </section>
        <section className={entry.length ? 'close-entry on' : 'close-entry'} aria-label="Adjusting entry">
          {entry.length ? (
            <>
              <div>
                <h2>Adjusting entry AE-{entryNo}<span>not applied</span></h2>
                <table>
                  <thead><tr><th>Account</th><th>Debit</th><th>Credit</th></tr></thead>
                  <tbody>
                    {entry.flatMap(({ id, a, center, change }) => {
                      // An entry that lowers profit debits the income statement.
                      const pl = <tr key={id}><td>{a.code} {a.name}, {center}</td><td>{change < 0 && money(-change)}</td><td>{change > 0 && money(change)}</td></tr>;
                      const bs = <tr key={`${id}b`}><td>{a.counter}</td><td>{change > 0 && money(change)}</td><td>{change < 0 && money(-change)}</td></tr>;
                      return change < 0 ? [pl, bs] : [bs, pl];
                    })}
                  </tbody>
                </table>
              </div>
              <div className="close-effect">
                <p>Operating profit <b>{money(profit[0].actual)}</b> becomes <b>{money(profit[1].actual)}</b>. Margin {percent(margin[0].actual)} becomes {percent(margin[1].actual)}.</p>
                <p><button type="button" className="close-apply" onClick={apply}>Apply entry</button> <button type="button" onClick={discard}>Discard</button></p>
              </div>
            </>
          ) : (
            <div>
              <h2>Adjusting entry</h2>
              <p>To see what an entry does before you post it, open an account and type an amount in the Entry column of a cost center. Enter an extra cost as -25 or (25).</p>
            </div>
          )}
        </section>
        <p className="close-said" role="status">{said}</p>
      </div>
    </div>
  );
}
const DEFAULTS: ColDef<Line> = { sortable: false };
