import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { CellRendererParams } from '../types/colDef.js';

interface Row {
  id: string;
  a: string;
  b: number | null;
}
interface TestClipboard {
  readFromClipboard(): Promise<string>;
  pasteAsync(): Promise<void>;
  getCopyText(): string;
}
const rows = (n = 5): Row[] => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, a: `a${i}`, b: i }));
const getRowId = (p: { data: Row }) => p.data.id;
const base = () => ({
  columnDefs: [
    { field: 'a' as const, editable: true, filter: 'text' as const, floatingFilter: true },
    { field: 'b' as const, editable: true },
  ],
  rowData: rows(),
  getRowId,
});
const rightClick = (el: Element) =>
  el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 5, clientY: 5 }));
const menuItem = (host: HTMLElement, name: string) =>
  [...host.querySelectorAll<HTMLElement>('.au-menu-item')].find((i) => i.querySelector('.au-menu-name')!.textContent === name)!;

afterEach(() => vi.useRealTimers());

describe('row checkboxes', () => {
  it('a click on the checkbox selects the row; a refused selection leaves the box empty', () => {
    const m = mountGrid<Row>({ ...base(), rowSelection: { mode: 'multiRow', isRowSelectable: (n) => n.id !== 'r1' } });
    const box = (row: number) => m.cell(row, 'au-selection-col').querySelector('input')!;
    m.click(box(0));
    expect(m.api.getSelectedNodes().map((n) => n.id)).toEqual(['r0']);
    m.click(box(1));
    expect(m.api.getSelectedNodes().length).toBe(1);
    expect(box(1).checked).toBe(false);
    m.click(box(0));
    expect(m.api.getSelectedNodes()).toEqual([]);
    m.grid.destroy();
  });

  it('the header box is checked once every selectable row is', () => {
    const m = mountGrid<Row>({ ...base(), rowSelection: { mode: 'multiRow', isRowSelectable: (n) => n.id !== 'r1' } });
    const header = m.host.querySelector<HTMLInputElement>('[data-au-header-checkbox]')!;
    m.click(header);
    m.paint();
    expect(m.api.getSelectedNodes().length).toBe(4);
    expect([header.checked, header.indeterminate]).toEqual([true, false]);
    m.grid.destroy();
  });

  it('Tab and Home go through the checkbox column', () => {
    const m = mountGrid<Row>({ ...base(), rowSelection: { mode: 'multiRow' }, cellSelection: true });
    m.api.setFocusedCell(0, 'b');
    m.key(m.host.querySelector('.au-root')!, 'Tab');
    expect(m.api.getFocusedCell()).toMatchObject({ rowIndex: 1, colId: 'au-selection-col' });
    m.key(m.host.querySelector('.au-root')!, 'Delete'); // must not clear the cell it came from
    expect(m.api.getRowNode('r0')!.data!.b).toBe(0);
    m.key(m.host.querySelector('.au-root')!, 'Tab');
    expect(m.api.getFocusedCell()).toMatchObject({ rowIndex: 1, colId: 'a' });
    m.key(m.host.querySelector('.au-root')!, 'Home');
    expect(m.api.getFocusedCell()!.colId).toBe('au-selection-col');
    m.grid.destroy();
  });
});

describe('keys that belong to something else', () => {
  it('typing in a floating filter or another input does not touch the focused cell', () => {
    const m = mountGrid<Row>({ ...base(), sideBar: true });
    m.api.setFocusedCell(0, 'b');
    m.api.openToolPanel('columns');
    const extra = document.createElement('div');
    extra.setAttribute('contenteditable', 'true');
    m.host.querySelector('.au-main')!.appendChild(extra);
    const inputs = [m.host.querySelector('.au-floating-cell input')!, m.host.querySelector('.au-sidebar-panel input')!, extra];
    for (const input of inputs) {
      expect(input).not.toBeNull();
      for (const key of ['x', 'Backspace', 'Delete', 'Enter', 'ArrowDown']) {
        expect(m.key(input, key).defaultPrevented).toBe(false);
      }
      expect(m.key(input, 'a', { ctrlKey: true }).defaultPrevented).toBe(false);
    }
    expect(m.api.getRowNode('r0')!.data!.b).toBe(0);
    expect(m.ctx.editing.isEditing()).toBe(false);
    expect(m.api.getFocusedCell()).toMatchObject({ rowIndex: 0, colId: 'b' });
    m.grid.destroy();
  });

  it('Enter and Space on a button in a cell are left to the button', () => {
    const m = mountGrid<Row>({
      ...base(),
      columnDefs: [{ field: 'a', editable: true, cellRenderer: () => document.createElement('button') }],
      rowSelection: { mode: 'multiRow' },
    });
    m.api.setFocusedCell(0, 'a');
    const button = m.cell(0, 'a').querySelector('button')!;
    expect(m.key(button, 'Enter').defaultPrevented).toBe(false);
    expect(m.key(button, ' ').defaultPrevented).toBe(false);
    expect(m.ctx.editing.isEditing()).toBe(false);
    expect(m.api.getSelectedNodes()).toEqual([]);
    m.key(button, 'ArrowDown');
    expect(m.api.getFocusedCell()!.rowIndex).toBe(1);
    m.grid.destroy();
  });

  it('events from a nested grid stay in the nested grid', () => {
    let inner!: ReturnType<typeof mountGrid<Row>>;
    const m = mountGrid<Row>({
      ...base(),
      masterDetail: true,
      rowSelection: { mode: 'singleRow', enableClickSelection: true },
      cellSelection: true,
      detailCellRenderer: (_: CellRendererParams<Row>) => {
        inner = mountGrid<Row>(base());
        return inner.host;
      },
    });
    m.api.getRowNode('r0')!.setExpanded(true);
    m.paint();
    m.api.setFocusedCell(0, 'b');
    const cell = inner.cell(2, 'b');
    m.click(cell);
    m.click(inner.header('a'));
    rightClick(cell);
    m.key(cell, 'Delete');
    expect(inner.api.getRowNode('r2')!.data!.b).toBeNull();
    expect(m.api.getRowNode('r0')!.data!.b).toBe(0);
    expect(m.api.getRowNode('r2')!.data!.b).toBe(2);
    expect(m.api.getSelectedNodes()).toEqual([]);
    expect(m.api.getSortModel()).toEqual([]);
    expect(m.api.getFocusedCell()).toMatchObject({ rowIndex: 0, colId: 'b' });
    inner.grid.destroy();
    m.grid.destroy();
  });
});

describe('opening an editor', () => {
  it('keeps the focus in the editor when a click and double click land in one frame', async () => {
    const m = mountGrid<Row>(base());
    const cell = m.cell(1, 'a');
    m.click(cell);
    m.click(cell);
    cell.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    const input = cell.querySelector('input')!;
    expect(document.activeElement).toBe(input);
    await m.frame();
    expect(document.activeElement).toBe(input);
    m.grid.destroy();
  });

  it('singleClickEdit: false on a column overrides the grid option', () => {
    const m = mountGrid<Row>({
      ...base(),
      singleClickEdit: true,
      columnDefs: [{ field: 'a', editable: true, singleClickEdit: false }, { field: 'b', editable: true }],
    });
    m.click(m.cell(0, 'a'));
    expect(m.ctx.editing.isEditing()).toBe(false);
    m.click(m.cell(0, 'b'));
    expect(m.ctx.editing.isEditing()).toBe(true);
    m.grid.destroy();
  });

  it('a select editor keeps a value missing from its list', () => {
    const m = mountGrid<Row>({
      ...base(),
      columnDefs: [{ field: 'a', editable: true, cellEditor: 'select', cellEditorParams: { values: ['x', 'y'] } }],
    });
    m.api.startEditingCell({ rowIndex: 0, colId: 'a' });
    const select = m.cell(0, 'a').querySelector('select')!;
    expect([...select.options].map((o) => o.value)).toEqual(['a0', 'x', 'y']);
    m.key(select, 'Enter');
    expect(m.api.getRowNode('r0')!.data!.a).toBe('a0');
    m.paint();
    m.api.startEditingCell({ rowIndex: 0, colId: 'a' });
    const again = m.cell(0, 'a').querySelector('select')!;
    again.value = 'y';
    m.key(again, 'Enter');
    expect(m.api.getRowNode('r0')!.data!.a).toBe('y');
    m.grid.destroy();
  });

  it('Shift+Enter in largeText is a line break, Enter commits', () => {
    const m = mountGrid<Row>({ ...base(), columnDefs: [{ field: 'a', editable: true, cellEditor: 'largeText' }] });
    m.api.startEditingCell({ rowIndex: 0, colId: 'a' });
    const area = m.host.querySelector('textarea')!;
    expect(m.key(area, 'Enter', { shiftKey: true }).defaultPrevented).toBe(false);
    expect(m.ctx.editing.isEditing()).toBe(true);
    area.value = 'one\ntwo';
    m.key(area, 'Enter');
    expect(m.api.getRowNode('r0')!.data!.a).toBe('one\ntwo');
    m.grid.destroy();
  });
});

describe('context menu target', () => {
  it('Cut acts on the right-clicked cell, not on the earlier selection', () => {
    const m = mountGrid<Row>({ ...base(), cellSelection: true });
    m.click(m.cell(0, 'a'));
    rightClick(m.cell(3, 'b'));
    expect(m.api.getFocusedCell()).toMatchObject({ rowIndex: 3, colId: 'b' });
    expect(m.api.getCellRanges()).toEqual([{ startRowIndex: 3, endRowIndex: 3, colIds: ['b'] }]);
    m.click(menuItem(m.host, 'Cut'));
    expect(m.api.getRowNode('r0')!.data!.a).toBe('a0');
    expect(m.api.getRowNode('r3')!.data!.b).toBeNull();
    m.grid.destroy();
  });

  it('a right-click inside the selected range keeps the range', () => {
    const m = mountGrid<Row>({ ...base(), cellSelection: true });
    const range = { startRowIndex: 1, endRowIndex: 3, colIds: ['a', 'b'] };
    m.api.addCellRange(range);
    rightClick(m.cell(2, 'b'));
    expect(m.api.getCellRanges()).toEqual([range]);
    m.grid.destroy();
  });

  it('api.showContextMenu() selects its cell, and the menu keeps the DOM focus', async () => {
    const m = mountGrid<Row>({ ...base(), cellSelection: true });
    m.click(m.cell(0, 'a'));
    expect(m.api.showContextMenu({ rowIndex: 2, colId: 'b' })).toBe(true);
    expect(m.api.getCellRanges()).toEqual([{ startRowIndex: 2, endRowIndex: 2, colIds: ['b'] }]);
    await m.frame();
    expect(document.activeElement!.closest('.au-menu')).not.toBeNull();
    m.grid.destroy();
  });

  it('works without cell selection, and on a pinned row copies that row and cuts nothing', () => {
    const m = mountGrid<Row>({
      ...base(),
      pinnedTopRowData: [{ id: 'p', a: 'pinned', b: 100 }],
      rowSelection: { mode: 'singleRow', enableClickSelection: true },
    });
    m.click(m.cell(0, 'a')); // focuses the cell and selects the row
    rightClick(m.cell(0, 'b', '.au-pinned-top'));
    expect(m.ctx.clipboard.getCopyText()).toBe('100');
    m.click(menuItem(m.host, 'Cut'));
    expect(m.api.getRowNode('r0')!.data).toEqual({ id: 'r0', a: 'a0', b: 0 });
    m.grid.destroy();
  });
});

describe('header keyboard', () => {
  it('Alt+ArrowDown and the ContextMenu key open the column menu of the focused header', () => {
    const m = mountGrid<Row>(base());
    for (const [key, init] of [['ArrowDown', { altKey: true }], ['ContextMenu', {}]] as const) {
      expect(m.key(m.header('b'), key, init).defaultPrevented).toBe(true);
      expect(m.ctx.columnMenu!.isOpen()).toBe(true);
      m.ctx.columnMenu!.hideMenu();
    }
    m.key(m.header('b'), 'ArrowDown');
    expect(m.ctx.columnMenu!.isOpen()).toBe(false);
    m.grid.destroy();
  });

  it("multiSortKey 'ctrl' applies to Enter on a header too", () => {
    const m = mountGrid<Row>({ ...base(), multiSortKey: 'ctrl' });
    m.key(m.header('a'), 'Enter');
    m.key(m.header('b'), 'Enter', { ctrlKey: true });
    expect(m.api.getSortModel().map((s) => s.colId)).toEqual(['a', 'b']);
    m.key(m.header('b'), 'Enter', { shiftKey: true });
    expect(m.api.getSortModel().map((s) => s.colId)).toEqual(['b']);
    m.grid.destroy();
  });
});

describe('scroll events', () => {
  it('bodyScrollEnd reports the direction of the scroll that ended', () => {
    vi.useFakeTimers();
    const seen: string[] = [];
    const m = mountGrid<Row>({ ...base(), onBodyScroll: (e) => seen.push(e.direction), onBodyScrollEnd: (e) => seen.push(`end ${e.direction}`) });
    const vp = m.host.querySelector('.au-body-center-vp')!;
    vp.scrollLeft = 40;
    vp.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(200);
    vp.scrollTop = 40;
    vp.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(200);
    expect(seen).toEqual(['horizontal', 'end horizontal', 'vertical', 'end vertical']);
    m.grid.destroy();
  });
});

describe('tooltips', () => {
  it('show the pinned row’s own value, accept the pointer when interactive, and carry the theme', () => {
    vi.useFakeTimers();
    const m = mountGrid<Row>({
      ...base(),
      columnDefs: [{ field: 'a', tooltipField: 'a' }],
      pinnedTopRowData: [{ id: 'p', a: 'pinned', b: 0 }],
      tooltipShowDelay: 0,
      tooltipInteraction: true,
      theme: { params: { tooltipBackgroundColor: 'rebeccapurple' } },
    });
    m.cell(0, 'a', '.au-pinned-top').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    vi.advanceTimersByTime(1);
    const tip = document.querySelector<HTMLElement>('.au-tooltip')!;
    expect(tip.textContent).toBe('pinned');
    expect(tip.style.pointerEvents).toBe('auto');
    expect(tip.style.getPropertyValue('--au-tooltip-background-color')).toBe('rebeccapurple');
    m.grid.destroy();
  });
});

describe('clipboard', () => {
  it('pastes booleans, local dates and quoted multi-line cells, and copies them back', async () => {
    interface Rec { flag: boolean; day: Date; note: string }
    const day = () => new Date(2024, 2, 5);
    const m = mountGrid<Rec>({
      columnDefs: [{ field: 'flag', editable: true }, { field: 'day', editable: true }, { field: 'note', editable: true }],
      rowData: Array.from({ length: 4 }, () => ({ flag: false, day: day(), note: '' })),
      cellSelection: true,
    });
    const text = 'TRUE\t2024-03-05\t"two\nlines, ""quoted"""\r\nfalse\t2024-12-31\tplain "text"\n1\t2024-01-01\t"unclosed\nFALSE\t2024-01-01\t\n';
    const clip = m.ctx.clipboard as unknown as TestClipboard;
    clip.readFromClipboard = () => Promise.resolve(text);
    m.click(m.cell(0, 'flag'));
    await clip.pasteAsync();
    const got = [0, 1, 2, 3].map((i) => m.api.getDisplayedRowAtIndex(i)!.data!);
    expect(got.map((r) => r.flag)).toEqual([true, false, true, false]);
    expect(got[0]!.day.getTime()).toBe(day().getTime());
    expect(got.map((r) => r.note)).toEqual(['two\nlines, "quoted"', 'plain "text"', '"unclosed', '']);
    expect(clip.getCopyText().split('\n').slice(0, 2)).toEqual(['true\t2024-03-05\t"two', 'lines, ""quoted"""']);
    m.grid.destroy();
  });

  it('pasteEnd follows pasteStart even when nothing could be pasted', async () => {
    const seen: string[] = [];
    const m = mountGrid<Row>({ ...base(), onPasteStart: () => seen.push('start'), onPasteEnd: () => seen.push('end') });
    const clip = m.ctx.clipboard as unknown as TestClipboard;
    clip.readFromClipboard = () => Promise.resolve('x');
    await clip.pasteAsync(); // no focused cell
    expect(seen).toEqual(['start', 'end']);
    m.grid.destroy();
  });

  it('csv writes a series as its numbers separated by spaces', () => {
    const m = mountGrid<{ s: number[] }>({ columnDefs: [{ field: 's' }], rowData: [{ s: [1, 5] }] });
    expect(m.api.getDataAsCsv({ skipHeaders: true })).toBe('1 5');
    m.grid.destroy();
  });
});
