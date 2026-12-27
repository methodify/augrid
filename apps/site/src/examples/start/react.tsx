import { createContext, useContext, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { AuGrid, reactComponent, type CellRendererParams, type ColDef, type GridApi } from '@augrid/react';
import { portCalls, type PortCall } from '../data/port-calls';

type Unit = 'tonnes' | 'containers';
const UnitContext = createContext<Unit>('tonnes');

/** Rendered inside a grid cell, and still reads context from the app around the grid. */
function Load(params: CellRendererParams<PortCall>) {
  const unit = useContext(UnitContext);
  const tonnes = Number(params.value);
  return unit === 'tonnes' ? <>{tonnes.toLocaleString('en-US')} t</> : <>{Math.ceil(tonnes / 14)} boxes</>;
}
const load = reactComponent(Load);

export function BerthPlan({ onReady }: { onReady: (api: GridApi<PortCall>) => void }) {
  const [calls, setCalls] = useState(portCalls);
  const [unit, setUnit] = useState<Unit>('tonnes');
  const total = calls.reduce((sum, call) => sum + call.tonnes, 0);

  // Memoized: a new array would rebuild the columns on every render.
  const columnDefs = useMemo<ColDef<PortCall>[]>(
    () => [
      { field: 'id', headerName: 'Call', width: 110 },
      { field: 'vessel', flex: 1, minWidth: 150 },
      { field: 'terminal', width: 140 },
      { field: 'tonnes', headerName: 'Load', width: 130, editable: true, cellRenderer: load },
      { field: 'status', width: 120 },
    ],
    [],
  );

  return (
    <UnitContext value={unit}>
      <div className="example-bar">
        <button type="button" onClick={() => setUnit(unit === 'tonnes' ? 'containers' : 'tonnes')}>
          Show {unit === 'tonnes' ? 'containers' : 'tonnes'}
        </button>
        <output>{total.toLocaleString('en-US')} t across {calls.length} calls</output>
      </div>
      <AuGrid<PortCall>
        style={{ flex: 1, minHeight: 0, height: 'auto' }}
        rowData={calls}
        columnDefs={columnDefs}
        getRowId={(params) => params.data.id}
        readOnlyEdit
        onCellEditRequest={(event) =>
          setCalls((prev) => prev.map((call) => (call.id === event.node.id ? { ...call, [event.colId]: event.newValue } : call)))
        }
        onGridReady={(event) => onReady(event.api)}
      />
    </UnitContext>
  );
}

// The documentation page mounts examples through a function. Your app renders <BerthPlan /> as usual.
export default function (host: HTMLElement): GridApi<PortCall> {
  let api!: GridApi<PortCall>;
  flushSync(() => createRoot(host).render(<BerthPlan onReady={(a) => (api = a)} />));
  return api;
}
