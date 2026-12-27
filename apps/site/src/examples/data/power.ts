import { random } from './orders';

/** Small power stations, with what each could produce and what it did produce. */
export interface Site {
  id: string;
  name: string;
  country: string;
  source: 'Wind' | 'Solar' | 'Hydro';
  opened: number;
  /** Megawatts. */
  capacity: number;
  /** Gigawatt-hours over the last year. */
  output: number;
}

/** One site's output in one quarter. */
export interface Reading {
  id: string;
  country: string;
  source: Site['source'];
  site: string;
  year: number;
  quarter: string;
  /** Gigawatt-hours. */
  output: number;
}

const NAMES: Record<string, string[]> = {
  Chile: ['Cerro Alto', 'Llano Seco', 'Punta Brava', 'Quebrada Honda', 'Salar Norte', 'Valle Umbrío'],
  Kenya: ['Kijani Ridge', 'Mbuni Plains', 'Nyota Hill', 'Savanna East', 'Tembo Falls', 'Upepo Pass'],
  Norway: ['Fossdal', 'Granvik', 'Isfjell', 'Lakseelva', 'Nordhamn', 'Storvatn'],
  Portugal: ['Barragem Velha', 'Campo Raso', 'Moinho Novo', 'Ribeira Funda', 'Serra Fria', 'Vale do Sol'],
};
/** Share of the year each source runs at full power, roughly. */
const LOAD = { Wind: 0.36, Solar: 0.21, Hydro: 0.47 };
const SEASON = { Wind: [1.25, 0.9, 0.75, 1.1], Solar: [0.6, 1.35, 1.4, 0.65], Hydro: [0.9, 1.3, 1.0, 0.8] };
const SOURCES = ['Wind', 'Solar', 'Hydro'] as const;

const r = random(41);
export const sites: Site[] = Object.entries(NAMES).flatMap(([country, names], c) =>
  names.map((name, i) => {
    const source = SOURCES[(i + c) % 3]!;
    const capacity = 5 * (2 + Math.floor(r() * 22));
    return {
      id: `${country}-${i + 1}`,
      name,
      country,
      source,
      opened: 1998 + Math.floor(r() * 27),
      capacity,
      output: Math.round(capacity * 8.76 * LOAD[source] * (0.85 + r() * 0.3)),
    };
  }),
);

export const readings: Reading[] = sites.flatMap((s) =>
  [2024, 2025].flatMap((year) =>
    SEASON[s.source].map((k, q) => ({
      id: `${s.id}-${year}-${q + 1}`,
      country: s.country,
      source: s.source,
      site: s.name,
      year,
      quarter: `Q${q + 1}`,
      output: Math.round((s.output / 4) * k * (0.9 + r() * 0.2)),
    })),
  ),
);
