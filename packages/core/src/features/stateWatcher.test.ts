import { describe, expect, it } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { StateUpdatedEvent } from '../types/events.js';

const tick = () => Promise.resolve();

function setup(extra: object = {}) {
  const events: string[][] = [];
  const m = mountGrid<{ g: string; v: number }>({
    columnDefs: [{ field: 'g', filter: 'text' }, { field: 'v' }],
    rowData: [{ g: 'a', v: 1 }, { g: 'a', v: 2 }, { g: 'b', v: 3 }],
    pagination: true,
    paginationPageSize: 2,
    onStateUpdated: (e: StateUpdatedEvent<{ g: string; v: number }>) => events.push([...e.sources].sort()),
    ...extra,
  });
  return { ...m, events };
}

describe('stateUpdated', () => {
  it('names the part of the state that changed, whatever changed it', async () => {
    const m = setup();
    await tick();
    expect(m.events).toEqual([]); // nothing changed since creation
    const step = async (change: () => void): Promise<string[][]> => {
      m.events.length = 0;
      change();
      await tick();
      return [...m.events];
    };
    expect(await step(() => m.click(m.header('v')))).toEqual([['columns']]); // sort
    expect(await step(() => m.api.setColumnsPinned(['v'], 'left'))).toEqual([['columns']]);
    expect(await step(() => m.api.paginationGoToPage(1))).toEqual([['pagination']]);
    expect(await step(() => m.api.setFilterModel({ g: { filterType: 'text', conditions: [{ type: 'contains', filter: 'a' }] } }))).toEqual([
      ['filter', 'pagination'], // one page left
    ]);
    expect(await step(() => m.api.setGridOption('quickFilterText', 'a'))).toEqual([['quickFilter']]);
    expect(await step(() => m.api.setGridOption('pivotMode', true))).toEqual([['pivotMode']]);
    expect(await step(() => m.api.updateGridOptions({ pivotMode: false, quickFilterText: '' }))).toEqual([['pivotMode', 'quickFilter']]);
    expect(await step(() => m.api.applyColumnState({ state: [{ colId: 'g', rowGroup: true }] }))).toEqual([['columns']]);
    expect(await step(() => m.api.getDisplayedRowAtIndex(0)!.setExpanded(true))).toEqual([['expandedGroups']]);
    m.grid.destroy();
  });

  it('is one event for a burst, and none when nothing changed in the end', async () => {
    const m = setup();
    m.api.setColumnsVisible(['g'], false);
    m.api.setColumnWidths([{ colId: 'v', width: 400 }]);
    m.api.paginationGoToPage(1);
    await tick();
    expect(m.events).toEqual([['columns', 'pagination']]);
    m.events.length = 0;
    m.api.applyState(m.api.getState());
    m.api.setColumnsVisible(['g'], true);
    m.api.setColumnsVisible(['g'], false);
    m.api.applyTransaction({ add: [{ g: 'c', v: 4 }] });
    await tick();
    expect(m.events).toEqual([]);
    m.grid.destroy();
  });

  it('fires once at the end of a resize drag', async () => {
    const m = setup();
    const grip = m.header('v').querySelector('[data-au-resize]')!;
    grip.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100 }));
    for (const x of [120, 140, 160]) {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: x }));
      await m.frame();
    }
    expect(m.events).toEqual([]);
    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 160 }));
    await tick();
    expect(m.events).toEqual([['columns']]);
    m.grid.destroy();
  });

  it('reports a change still pending when the grid is destroyed', () => {
    const m = setup();
    m.api.paginationGoToPage(1);
    m.grid.destroy();
    expect(m.events).toEqual([['pagination']]);
  });
});
