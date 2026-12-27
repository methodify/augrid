import { expect, it } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';

interface Row { id: string }
const getRowId = (p: { data: Row }) => p.data.id;
const data = Array.from({ length: 6 }, (_, i) => ({ id: `r${i}` }));

it.each(['infinite', 'serverSide'] as const)('%s: rows loaded again after a sort are still selected', (rowModelType) => {
  const m = mountGrid<Row>({
    columnDefs: [{ field: 'id' }],
    rowModelType,
    getRowId,
    rowSelection: 'multiRow',
    datasource: { getRows: (p) => p.success({ rowData: [...data].reverse(), lastRow: 6 }) },
    serverSideDatasource: { getRows: (p) => p.success({ rowData: [...data].reverse(), rowCount: 6 }) },
  });
  m.api.getRowNode('r1')!.setSelected(true);
  m.api.setSortModel([{ colId: 'id', sort: 'asc' }]);
  const node = m.api.getRowNode('r1')!;
  expect(node.isSelected()).toBe(true);
  expect(m.api.getSelectedNodes()).toEqual([node]);
  node.setSelected(false);
  expect(m.api.getSelectedRows()).toEqual([]);
  m.grid.destroy();
});
