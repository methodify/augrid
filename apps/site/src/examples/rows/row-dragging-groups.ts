import { createGrid, type GridApi } from '@augrid/core';

interface Volunteer {
  id: string;
  name: string;
  team: string;
  arrives: string;
}

const volunteers: Volunteer[] = [
  { id: 'v1', name: 'Amara Diallo', team: 'Stage', arrives: '09:00' },
  { id: 'v2', name: 'Lukas Brandt', team: 'Stage', arrives: '10:30' },
  { id: 'v3', name: 'Priya Raman', team: 'Kitchen', arrives: '08:00' },
  { id: 'v4', name: 'Mateo Fuentes', team: 'Kitchen', arrives: '08:30' },
  { id: 'v5', name: 'Sofie Lindqvist', team: 'Kitchen', arrives: '11:00' },
  { id: 'v6', name: 'Kofi Mensah', team: 'First aid', arrives: '09:00' },
];

export default function (host: HTMLElement): GridApi<Volunteer> {
  return createGrid<Volunteer>(host, {
    rowData: volunteers,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'team', rowGroup: true },
      { field: 'name', width: 200, rowDrag: true },
      { field: 'arrives', width: 110 },
    ],
    autoGroupColumnDef: {
      headerName: 'Team',
      width: 180,
      cellRendererParams: { innerRenderer: (p: { node: { group: boolean } }) => (p.node.group ? null : '') },
    },
    groupDefaultExpanded: -1,
    onRowDragEnd: (e) => {
      const over = e.overNode;
      const team = over?.group ? over.key : over?.data?.team;
      if (!e.data || !team || team === e.data.team) return;
      e.api.applyTransaction({ update: [{ ...e.data, team }] });
    },
  });
}
