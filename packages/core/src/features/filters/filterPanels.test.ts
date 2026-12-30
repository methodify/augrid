import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../../test/mountGrid.js';
import type { ColDef } from '../../types/colDef.js';
import type { FilterComp, FilterParams } from '../../types/filter.js';

interface Row { name: string | null; n?: number }
const setColumn: ColDef<Row>[] = [{ field: 'name', filter: 'set', floatingFilter: true, pinned: 'left' }];

afterEach(() => (document.body.textContent = ''));

function openSet(rowData: Row[], saved?: (string | null)[]) {
  const m = mountGrid<Row>({ rowData, columnDefs: setColumn, floatingFilter: true });
  if (saved) m.api.setFilterModel({ name: { filterType: 'set', values: saved } });
  const trigger = m.host.querySelector<HTMLInputElement>('.au-set-filter-trigger')!;
  const popup = () => m.host.querySelector<HTMLElement>('.au-set-filter-popup');
  const toggle = (text: string): void =>
    [...popup()!.querySelectorAll<HTMLElement>('.au-set-filter-list label')]
      .find((l) => l.textContent!.trim() === text)!
      .querySelector('input')!
      .click();
  return { ...m, trigger, popup, toggle, values: () => (m.api.getFilterModel().name as { values: unknown[] } | undefined)?.values };
}

describe('set filter', () => {
  it('unticking one of 12,000 values hides only that one', () => {
    const rowData: Row[] = Array.from({ length: 12_000 }, (_, i) => ({ name: `v${String(i).padStart(5, '0')}` }));
    const g = openSet([...rowData, { name: null }]);
    g.trigger.click();
    g.toggle('v00003');
    expect(g.api.getDisplayedRowCount()).toBe(12_000);
    g.toggle('v00003');
    expect(g.values()).toBeUndefined();
  });

  it('keeps values of a saved model that no row has now', () => {
    const g = openSet([{ name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'ab' }], ['a', 'gone1', 'gone2']);
    g.trigger.click();
    const all = g.popup()!.querySelector<HTMLInputElement>('.au-set-filter-row input')!;
    expect([all.checked, all.indeterminate]).toEqual([false, true]);
    g.toggle('ab');
    expect(g.values()).toEqual(['a', 'ab', 'gone1', 'gone2']);
    expect(g.api.getDisplayedRowCount()).toBe(2);
  });

  it('opens and closes from the keyboard', () => {
    const g = openSet([{ name: 'a' }, { name: 'b' }]);
    expect(g.trigger.getAttribute('aria-label')).toBe('Filter Name');
    for (const key of ['Enter', ' ', 'ArrowDown']) {
      g.trigger.focus();
      expect(g.key(g.trigger, key).defaultPrevented).toBe(true);
      expect(g.trigger.getAttribute('aria-expanded')).toBe('true');
      expect(g.popup()!.contains(document.activeElement)).toBe(true);
      g.key(document.activeElement!, 'Escape');
      expect(g.popup()).toBeNull();
      expect(document.activeElement).toBe(g.trigger);
      expect(g.trigger.getAttribute('aria-expanded')).toBe('false');
    }
  });

  it('closes when Tab moves on, and not when the trigger is pressed', () => {
    const g = openSet([{ name: 'a' }]);
    const outside = document.body.appendChild(document.createElement('button'));
    g.trigger.click();
    g.trigger.focus();
    expect(g.popup()).not.toBeNull();
    g.popup()!.querySelector('input')!.focus();
    outside.focus();
    expect(g.popup()).toBeNull();
  });
});

describe('custom filter', () => {
  const destroyed = vi.fn();
  const atLeast = (min: number) =>
    class implements FilterComp<Row> {
      private params!: FilterParams<Row>;
      init(p: FilterParams<Row>): void { this.params = p; }
      isFilterActive(): boolean { return true; }
      doesFilterPass(node: Parameters<FilterComp<Row>['doesFilterPass']>[0]): boolean {
        const extra = (this.params.colParams as { extra?: number } | undefined)?.extra ?? 0;
        return (this.params.getValue(node) as number) >= min + extra;
      }
      getModel(): unknown { return {}; }
      setModel(): void {}
      destroy(): void { destroyed(); }
    };
  const rowData: Row[] = [1, 2, 3, 4].map((n) => ({ name: 'x', n }));

  it('follows a new class and new filterParams, and goes with its column', () => {
    destroyed.mockClear();
    const First = atLeast(2);
    const Second = atLeast(4);
    const defs = (filter: ColDef<Row>['filter'], filterParams?: ColDef<Row>['filterParams']): ColDef<Row>[] => [
      { field: 'name' },
      { field: 'n', filter, filterParams },
    ];
    const { api } = mountGrid<Row>({ rowData, columnDefs: defs(First, { onUse: () => 1 }) });
    api.setFilterModel({ n: { filterType: 'custom', model: {} } });
    expect(api.getDisplayedRowCount()).toBe(3);

    api.setGridOption('columnDefs', defs(First, { onUse: () => 2 })); // the same, written inline
    expect(destroyed).not.toHaveBeenCalled();
    api.setGridOption('columnDefs', defs(First, { extra: 1 }));
    expect(api.getDisplayedRowCount()).toBe(2);
    api.setGridOption('columnDefs', defs(Second));
    expect(api.getDisplayedRowCount()).toBe(1);
    expect(destroyed).toHaveBeenCalledTimes(2);
    api.setGridOption('columnDefs', [{ field: 'name' }]);
    expect(destroyed).toHaveBeenCalledTimes(3);
  });
});
