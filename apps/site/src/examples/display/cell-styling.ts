import { createGrid, type ColDef, type GridApi } from '@augrid/core';

interface Station {
  id: string;
  station: string;
  pm25: number;
  pm10: number;
  no2: number;
  ozone: number;
  online: boolean;
}
const DATA: [string, number, number, number, number, boolean][] = [
  ['Cathedral Square', 31, 52, 48, 61, true],
  ['Eastern bypass', 58, 97, 112, 40, true],
  ['Botanic garden', 9, 18, 14, 88, true],
  ['Ferry terminal', 22, 39, 71, 55, true],
  ['Kiln Lane school', 0, 0, 0, 0, false],
  ['North industrial park', 47, 122, 83, 37, true],
  ['Ridgeway heights', 12, 21, 19, 124, true],
  ['Stadium', 27, 44, 57, 66, true],
];
const rowData = DATA.map(([station, pm25, pm10, no2, ozone, online]): Station => ({ id: station, station, pm25, pm10, no2, ozone, online }));

/** Micrograms per cubic meter: watch above the first number, alert above the second. */
const LEVELS: Record<string, [number, number]> = { pm25: [25, 50], pm10: [50, 100], no2: [50, 100], ozone: [80, 120] };

const css = `
.aq-watch { color: light-dark(#8a5300, #f5c06b); }
.aq-alert { color: light-dark(#b42318, #ff9a8d); font-weight: 700; }
.aq-alert .au-cell-value::before { content: '▲ '; font-size: 9px; }
.aq-offline {
  --au-background-color: light-dark(#f1f2f4, #24272c);
  --au-odd-row-background-color: light-dark(#f1f2f4, #24272c);
  color: light-dark(#6b7280, #9aa3b2);
  font-style: italic;
}`;

const reading = (field: string, headerName: string): ColDef<Station> => {
  const [watch, alert] = LEVELS[field]!;
  return {
    field,
    headerName,
    width: 110,
    cellDataType: 'number',
    cellClassRules: {
      'aq-watch': (p) => Number(p.value) > watch && Number(p.value) <= alert,
      'aq-alert': (p) => Number(p.value) > alert,
    },
    valueFormatter: (p) => (p.data?.online ? String(p.value) : 'No data'),
  };
};

export default function (host: HTMLElement): GridApi<Station> {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);

  return createGrid<Station>(host, {
    rowData,
    getRowId: (p) => p.data.id,
    columnDefs: [
      { field: 'station', flex: 1, minWidth: 180 },
      reading('pm25', 'PM2.5'),
      reading('pm10', 'PM10'),
      { ...reading('no2', 'NO₂'), columnRule: { style: 'double' } },
      reading('ozone', 'Ozone'),
    ],
    rowClassRules: { 'aq-offline': (p) => p.data?.online === false },
  });
}
