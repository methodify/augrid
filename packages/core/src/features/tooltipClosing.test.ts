import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';

interface Row { id: string; qty: number }
let m: ReturnType<typeof mountGrid<Row>>;
const tip = () => document.querySelector('.au-tooltip')?.textContent ?? null;
const hover = (el: Element) => {
  el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  vi.advanceTimersByTime(600);
};

beforeEach(() => {
  vi.useFakeTimers();
  m = mountGrid<Row>({
    columnDefs: [{ field: 'qty', editable: true, tooltipValueGetter: (p) => (p.value === 0 ? null : `now ${String(p.value)}`) }],
    rowData: [{ id: 'a', qty: 1 }, { id: 'b', qty: 2 }],
    getRowId: (p) => p.data.id,
  });
  hover(m.cell(0, 'qty'));
  expect(tip()).toBe('now 1');
});
afterEach(() => {
  m.api.destroy();
  m.host.remove();
  vi.useRealTimers();
});

describe('closing a tooltip', () => {
  it.each([
    ['a mouse button', () => m.cell(0, 'qty').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))],
    ['a key', () => m.key(m.cell(0, 'qty'), 'ArrowDown')],
    ['a context menu', () => m.api.showContextMenu({ rowIndex: 0, colId: 'qty' })],
    ['an editor', () => m.api.startEditingCell({ rowIndex: 0, colId: 'qty' })],
  ])('%s closes it until the pointer has left the cell', (_name, act) => {
    act();
    expect(tip()).toBeNull();
    hover(m.cell(0, 'qty'));
    expect(tip()).toBeNull();
    m.api.stopEditing(true);
    hover(m.cell(1, 'qty'));
    expect(tip()).toBe('now 2');
    hover(m.cell(0, 'qty'));
    expect(tip()).toBe('now 1');
  });

  it('a press before the delay is over cancels it, and a modifier key alone does nothing', () => {
    m.key(m.cell(0, 'qty'), 'Control');
    expect(tip()).toBe('now 1');
    m.cell(1, 'qty').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    m.cell(1, 'qty').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    vi.advanceTimersByTime(2000);
    expect(tip()).toBeNull();
  });

  it('closes when the pointer moves to a header', () => {
    hover(m.header('qty'));
    expect(tip()).toBeNull();
  });
});

describe('a cell that changes under its open tooltip', () => {
  it('reads the stored and the pending value again, and closes without text', () => {
    m.api.getRowNode('a')!.setDataValue('qty', 5);
    m.paint();
    expect(tip()).toBe('now 5');
    m.api.setPendingValues([{ rowId: 'a', colId: 'qty', value: 7, from: 5 }]);
    m.paint();
    expect(tip()).toBe('now 7');
    m.api.setPendingValues([{ rowId: 'a', colId: 'qty', value: 0, from: 5 }]);
    m.paint();
    expect(tip()).toBeNull();
  });

  it('closes when a sort puts another row there', () => {
    m.api.setSortModel([{ colId: 'qty', sort: 'desc' }]);
    m.paint();
    expect(tip()).toBeNull();
  });

  it('leaves a framework component in its container for the framework to unmount', () => {
    const mounts: HTMLElement[] = [];
    m.ctx.frameworkAdapter = {
      render: (_component, _props, container) => {
        container.innerHTML = '<em>framework tip</em>';
        mounts.push(container);
        // React unmounts after this returns, and throws if its node is gone.
        return () => {};
      },
    };
    m.api.updateGridOptions({ columnDefs: [{ field: 'qty', tooltipField: 'qty', tooltipComponent: { __frameworkComponent: {} } }] });
    m.paint();
    hover(m.cell(1, 'qty'));
    expect(tip()).toBe('framework tip');
    hover(m.header('qty'));
    expect(tip()).toBeNull();
    expect(mounts[0]!.innerHTML).toBe('<em>framework tip</em>');
  });
});
