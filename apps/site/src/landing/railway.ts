/** One invented railway line: the morning timetable, and a week of boardings. */
export const STATIONS = ['Port Ellery', 'Saltmarsh Road', 'Harrow Cross', 'Kestrel Bridge', 'Dunmore Junction', 'Linden Green', 'Coldwater', 'Ashby Moor', 'Fenn Summit', 'Larkhill', 'Brantley'];

export interface Train { id: string; no: string; express: boolean; }
const DEPARTURES: [no: string, time: string, express?: true][] = [
  ['101', '06:30'], ['1', '06:55', true], ['103', '07:02'], ['105', '07:24'], ['3', '07:48', true],
  ['107', '08:00'], ['109', '08:20'], ['5', '08:46', true], ['111', '08:58'],
];
export const TRAINS: Train[] = DEPARTURES.map(([no, , express]) => ({ id: `t${no}`, no, express: !!express }));

const STOPPING = [6, 5, 7, 8, 5, 6, 9, 8, 7, 6]; // minutes between stations
const EXPRESS = [4, 4, 5, 6, 4, 5, 7, 6, 5, 5];
const EXPRESS_CALLS = new Set([0, 4, 6, 10]);
const HEADWAY = 3; // minutes behind the train in front

/** "8:02", "802", or "08.02" as minutes after midnight. */
export function toMinutes(text: unknown): number | null {
  const m = /^\s*(\d{1,2})[:. ]?(\d{2})\s*$/.exec(String(text));
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
}
export const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** times[train][station], in minutes after midnight. */
export type Times = number[][];
export const ORIGINAL: Times = DEPARTURES.map(([, time, express]) => {
  const out = [toMinutes(time)!];
  for (const run of express ? EXPRESS : STOPPING) out.push(out[out.length - 1]! + run);
  return out;
});
/** Does this train stop here, or pass through? */
export const calls = (train: number, station: number) => !TRAINS[train]!.express || EXPRESS_CALLS.has(station);

/** A late train can win back a minute on the longer sections. */
const FASTEST = ORIGINAL.map((times) => times.slice(1).map((m, i) => { const run = m - times[i]!; return run >= 8 ? run - 1 : run; }));

/** Every time on the line once `edits` ("train,station" to minutes) are applied to the stored timetable. */
export function reschedule(stored: Times, edits: ReadonlyMap<string, number>): Times {
  const out = stored.map((t) => [...t]);
  for (let t = 0; t < out.length; t++)
    for (let s = 0; s < STATIONS.length; s++)
      out[t]![s] = Math.max(
        edits.get(`${t},${s}`) ?? stored[t]![s]!,
        s ? out[t]![s - 1]! + FASTEST[t]![s - 1]! : 0,
        t ? out[t - 1]![s]! + HEADWAY : 0,
      );
  return out;
}

/* ---------- boardings ---------- */
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type Day = (typeof DAYS)[number];
export type Boarding = { id: string; district: string; station: string; part: string; weeks: number[] } & Record<Day, number>;
const DISTRICTS: [string, string[]][] = [['Coast', STATIONS.slice(0, 4)], ['Vale', STATIONS.slice(4, 7)], ['Uplands', STATIONS.slice(7)]];
const SIZE = [2140, 310, 620, 480, 1730, 290, 910, 180, 140, 360, 1280];
const DAY_SHARE = [1, 1.04, 1.06, 1.03, 1.12, 0.74, 0.52];
const PARTS: [string, number][] = [['04:00 to 10:00', 0.44], ['10:00 to 16:00', 0.21], ['16:00 to 24:00', 0.35]];
const noise = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

export const BOARDINGS: Boarding[] = DISTRICTS.flatMap(([district, stations]) =>
  stations.flatMap((station) => {
    const i = STATIONS.indexOf(station);
    return PARTS.map(([part, share], p) => ({
      id: `${station}/${part}`, district, station, part,
      ...(Object.fromEntries(DAYS.map((d, k) => [d, Math.round(SIZE[i]! * share * DAY_SHARE[k]! * (0.9 + 0.2 * noise(i * 31 + p * 7 + k)))])) as Record<Day, number>),
      weeks: Array.from({ length: 12 }, (_, w) => Math.round(SIZE[i]! * share * 6 * (1 + ((noise(i + 3) - 0.42) * w) / 11 + 0.12 * (noise(i * 9 + p + w * 3) - 0.5)))),
    }));
  }),
);
