import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { ColDefOrGroup } from '../types/colDef.js';
import type { ColumnGroupOpenedEvent } from '../types/events.js';
import type { GridOptions } from '../types/gridOptions.js';

type Row = Record<string, number | string>;
const quarter = (q: number, months: string[], more: object = {}): ColDefOrGroup<Row> => ({
  headerName: `Q${q}`,
  groupId: `q${q}`,
  columnGroupShow: 'open',
  children: [
    { colId: `q${q}t`, field: 't', headerName: 'Total', width: 100, columnGroupShow: 'closed' },
    ...months.map((m) => ({ field: m, width: 100, columnGroupShow: 'open' as const, columnRule: m === 'apr' ? { color: 'red' } : undefined })),
  ],
  ...more,
});
const year = (): ColDefOrGroup<Row>[] => [
  { field: 'name', width: 100 },
  {
    headerName: '2026',
    groupId: 'y26',
    openByDefault: true,
    children: [
      { colId: 'yt', field: 't', width: 100, columnGroupShow: 'closed' },
      quarter(1, ['jan', 'feb', 'mar']),
      quarter(2, ['apr', 'may', 'jun']),
      quarter(3, ['jul', 'aug', 'sep']),
    ],
  },
  { field: 'note', width: 900 },
];
const row: Row = { name: 'n', t: 1, note: '', jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9 };

let m: ReturnType<typeof mountGrid<Row>>;
const mount = (o: GridOptions<Row> = {}) => (m = mountGrid<Row>({ columnDefs: year(), rowData: [row, row], ...o }));
const shown = () => m.api.getDisplayedColumns().map((c) => c.getColId()).join(' ');
const group = (id: string) => m.host.querySelector<HTMLElement>(`[data-au-col-group="${id}"]`);
afterEach(() => {
  m.api.destroy();
  m.host.remove();
});

describe('collapsible column groups', () => {
  it('opens one quarter beside the totals of the others, and draws the rules of its months', () => {
    const opened: ColumnGroupOpenedEvent<Row>[] = [];
    mount({ onColumnGroupOpened: (e) => opened.push(e) });
    expect(shown()).toBe('name q1t q2t q3t note');
    const height = m.host.querySelector<HTMLElement>('.au-header')!.style.height;
    expect(group('q2')!.getAttribute('aria-expanded')).toBe('false');

    m.click(group('q2')!);
    m.paint();
    expect(shown()).toBe('name q1t apr may jun q3t note');
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatchObject({ groupId: 'q2', open: true, source: 'header' });
    expect(group('q2')!.getAttribute('aria-expanded')).toBe('true');
    expect(group('q2')!.style.width).toBe('300px');
    expect(group('q2')!.style.left).toBe('200px');
    expect(m.text(0, 'apr')).toBe('4');
    const rules = [...m.host.querySelectorAll<HTMLElement>('.au-column-rule')].filter((r) => r.style.display !== 'none');
    expect(rules.map((r) => r.style.left)).toEqual(['200px', '200px']); // header strip and body
    expect(m.host.querySelector<HTMLElement>('.au-header')!.style.height).toBe(height);

    m.api.setColumnGroupOpened('y26', false);
    m.paint();
    expect(shown()).toBe('name yt note');
    expect(m.host.querySelector<HTMLElement>('.au-header')!.style.height).toBe(height);
    m.api.setColumnGroupOpened('y26', true);
    expect(shown()).toBe('name q1t apr may jun q3t note'); // nested groups keep their own state
    m.api.setColumnGroupOpened('y26', true);
    m.api.setColumnGroupOpened('nope', true);
    expect(opened).toHaveLength(3);
  });

  it('opens from the keyboard and keeps the focus on the group', () => {
    mount();
    group('q1')!.focus();
    expect(m.key(group('q1')!, 'Enter').defaultPrevented).toBe(true);
    m.paint();
    expect(shown()).toContain('jan feb mar');
    expect(document.activeElement).toBe(group('q1'));
    // Tab stays with the browser; the arrows move between groups.
    expect(m.key(group('q1')!, 'Tab', { shiftKey: true }).defaultPrevented).toBe(false);
    expect(m.api.getFocusedCell()).toBeNull();
    m.key(group('q1')!, 'ArrowRight');
    expect(document.activeElement).toBe(group('q2'));
    m.key(group('q1')!, ' ');
    m.paint();
    expect(shown()).not.toContain('jan');
  });

  it('saves, restores and resets which groups are open', async () => {
    const updated = vi.fn();
    mount({ onStateUpdated: (e) => updated(e.sources) });
    m.api.setColumnGroupOpened('q3', true);
    await Promise.resolve();
    expect(updated).toHaveBeenCalledWith(['columnGroups']);
    const state = JSON.parse(JSON.stringify(m.api.getState()));
    expect(state.columnGroups).toContainEqual({ groupId: 'q3', open: true });
    m.api.setGridOption('columnDefs', year());
    expect(shown()).toContain('jul aug sep');
    m.api.resetColumnState();
    expect(shown()).toBe('name q1t q2t q3t note');
    m.api.destroy();
    m.host.remove();
    mount({ initialState: state });
    expect(shown()).toBe('name q1t q2t jul aug sep note');
    m.api.applyState({ columnGroups: [{ groupId: 'q3', open: false }, { groupId: 'gone', open: true }] });
    expect(shown()).toBe('name q1t q2t q3t note');
  });

  it('names groups without an id by their labels, and leaves plain groups alone', () => {
    mount({
      columnDefs: [
        { headerName: 'A', children: [{ field: 'jan' }, { field: 'feb', columnGroupShow: 'open' }] },
        { headerName: 'A', children: [{ field: 'mar' }, { field: 'apr', columnGroupShow: 'open' }] },
        { headerName: 'B', children: [{ field: 'may' }] },
      ],
    });
    const ids = m.api.getState().columnGroups!.map((g) => g.groupId);
    expect(new Set(ids).size).toBe(2);
    m.api.setGridOption('columnDefs', m.api.getGridOption('columnDefs'));
    expect(m.api.getState().columnGroups!.map((g) => g.groupId)).toEqual(ids);
    m.api.setColumnGroupOpened(ids[1]!, true);
    expect(shown()).toBe('jan mar apr may');
    m.api.setGridOption('columnDefs', [{ headerName: 'B', children: [{ field: 'may' }] }]);
    m.paint();
    expect(m.api.getState()).not.toHaveProperty('columnGroups');
    expect(m.host.querySelector('[data-au-col-group]')).toBeNull();
  });

  it('never closes a group over its last visible column', () => {
    mount();
    m.api.setColumnsVisible(['q2t'], false);
    m.paint();
    expect(shown()).toBe('name q1t apr may jun q3t note');
    expect(group('q2')).toBeNull(); // nothing to open or close
    m.api.setColumnsVisible(['apr', 'may', 'jun'], false);
    expect(shown()).toBe('name q1t q3t note');
    m.api.setColumnsVisible(['q2t', 'apr', 'may', 'jun'], true);
    expect(shown()).toBe('name q1t q2t q3t note');
  });

  it('requests nothing from the server', () => {
    const getRows = vi.fn((p: { success(r: object): void }) => p.success({ rowData: [row], rowCount: 1 }));
    mount({ rowData: undefined, rowModelType: 'serverSide', serverSideDatasource: { getRows: getRows as never } });
    const n = getRows.mock.calls.length;
    m.api.setColumnGroupOpened('q1', true);
    m.paint();
    expect(getRows).toHaveBeenCalledTimes(n);
    expect(m.text(0, 'feb')).toBe('2');
  });

  it('works in the pinned region, with the range and with an open editor', () => {
    const changed = vi.fn();
    mount({
      columnDefs: [
        {
          groupId: 'p',
          openByDefault: true,
          children: [{ field: 'jan', pinned: 'left' }, { field: 'feb', pinned: 'left', columnGroupShow: 'open' }],
        },
        { field: 'mar' },
      ],
      defaultColDef: { editable: true, width: 100 },
      cellSelection: true,
      onCellValueChanged: changed,
    });
    expect(m.ctx.columnModel.getRegionWidths().left).toBe(200);
    m.api.addCellRange({ startRowIndex: 0, endRowIndex: 1, colIds: ['jan', 'feb', 'mar'] });
    m.api.startEditingCell({ rowIndex: 0, colId: 'feb' });
    m.host.querySelector<HTMLInputElement>('.au-editor-input')!.value = '20';
    m.api.setColumnGroupOpened('p', false);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(m.api.getEditingCells()).toEqual([]);
    expect(m.ctx.columnModel.getRegionWidths().left).toBe(100);
    expect(m.api.getCellRanges()[0]!.colIds).toEqual(['jan', 'mar']);
  });

  it('holds the group in place while scrolled', () => {
    mount({ columnDefs: [{ field: 'name', width: 1000 }, ...year().slice(1)] });
    const vp = m.host.querySelector<HTMLElement>('.au-body-center-vp')!;
    const scrollTo = (x: number) => {
      vp.scrollLeft = x;
      vp.dispatchEvent(new Event('scroll'));
      m.paint();
    };
    scrollTo(900);
    m.api.setColumnGroupOpened('q1', true);
    m.paint();
    expect(vp.scrollLeft).toBe(900);
    scrollTo(1250); // the left edge of Q1 is out of view
    m.api.setColumnGroupOpened('q1', false);
    m.paint();
    expect(vp.scrollLeft).toBe(1000);
  });
});

describe('marks that follow a group', () => {
  const rules = () => [...m.host.querySelectorAll<HTMLElement>('.au-center-spacer .au-column-rule')]
    .filter((e) => e.style.display !== 'none').map((e) => e.style.left);
  const overlines = () => [...m.host.querySelectorAll('.au-header-overline')].map((e) => e.textContent).join('|');

  it('evaluates columnRule and headerOverline again on open and close, without new definitions', () => {
    const defs: ColDefOrGroup<Row>[] = [
      { field: 'name', width: 100 },
      {
        groupId: 'h1',
        headerName: 'H1',
        children: ['q1', 'q2'].map((q, i) => ({
          groupId: q,
          headerName: q,
          children: [
            { colId: `${q}t`, field: 't', width: 100 },
            ...(i ? ['apr', 'may'] : ['jan', 'feb']).map((f) => ({ field: f, width: 100, columnGroupShow: 'open' as const })),
          ],
        })),
      },
    ];
    mount({
      columnDefs: defs,
      defaultColDef: {
        columnRule: ({ columnGroups: g }) => (g[1]?.last ? { side: 'right', width: 2 } : null),
        headerOverline: ({ columnGroups: g }) => g.map((p) => `${p.groupId}${p.open ? '+' : '-'}${p.first ? 'f' : ''}${p.last ? 'l' : ''}`).join(' '),
      },
    });
    expect(shown()).toBe('name q1t q2t');
    expect(rules()).toEqual(['198px', '298px']);
    expect(overlines()).toBe('|h1+f q1-fl|h1+l q2-fl');

    m.api.setColumnGroupOpened('q1', true);
    m.paint();
    expect(shown()).toBe('name q1t jan feb q2t');
    expect(rules()).toEqual(['398px', '498px']);
    expect(overlines()).toBe('|h1+f q1+f|h1+ q1+|h1+ q1+l|h1+l q2-fl');

    m.api.setColumnGroupOpened('q1', false);
    m.paint();
    expect(rules()).toEqual(['198px', '298px']);
    expect(overlines()).toBe('|h1+f q1-fl|h1+l q2-fl');
  });
});
