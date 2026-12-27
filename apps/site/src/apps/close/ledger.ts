import { random } from '../../examples/data/orders';

/**
 * The September 2026 ledger of an invented pump maker, in thousands of euros.
 * Amounts are signed by their effect on profit: income is positive and costs are
 * negative. Every subtotal is then a plain sum, and a positive variance always
 * means more profit than planned.
 */
export type Status = 'signed' | 'review' | 'waiting' | 'open';

interface Center {
  id: string;
  name: string;
  /** Balance posted to the ledger, before any adjusting entry. */
  posted: number;
  budget: number;
  forecast: number;
  prior: number;
  /** October 2025 to August 2026. September comes from the ledger. */
  earlier: number[];
}
export interface Account {
  id: string;
  code: string;
  name: string;
  line: string;
  owner: string;
  /** Balance sheet account that takes the other side of an adjusting entry. */
  counter: string;
  late: string | null;
  centers: Center[];
}
export interface Line {
  id: string;
  path: string[];
  name: string;
  code: string;
  kind: 'line' | 'account' | 'center' | 'total' | 'ratio';
  account: string | null;
  adjustment: number | null;
  actual: number;
  budget: number;
  variance: number;
  variancePct: number | null;
  forecast: number;
  forecastVariance: number;
  prior: number;
  priorPct: number | null;
  trend: number[];
  status: Status | null;
  review: string;
  over: boolean;
  late: string | null;
  note: string | null;
  locked: boolean;
}
export interface Books {
  adjustments: ReadonlyMap<string, number>;
  status: ReadonlyMap<string, Status>;
  notes: ReadonlyMap<string, string>;
}

/** Both must be passed before a variance needs an explanation. */
export const THRESHOLD = { amount: 50, share: 0.05 };

const STRUCTURE: { id: string; name: string; children?: [string, string][] }[] = [
  { id: 'revenue', name: 'Net revenue' },
  { id: 'cos', name: 'Cost of sales' },
  { id: 'gross', name: 'Gross profit' },
  { id: 'gross-margin', name: 'Gross margin' },
  {
    id: 'opex',
    name: 'Operating expenses',
    children: [
      ['selling', 'Selling and distribution'],
      ['rnd', 'Research and development'],
      ['admin', 'Administration'],
      ['other', 'Other operating items'],
    ],
  },
  { id: 'operating', name: 'Operating profit' },
  { id: 'operating-margin', name: 'Operating margin' },
];

/** Center: name, actual, budget, forecast, September 2025. Costs are written as positive amounts here. */
type C = [string, number, number, number, number];
type Shape = 'sales' | 'volume' | 'flat' | 'loose';
interface Source {
  code: string;
  name: string;
  owner: string;
  status: Status;
  counter: string;
  shape: Shape;
  /** 1 for income, -1 for costs. */
  sign: 1 | -1;
  centers: C[];
  late?: string;
  note?: string;
  adjusted?: number;
}
const VARGA = 'Ines Varga', LIND = 'Tomas Lindqvist', OKORO = 'Ada Okoro', HADDAD = 'Sami Haddad';
const ACCRUED = '2410 Accrued expenses', INCOME = '1240 Accrued income', STOCK = '1310 Inventory';
const src = (sign: 1 | -1, shape: Shape, code: string, name: string, owner: string, status: Status, counter: string, centers: C[], more: Partial<Source> = {}): Source =>
  ({ sign, shape, code, name, owner, status, counter, centers, ...more });

const SOURCES: Record<string, Source[]> = {
  revenue: [
    src(1, 'sales', '4010', 'Industrial pumps', VARGA, 'signed', INCOME, [['Nordics', 5842, 5700, 5780, 5410], ['Central Europe', 9316, 9550, 9400, 8905], ['Overseas', 4127, 4480, 4350, 4268]]),
    src(1, 'sales', '4020', 'Valves and fittings', VARGA, 'signed', INCOME, [['Nordics', 2964, 2900, 2930, 2771], ['Central Europe', 5238, 5150, 5200, 4902], ['Overseas', 1685, 1640, 1660, 1598]]),
    src(1, 'loose', '4030', 'Spare parts', VARGA, 'review', INCOME, [['Central warehouse', 6412, 6020, 6250, 5744]], { note: 'Two refinery shutdown kits shipped in September. The budget had them in October.' }),
    src(1, 'flat', '4040', 'Service contracts', VARGA, 'signed', INCOME, [['Field service', 4386, 4300, 4350, 4012]]),
    src(1, 'loose', '4050', 'Commissioning', VARGA, 'waiting', INCOME, [['Field service', 1148, 1260, 1190, 1075]], { late: '€31k posted 5 October at 09:12. Cut-off was 2 October at 18:00.' }),
    src(-1, 'volume', '4090', 'Rebates and returns', VARGA, 'open', '2430 Rebates payable', [['Central Europe', 905, 880, 890, 842]]),
  ],
  cos: [
    src(-1, 'volume', '5010', 'Castings and raw materials', LIND, 'review', STOCK, [['Arnsund foundry', 4918, 4720, 4850, 4530], ['Kaldbach machining', 2236, 2260, 2250, 2140], ['Tirava assembly', 1044, 1060, 1050, 1012]]),
    src(-1, 'volume', '5020', 'Bought-in components', LIND, 'signed', STOCK, [['Kaldbach machining', 2148, 2110, 2130, 2016], ['Tirava assembly', 3872, 3790, 3820, 3604]]),
    src(-1, 'flat', '5110', 'Direct labor', LIND, 'signed', '2440 Payroll payable', [['Arnsund foundry', 2104, 2080, 2090, 1985], ['Kaldbach machining', 1966, 1940, 1950, 1870], ['Tirava assembly', 1612, 1650, 1640, 1540]]),
    src(-1, 'loose', '5210', 'Electricity and gas', LIND, 'review', ACCRUED, [['Arnsund foundry', 1186, 948, 1010, 902], ['Kaldbach machining', 342, 318, 325, 301], ['Tirava assembly', 128, 124, 126, 118]], { note: 'The foundry gas contract moved to index pricing on 1 September. The forecast now carries the higher price to year end.' }),
    src(-1, 'loose', '5220', 'Subcontracting', LIND, 'waiting', ACCRUED, [['Kaldbach machining', 1274, 1080, 1150, 1022]], { late: '€118k posted 5 October at 11:40. Cut-off was 2 October at 18:00.' }),
    src(-1, 'flat', '5310', 'Depreciation, plant', HADDAD, 'signed', '1190 Accumulated depreciation', [['Arnsund foundry', 812, 812, 812, 786], ['Kaldbach machining', 694, 694, 694, 671], ['Tirava assembly', 402, 402, 402, 398]]),
    src(-1, 'volume', '5410', 'Inbound freight', LIND, 'review', ACCRUED, [['Arnsund foundry', 286, 295, 290, 271], ['Kaldbach machining', 241, 240, 240, 232], ['Tirava assembly', 198, 205, 200, 190]]),
    src(-1, 'loose', '5510', 'Scrap and stock counts', LIND, 'open', STOCK, [['Arnsund foundry', 214, 180, 190, 176], ['Kaldbach machining', 96, 100, 98, 104], ['Tirava assembly', 58, 60, 60, 55]]),
    src(-1, 'loose', '5610', 'Maintenance', LIND, 'signed', ACCRUED, [['Arnsund foundry', 538, 560, 550, 512], ['Kaldbach machining', 466, 470, 470, 455], ['Tirava assembly', 231, 240, 235, 222]]),
  ],
  selling: [
    src(-1, 'flat', '6110', 'Sales salaries', OKORO, 'signed', '2440 Payroll payable', [['Nordics', 486, 480, 482, 455], ['Central Europe', 742, 750, 745, 701], ['Overseas', 318, 310, 315, 296]]),
    src(-1, 'volume', '6310', 'Outbound freight', OKORO, 'review', ACCRUED, [['Arnsund dispatch', 586, 562, 570, 540], ['Tirava dispatch', 470, 458, 462, 441]]),
    src(-1, 'flat', '6320', 'Warehousing', OKORO, 'signed', ACCRUED, [['Central warehouse', 412, 405, 408, 389]]),
    src(-1, 'loose', '6410', 'Trade fairs', OKORO, 'review', ACCRUED, [['Group marketing', 318, 240, 300, 226]], { note: 'The Brunnhaven trade fair was invoiced in September. The budget had it in October.' }),
    src(-1, 'loose', '6510', 'Customer warranty', OKORO, 'open', '2520 Warranty provision', [['Field service', 274, 310, 295, 288]]),
  ],
  rnd: [
    src(-1, 'flat', '6610', 'Engineering salaries', HADDAD, 'signed', '2440 Payroll payable', [['Hydraulics', 624, 630, 628, 590], ['Controls', 418, 430, 420, 372]]),
    src(-1, 'loose', '6620', 'Prototype materials', HADDAD, 'review', ACCRUED, [['Hydraulics', 187, 150, 165, 141]]),
    src(-1, 'loose', '6630', 'Testing and certificates', HADDAD, 'open', ACCRUED, [['Controls', 142, 145, 144, 128]]),
    src(1, 'flat', '6640', 'Capitalized development', HADDAD, 'review', '1110 Development costs', [['Controls', 215, 230, 220, 190]]),
  ],
  admin: [
    src(-1, 'flat', '6710', 'Office salaries', HADDAD, 'signed', '2440 Payroll payable', [['Finance', 296, 295, 295, 281], ['People', 148, 150, 149, 139], ['Group management', 342, 340, 340, 328]]),
    src(-1, 'loose', '6720', 'Software and IT', HADDAD, 'review', '1450 Prepaid expenses', [['Group IT', 468, 410, 430, 382]], { note: 'The 2027 planning license was charged in full. Move €52k to prepaid expenses before the lock.' }),
    src(-1, 'loose', '6730', 'Audit and legal', HADDAD, 'review', ACCRUED, [['Finance', 196, 185, 190, 172]], { adjusted: -14 }),
    src(-1, 'flat', '6740', 'Insurance', HADDAD, 'signed', '1450 Prepaid expenses', [['Finance', 124, 124, 124, 118]]),
    src(-1, 'loose', '6750', 'Offices and travel', HADDAD, 'open', ACCRUED, [['Group management', 238, 255, 245, 229]]),
    src(-1, 'flat', '6760', 'Depreciation, offices', HADDAD, 'signed', '1190 Accumulated depreciation', [['Finance', 164, 164, 164, 158]]),
  ],
  other: [
    src(1, 'flat', '6810', 'Government grants', HADDAD, 'signed', INCOME, [['Finance', 96, 96, 96, 88]]),
    src(-1, 'loose', '6820', 'Exchange differences', HADDAD, 'review', '1280 Currency revaluation', [['Treasury', 73, 0, 20, 18]], { note: 'Customer balances in foreign currency were revalued at the 30 September rates.' }),
    src(1, 'loose', '6830', 'Gain on asset disposals', HADDAD, 'open', '1150 Assets held for sale', [['Kaldbach machining', 42, 0, 40, 11]]),
  ],
};

/** Oct to Aug: sales pause in December and over the summer. */
const SEASON = [1.03, 1.02, 0.9, 0.97, 0.99, 1.05, 1.01, 1.02, 1.04, 0.91, 0.84];
const r = random(930);
const history = (from: number, to: number, shape: Shape): number[] =>
  SEASON.map((s, i) => {
    const level = from + (to - from) * ((i + 1) / 12);
    const season = shape === 'flat' ? 1 : shape === 'loose' ? 1 + (s - 1) * 0.5 : s;
    const noise = shape === 'flat' ? 0.012 : shape === 'loose' ? 0.16 : 0.045;
    return Math.round(level * season * (1 + (r() - 0.5) * noise));
  });

export const accounts: Account[] = Object.entries(SOURCES).flatMap(([line, list]) =>
  list.map((s) => ({
    id: s.code,
    code: s.code,
    name: s.name,
    line,
    owner: s.owner,
    counter: s.counter,
    late: s.late ?? null,
    centers: s.centers.map(([name, actual, budget, forecast, prior], i) => ({
      id: `${s.code}-${i + 1}`,
      name,
      posted: s.sign * actual - (i === 0 ? s.adjusted ?? 0 : 0),
      budget: s.sign * budget + 0,
      forecast: s.sign * forecast,
      prior: s.sign * prior,
      // The trend ends at the ledger, so a jump in September shows as one.
      earlier: history(s.sign * prior, s.sign * (budget || forecast), s.shape),
    })),
  })),
);
export const accountById = new Map(accounts.map((a) => [a.id, a]));

export function openingBooks(): Books {
  const all = Object.values(SOURCES).flat();
  return {
    adjustments: new Map(all.filter((s) => s.adjusted).map((s) => [`${s.code}-1`, s.adjusted!])),
    status: new Map(all.map((s) => [s.code, s.status])),
    notes: new Map(all.filter((s) => s.note).map((s) => [s.code, s.note!])),
  };
}

export const STATUS_TEXT: Record<Status, string> = { signed: 'Signed off', review: 'In review', waiting: 'Needs explanation', open: 'Not started' };

interface Sum { adjustment: number; actual: number; budget: number; forecast: number; prior: number; trend: number[] }
const ZERO: Sum = { adjustment: 0, actual: 0, budget: 0, forecast: 0, prior: 0, trend: Array(12).fill(0) };
const add = (a: Sum, b: Sum): Sum => ({
  adjustment: a.adjustment + b.adjustment,
  actual: a.actual + b.actual,
  budget: a.budget + b.budget,
  forecast: a.forecast + b.forecast,
  prior: a.prior + b.prior,
  trend: a.trend.map((v, i) => v + b.trend[i]!),
});
const share = (part: number, base: number): number | null => (base === 0 ? null : part / Math.abs(base));

/**
 * Every line of the statement, as a reporting server would send it. Amounts are
 * summed. Percentages and margins are worked out from those sums at each level.
 */
export function statement(books: Books): Line[] {
  const rows: Line[] = [];
  const make = (path: string[], name: string, kind: Line['kind'], s: Sum, more: Partial<Line> = {}): Line => {
    const variance = s.actual - s.budget;
    const variancePct = share(variance, s.budget);
    return {
      id: path[path.length - 1]!, path, name, code: '', kind, account: null,
      adjustment: s.adjustment || null, actual: s.actual, budget: s.budget, variance, variancePct,
      forecast: s.forecast, forecastVariance: s.actual - s.forecast,
      prior: s.prior, priorPct: share(s.actual - s.prior, s.prior), trend: s.trend,
      status: null, review: '', over: false, late: null, note: null, locked: true, ...more,
    };
  };
  const accountRows = (line: string, parent: string[]): Sum => {
    let total = ZERO;
    for (const a of accounts) {
      if (a.line !== line) continue;
      const at = rows.length;
      const path = [...parent, a.id];
      const status = books.status.get(a.id)!;
      const locked = status === 'signed';
      let sum = ZERO;
      for (const c of a.centers) {
        const adjustment = books.adjustments.get(c.id) ?? 0;
        const actual = c.posted + adjustment;
        const s: Sum = { adjustment, actual, budget: c.budget, forecast: c.forecast, prior: c.prior, trend: [...c.earlier, actual] };
        sum = add(sum, s);
        rows.push(make([...path, c.id], c.name, 'center', s, { account: a.id, locked }));
      }
      const row = make(path, a.name, 'account', sum, {
        code: a.code, account: a.id, locked, status, review: STATUS_TEXT[status], late: a.late, note: books.notes.get(a.id) ?? null,
      });
      row.over = isOver(row.variance, row.variancePct);
      rows.splice(at, 0, row);
      total = add(total, sum);
    }
    return total;
  };
  const signed = (lines: string[]): string => {
    const mine = accounts.filter((a) => lines.includes(a.line));
    return `${mine.filter((a) => books.status.get(a.id) === 'signed').length} of ${mine.length} signed off`;
  };
  const sums: Record<string, Sum> = {};
  for (const s of STRUCTURE) {
    if (s.children) {
      const at = rows.length;
      let total = ZERO;
      for (const [id, name] of s.children) {
        const here = rows.length;
        const sum = accountRows(id, [s.id, id]);
        rows.splice(here, 0, make([s.id, id], name, 'line', sum, { review: signed([id]) }));
        total = add(total, sum);
      }
      rows.splice(at, 0, make([s.id], s.name, 'line', total, { review: signed(s.children.map((c) => c[0])) }));
      sums[s.id] = total;
    } else if (SOURCES[s.id]) {
      const at = rows.length;
      const sum = (sums[s.id] = accountRows(s.id, [s.id]));
      rows.splice(at, 0, make([s.id], s.name, 'line', sum, { review: signed([s.id]) }));
    } else if (s.id === 'gross' || s.id === 'operating') {
      const sum = (sums[s.id] = s.id === 'gross' ? add(sums.revenue!, sums.cos!) : add(sums.gross!, sums.opex!));
      rows.push(make([s.id], s.name, 'total', sum));
    } else {
      const top = sums[s.id === 'gross-margin' ? 'gross' : 'operating']!;
      const base = sums.revenue!;
      const ratio: Sum = {
        adjustment: 0, actual: top.actual / base.actual, budget: top.budget / base.budget, forecast: top.forecast / base.forecast,
        prior: top.prior / base.prior, trend: top.trend.map((v, i) => v / base.trend[i]!),
      };
      // A change in a margin is in points. A percentage of a percentage would mislead.
      rows.push(make([s.id], s.name, 'ratio', ratio, { variancePct: null, priorPct: null }));
    }
  }
  return rows;
}

export const isOver = (variance: number, pct: number | null): boolean =>
  Math.abs(variance) >= THRESHOLD.amount && (pct === null || Math.abs(pct) >= THRESHOLD.share);
