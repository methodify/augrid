import { createGrid, type CellRendererComp, type CellRendererParams, type ColDef, type GridApi, type ValueFormatterParams } from '@augrid/core';
import { labSamples, type LabSample } from '../data/lab-samples';

/** One place that says what `value` is for this column. */
const result = (params: ValueFormatterParams<LabSample>): string => {
  const value = params.value as LabSample['result'];
  return value === null ? 'Running' : `${value} ${params.data?.unit ?? ''}`;
};

class Gauge implements CellRendererComp<LabSample> {
  private bar = document.createElement('meter');

  init(params: CellRendererParams<LabSample>): HTMLElement {
    this.bar.style.width = '100%';
    this.refresh(params);
    return this.bar;
  }

  refresh({ data }: CellRendererParams<LabSample>): boolean {
    this.bar.max = data?.limit ?? 1;
    this.bar.value = data?.result ?? 0;
    this.bar.title = `Limit ${data?.limit} ${data?.unit}`;
    return true;
  }
}

const columnDefs: ColDef<LabSample>[] = [
  { field: 'id', headerName: 'Sample', width: 110 },
  { field: 'site.name', headerName: 'Site', width: 150 },
  { field: 'test', width: 120 },
  { field: 'result', width: 130, cellDataType: 'number', valueFormatter: result },
  { colId: 'gauge', headerName: 'Share of limit', flex: 1, minWidth: 140, cellRenderer: Gauge },
];

export default function (host: HTMLElement): GridApi<LabSample> {
  return createGrid<LabSample>(host, { rowData: labSamples, columnDefs, getRowId: (p) => p.data.id });
}
