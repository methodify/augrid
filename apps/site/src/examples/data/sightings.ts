import type { FilterModelMap, SortModelItem } from '@augrid/core';
import { random } from './orders';

/** One entry in a bird survey. */
export interface Sighting {
  id: string;
  /** null: the observer did not record it. */
  country: string | null;
  site: string;
  species: string;
  birds: number;
  seen: string;
}
/** A row for a whole country or site, with totals the server worked out. */
export interface SightingGroup {
  country: string | null;
  site?: string;
  birds: number;
  /** Different species seen. */
  speciesSeen: number;
}

const SITES: [string | null, string[]][] = [
  ['Finland', ['Hailuoto', 'Lemmenjoki', 'Parikkala']],
  ['India', ['Chilika', 'Keoladeo', 'Pangong', 'Thattekad']],
  [null, ['Site 1', 'Site 2']],
  ['Peru', ['Abra Málaga', 'Lomas de Lachay', 'Manu Road']],
  ['South Africa', ['De Hoop', 'Langebaan', 'Wakkerstroom']],
];
const SPECIES = ['Arctic tern', 'Barn owl', 'Common crane', 'Curlew sandpiper', 'Glossy ibis', 'Great egret', 'House swift', 'Kelp gull', 'Little stint', 'Osprey', 'Peregrine falcon', 'Ruff', 'Sanderling', 'Whimbrel'];
const PLACES = SITES.flatMap(([country, sites]) => sites.map((site) => ({ country, site })));

const r = random(7);
const log: Sighting[] = Array.from({ length: 12000 }, (_, i) => {
  const at = Math.floor(r() ** 1.4 * PLACES.length);
  const place = PLACES[at]!;
  const day = new Date(Date.UTC(2025, 0, 1 + Math.floor((i / 12000) * 365)));
  return {
    id: `B${String(i + 1).padStart(5, '0')}`,
    ...place,
    species: SPECIES[(at * 2 + Math.floor(r() * (5 + (at % 3)))) % SPECIES.length]!,
    birds: 1 + Math.floor(r() ** 3 * 60),
    seen: day.toISOString().slice(0, 10),
  };
});

type Row = Record<string, unknown>;
const passes = (row: Row, filters: Record<string, unknown>) =>
  Object.entries(filters as FilterModelMap).every(([col, model]) => {
    if (model.filterType === 'number')
      return model.conditions.every((c) => {
        const v = Number(row[col]);
        const want = c.filter ?? 0;
        return c.type === 'greaterThan' ? v > want : c.type === 'lessThan' ? v < want : c.type === 'equals' ? v === want : true;
      });
    if (model.filterType === 'text')
      return model.conditions.every((c) => {
        const v = String(row[col] ?? '').toLowerCase();
        const want = (c.filter ?? '').toLowerCase();
        return c.type === 'contains' ? v.includes(want) : c.type === 'startsWith' ? v.startsWith(want) : c.type === 'equals' ? v === want : true;
      });
    return true;
  });
const inOrder = <T>(rows: T[], sort: SortModelItem[]) =>
  [...rows].sort((a, b) => {
    for (const s of sort) {
      const x = (a as Row)[s.colId] as string | number, y = (b as Row)[s.colId] as string | number;
      if (x !== y) return ((x ?? '') < (y ?? '') ? -1 : 1) * (s.sort === 'asc' ? 1 : -1);
    }
    return 0;
  });

interface Query {
  startRow: number;
  endRow: number;
  sortModel: SortModelItem[];
  filterModel: Record<string, unknown>;
}
export interface Page<T> {
  rows: T[];
  total: number;
}

/** A pretend server: every answer takes `latency` milliseconds. Set `offline` to make requests fail. */
export function connect(latency = 400) {
  const answer = <T>(rows: T[], q: Query) =>
    new Promise<Page<T>>((resolve, reject) =>
      setTimeout(() => {
        if (api.offline) reject(new Error('The server is offline'));
        else resolve({ rows: inOrder(rows, q.sortModel).slice(q.startRow, q.endRow), total: rows.length });
      }, latency),
    );
  const api = {
    offline: false,

    /** A flat window of the log. */
    list: (q: Query) => answer(log.filter((s) => passes(s as unknown as Row, q.filterModel)), q),

    /** The children of one group: countries, then sites, then sightings. */
    children(path: (string | number | null)[], q: Query): Promise<Page<Sighting | SightingGroup>> {
      const rows = log.filter(
        (s) => passes(s as unknown as Row, q.filterModel) && (path.length < 1 || s.country === path[0]) && (path.length < 2 || s.site === path[1]),
      );
      if (path.length === 2) return answer(rows, q);
      const key = path.length === 0 ? 'country' : 'site';
      const groups = new Map<string | null, Sighting[]>();
      for (const s of rows) {
        const own = groups.get(s[key]);
        if (own) own.push(s);
        else groups.set(s[key], [s]);
      }
      return answer(
        PLACES.map((p) => p[key])
          .filter((k, i, all) => all.indexOf(k) === i && groups.has(k))
          .map((k) => {
            const own = groups.get(k)!;
            return {
              country: own[0]!.country,
              ...(key === 'site' && { site: own[0]!.site }),
              birds: own.reduce((n, s) => n + s.birds, 0),
              speciesSeen: new Set(own.map((s) => s.species)).size,
            };
          }),
        q,
      );
    },
  };
  return api;
}
