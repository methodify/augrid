import { createGrid, type GridApi, type TooltipComp, type TooltipCompParams } from '@augrid/core';

interface Loan {
  id: string;
  object: string;
  lender: string;
  condition: string;
  value: number;
  humidity: [number, number];
  now: number;
}
const rowData: Loan[] = [
  { id: 'L-11', object: 'Astrolabe with silver rete', lender: 'Navigation Trust of Porto Belém', condition: 'Stable. Light wear on the alidade, photographed on arrival.', value: 84000, humidity: [35, 50], now: 44 },
  { id: 'L-12', object: 'Indigo-dyed fishing coat', lender: 'Aomori Textile Archive', condition: 'Fragile at both cuffs. Display flat, never on a stand.', value: 12500, humidity: [45, 55], now: 58 },
  { id: 'L-13', object: 'Field notebook, 1911', lender: 'Private lender', condition: 'Spine repaired. Turn one page a month.', value: 7000, humidity: [35, 45], now: 41 },
  { id: 'L-14', object: 'Carved cedar paddle', lender: 'Salish Coast Cultural Center', condition: 'Stable. Old crack near the grip, not growing.', value: 31000, humidity: [45, 60], now: 52 },
  { id: 'L-15', object: 'Tin-glazed drug jar', lender: 'Apothecary House, Faenza', condition: 'Chip at the rim, noted before the loan.', value: 9800, humidity: [30, 60], now: 47 },
];

/** The grid decides when and where the card shows. This only builds what is inside. */
class HumidityCard implements TooltipComp<Loan> {
  init(p: TooltipCompParams<Loan>) {
    const [low, high] = p.data!.humidity;
    const card = document.createElement('div');
    card.style.cssText = 'width: 210px; padding: 4px 2px; line-height: 1.5';
    const title = document.createElement('strong');
    title.textContent = p.tip;
    const scale = document.createElement('div');
    scale.style.cssText = 'position: relative; height: 8px; margin: 10px 0 6px; border-radius: 4px; background: color-mix(in srgb, currentColor 25%, transparent)';
    const safe = document.createElement('div');
    safe.style.cssText = `position: absolute; inset: 0 ${100 - high}% 0 ${low}%; background: #3fae74; border-radius: 4px`;
    const now = document.createElement('div');
    now.style.cssText = `position: absolute; left: ${p.data!.now}%; top: -4px; width: 2px; height: 16px; background: currentColor`;
    scale.append(safe, now);
    card.append(title, scale, `Agreed range ${low}% to ${high}%`);
    return card;
  }
}

export default function (host: HTMLElement): GridApi<Loan> {
  return createGrid<Loan>(host, {
    rowData,
    getRowId: (p) => p.data.id,
    tooltipShowDelay: 150,
    suppressHeaderMenuButton: true,
    columnDefs: [
      { field: 'object', width: 190 },
      // The full text of a cell that is cut off.
      { field: 'condition', flex: 1, minWidth: 170, tooltipField: 'condition' },
      // Text that is not in the cell.
      {
        field: 'value',
        headerName: 'Insured for',
        width: 130,
        valueFormatter: (p) => `€${Number(p.value).toLocaleString('en-US')}`,
        tooltipValueGetter: (p) => `Covered by ${p.data!.lender}`,
      },
      // Your own content.
      {
        field: 'now',
        headerName: 'Humidity',
        headerTooltip: 'Relative humidity in the display case',
        width: 110,
        valueFormatter: (p) => `${p.value}%`,
        tooltipValueGetter: (p) => {
          const [low, high] = p.data!.humidity;
          return Number(p.value) > high ? 'Too humid' : Number(p.value) < low ? 'Too dry' : 'Within range';
        },
        tooltipComponent: HumidityCard,
      },
    ],
  });
}
