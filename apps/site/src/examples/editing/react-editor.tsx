import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { CellEditorParams, ColDef, GridApi } from '@augrid/core';
import { AuGrid, reactComponent } from '@augrid/react';
import { formatDay, makeShifts, ROLES, type Shift } from '../data/crew';

type EditorProps = CellEditorParams<Shift> & { onValueChange: (value: unknown) => void };

function RolePicker({ value, onValueChange, stopEditing }: EditorProps) {
  const [role, setRole] = useState(value as string);
  const pick = (next: string) => {
    setRole(next);
    onValueChange(next); // the grid commits the last value reported here
  };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, padding: 6 }}>
      {ROLES.map((r) => (
        <button
          key={r}
          type="button"
          autoFocus={r === value}
          aria-pressed={r === role}
          style={{ fontWeight: r === role ? 700 : 400 }}
          onFocus={() => pick(r)}
          onClick={() => {
            pick(r);
            stopEditing();
          }}
        >
          {r}
        </button>
      ))}
    </div>
  );
}

// Outside the component, so their identity never changes between renders.
const rowData = makeShifts();
const columnDefs: ColDef<Shift>[] = [
  { field: 'person', width: 190 },
  { field: 'role', width: 160, editable: true, cellEditor: reactComponent(RolePicker), cellEditorPopup: true },
  { field: 'day', width: 140, valueFormatter: (p) => formatDay(p.value) },
  { field: 'hours', width: 100 },
];

export default function (host: HTMLElement): GridApi<Shift> {
  let api!: GridApi<Shift>;
  flushSync(() =>
    createRoot(host).render(
      <AuGrid<Shift> rowData={rowData} columnDefs={columnDefs} getRowId={(p) => p.data.id} onGridReady={(e) => { api = e.api; }} />,
    ),
  );
  return api;
}
