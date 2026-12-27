import { random } from '../../examples/data/orders';

/* Times are minutes from Monday 14 September 2026, 00:00. */
export const NOW = 9 * 60 + 40;
export const DAY = 1440;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export interface Berth {
  name: string;
  /** Longest ship it takes, in meters. */
  length: number;
  cranes: string[];
  /** Free reefer plugs in the yard block behind it. */
  plugs: number;
}
export const BERTHS: Berth[] = [
  { name: 'Berth 1', length: 400, cranes: ['QC 01', 'QC 02', 'QC 03', 'QC 04'], plugs: 240 },
  { name: 'Berth 2', length: 350, cranes: ['QC 05', 'QC 06', 'QC 07', 'QC 08'], plugs: 180 },
  { name: 'Berth 3', length: 300, cranes: ['QC 09', 'QC 10', 'QC 11'], plugs: 120 },
  { name: 'Berth 4', length: 190, cranes: ['QC 12', 'QC 13'], plugs: 60 },
];
export const berthOf = (name: string) => BERTHS.find((b) => b.name === name)!;

/** One hatch, worked by one crane at a time. */
export interface WorkPackage {
  id: string;
  bay: string;
  tier: 'Deck' | 'Hold';
  crane: string;
  discharge: number;
  load: number;
  done: number;
  restows: number;
  reefers: number;
}
export interface Vessel {
  id: string;
  name: string;
  /** Length overall and sailing draft, in meters. */
  length: number;
  draft: number;
  berth: string;
  eta: number;
  /** Net moves per crane and hour. */
  rate: number;
  cranes: number;
  packages: WorkPackage[];
  customs: number;
  /** Minutes work is held back, on the shift supervisor's order. */
  hold: number;
  /** First lift, once it has happened. */
  started?: number;
  sailed?: number;
}

export interface Window { from: number; to: number }
export interface Call {
  berthed: number;
  start: number;
  finish: number;
  /** Lashed and cleared: can sail if the tide allows. */
  ready: number;
  sails: number;
  /** Tide window it sails on, or null when it can sail at any tide. */
  window: Window | null;
  /** Work of each package, by id. */
  packages: Record<string, Window>;
}
export type Plan = Record<string, Call>;

/* ------------------------------------------------------------------- tide */

const CHANNEL = 13.5; // charted depth, meters
const TIDE = { mean: 2.4, range: 1.9, high: 17 * 60 + 12, period: 745 };
export const HIGH_WATER = { at: TIDE.high, height: TIDE.mean + TIDE.range };

/** Minutes either side of high water with 10% clearance under the keel. Infinity: any tide. */
function halfWindow(draft: number): number {
  const c = (draft * 1.1 - CHANNEL - TIDE.mean) / TIDE.range;
  return c <= -1 ? Infinity : (Math.acos(Math.min(1, c)) / (2 * Math.PI)) * TIDE.period;
}
export function tideWindows(draft: number, from = -DAY, to = 4 * DAY): Window[] {
  const h = halfWindow(draft);
  if (h === Infinity) return [];
  const out: Window[] = [];
  for (let k = Math.floor((from - TIDE.high) / TIDE.period); TIDE.high + k * TIDE.period < to; k++) {
    const hw = TIDE.high + k * TIDE.period;
    out.push({ from: Math.round(hw - h), to: Math.round(hw + h) });
  }
  return out;
}

/* --------------------------------------------------------------- schedule */

export const planOf = (p: WorkPackage) => p.discharge + p.load;
export const total = (v: Vessel, f: (p: WorkPackage) => number) => v.packages.reduce((a, p) => a + f(p), 0);
const GANTRY = 8; // minutes to move a crane to its next hatch
const PILOT = 60; // pilot station to all fast
const LASHING = 30; // all fast to first lift, last lift to ready
const TURNAROUND = 45; // last line of one ship to first line of the next

/** Runs the day in service order. Everything a ship does follows from the ships before it at its berth. */
export function schedule(order: readonly Vessel[]): Plan {
  const free: Record<string, number> = {};
  const plan: Plan = {};
  for (const v of order) {
    const next = Math.max(v.eta + PILOT, free[v.berth] ?? -Infinity);
    const start = v.started ?? Math.max(next + LASHING, NOW) + v.hold;
    const berthed = v.started != null ? v.started - LASHING : Math.max(next, NOW - LASHING);
    const clock: Record<string, number> = {};
    const packages: Record<string, Window> = {};
    let finish = start;
    const resume = v.started == null ? start : NOW + v.hold;
    const stage = (p: WorkPackage) => (p.done >= planOf(p) ? 0 : p.done > 0 ? 1 : 2);
    for (const p of [...v.packages].sort((a, b) => stage(a) - stage(b))) {
      const left = planOf(p) - p.done;
      const worked = (p.done / v.rate) * 60;
      let from = clock[p.crane] ?? start;
      if (stage(p) === 2) from = Math.max(from, resume);
      const to = stage(p) === 1 ? Math.max(from + worked, resume) + (left / v.rate) * 60 : from + ((left / v.rate) * 60 + worked);
      packages[p.id] = { from: Math.round(from), to: Math.round(to) };
      clock[p.crane] = to + GANTRY;
      finish = Math.max(finish, to);
    }
    finish = Math.round(finish);
    const ready = finish + LASHING;
    const windows = tideWindows(v.draft);
    const window = windows.find((w) => w.to >= ready) ?? null;
    const sails = v.sailed ?? (window ? Math.max(ready, window.from) : ready);
    if (v.sailed != null) finish = Math.min(finish, v.sailed - LASHING);
    plan[v.id] = { berthed, start, finish, ready: v.sailed ?? ready, sails, window, packages };
    free[v.berth] = sails + TURNAROUND;
  }
  return plan;
}

/** Splits the open hatches over the ship's cranes, longest first, so the last crane finishes as early as possible. */
export function shareCranes(v: Vessel): void {
  const cranes = berthOf(v.berth).cranes.slice(0, v.cranes);
  const load = new Map(cranes.map((c) => [c, 0]));
  const add = (p: WorkPackage, c: string) => {
    p.crane = c;
    load.set(c, load.get(c)! + planOf(p) - p.done + (GANTRY / 60) * v.rate);
  };
  const open: WorkPackage[] = [];
  // A crane stays on the hatch it has begun, while it is still on this ship.
  for (const p of v.packages) {
    if (p.done >= planOf(p) && p.crane) continue;
    if (p.done > 0 && cranes.includes(p.crane)) add(p, p.crane);
    else open.push(p);
  }
  open.sort((a, b) => planOf(b) - b.done - (planOf(a) - a.done));
  for (const p of open) add(p, [...load].sort((a, b) => a[1] - b[1])[0]![0]);
}

/* ------------------------------------------------------------------- data */

interface Seed {
  name: string; length: number; draft: number; berth: string; eta: number; plan: number; cranes: number;
  rate: number; hatches: number; reefers: number; customs?: number; started?: number; sailed?: number; late?: number; hold?: number;
}
const h = (hours: number, min = 0) => hours * 60 + min;
/** `late`: minutes the ship has slipped since the plan was published at 06:00. */
const SEEDS: Seed[] = [
  { name: 'Halvard Strand', length: 366, draft: 14.9, berth: 'Berth 1', eta: h(-1, -10), plan: 1870, cranes: 4, rate: 29, hatches: 11, reefers: 164, customs: 0, started: h(1, 5) },
  { name: 'Corvane', length: 334, draft: 14.6, berth: 'Berth 1', eta: h(11, 20), plan: 1040, cranes: 3, rate: 28, hatches: 9, reefers: 118, customs: 6, late: 0 },
  { name: 'Aurelia Mar', length: 299, draft: 13.4, berth: 'Berth 1', eta: h(26, 10), plan: 890, cranes: 3, rate: 27, hatches: 8, reefers: 92 },
  { name: 'Ostrander', length: 294, draft: 13.2, berth: 'Berth 2', eta: h(-4), plan: 980, cranes: 3, rate: 27, hatches: 9, reefers: 71, started: h(-2, -20), sailed: h(8, 50) },
  { name: 'Meridian Tern', length: 328, draft: 14.7, berth: 'Berth 2', eta: h(8, 5), plan: 700, cranes: 3, rate: 28, hatches: 8, reefers: 204, customs: 14, late: 95 },
  { name: 'Lindqvist Bay', length: 260, draft: 12.2, berth: 'Berth 2', eta: h(17, 30), plan: 610, cranes: 2, rate: 26, hatches: 6, reefers: 58 },
  { name: 'Tamsin Reef', length: 277, draft: 13.0, berth: 'Berth 2', eta: h(29), plan: 740, cranes: 3, rate: 27, hatches: 7, reefers: 83, customs: 2 },
  { name: 'Pelican Sound', length: 222, draft: 11.6, berth: 'Berth 3', eta: h(3, 10), plan: 540, cranes: 2, rate: 26, hatches: 6, reefers: 64, started: h(5, 10) },
  { name: 'Kestrel Point', length: 208, draft: 11.1, berth: 'Berth 3', eta: h(7, 40), plan: 420, cranes: 2, rate: 25, hatches: 5, reefers: 37, customs: 3 },
  { name: 'Ilse Marten', length: 243, draft: 14.0, berth: 'Berth 3', eta: h(20, 15), plan: 680, cranes: 3, rate: 27, hatches: 7, reefers: 131 },
  { name: 'Solway Heron', length: 196, draft: 10.4, berth: 'Berth 3', eta: h(31, 30), plan: 360, cranes: 2, rate: 25, hatches: 4, reefers: 22 },
  { name: 'Fenna', length: 134, draft: 7.6, berth: 'Berth 4', eta: h(5, 15), plan: 168, cranes: 1, rate: 24, hatches: 3, reefers: 9, started: h(6, 50) },
  { name: 'Brannock', length: 149, draft: 8.2, berth: 'Berth 4', eta: h(9, 0), plan: 214, cranes: 1, rate: 23, hatches: 4, reefers: 16, late: 0 },
  { name: 'Mirela', length: 158, draft: 8.6, berth: 'Berth 4', eta: h(14, 45), plan: 246, cranes: 2, rate: 24, hatches: 4, reefers: 12, customs: 1, hold: 60 },
  { name: 'Juno Skerry', length: 141, draft: 7.9, berth: 'Berth 4', eta: h(23, 20), plan: 190, cranes: 1, rate: 24, hatches: 3, reefers: 20 },
];

/** Splits a whole number by weights, keeping the sum exact. */
function split(n: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  let run = 0;
  let given = 0;
  return weights.map((w) => {
    run += w;
    const upTo = Math.round((n * run) / sum);
    const part = upTo - given;
    given = upTo;
    return part;
  });
}

/** The fleet as it is now, and the plan published at 06:00. */
export function makeDay(): { order: Vessel[]; published: Plan } {
  const r = random(1409);
  const order = SEEDS.map((s, i): Vessel => {
    const id = `HV-${2617 + i * 3}`;
    const some = (n: number) => Array.from({ length: n }, () => 0.55 + r());
    const moves = split(s.plan, some(s.hatches));
    const reefers = split(s.reefers, some(s.hatches).map((w) => w ** 3));
    // Bays are numbered from the bow in steps of four, and work starts amidships.
    const last = Math.floor(s.length / 6.4);
    const v: Vessel = {
      id, name: s.name, length: s.length, draft: s.draft, berth: s.berth, eta: s.eta, rate: s.rate, cranes: s.cranes,
      customs: s.customs ?? 0, hold: s.hold ?? 0, started: s.started, sailed: s.sailed,
      packages: moves.map((n, k) => {
        const bay = 2 + 4 * Math.round(((k + 0.5) / s.hatches) * (last / 4));
        const discharge = Math.round(n * (0.35 + r() * 0.3));
        return {
          id: `${id}-${k + 1}`, bay: `Bay ${String(bay).padStart(2, '0')}`, tier: r() < 0.55 ? 'Deck' : 'Hold', crane: '',
          discharge, load: n - discharge, done: 0, restows: r() < 0.35 ? 2 + Math.floor(r() * 9) : 0, reefers: reefers[k]!,
        };
      }),
    };
    shareCranes(v);
    if (v.started != null) {
      // Moves made so far: each crane works its hatches in turn.
      const spent: Record<string, number> = {};
      const until = s.sailed != null ? Infinity : NOW;
      for (const p of v.packages) {
        const from = spent[p.crane] ?? v.started;
        p.done = Math.max(0, Math.min(planOf(p), Math.floor(((until - from) / 60) * v.rate * (0.96 + r() * 0.04))));
        spent[p.crane] = from + (planOf(p) / v.rate) * 60 + GANTRY;
      }
    }
    return v;
  });
  const published = schedule(order);
  SEEDS.forEach((s, i) => (order[i]!.eta += s.late ?? 0));
  return { order, published };
}

/* ---------------------------------------------------------------- figures */

const two = (n: number) => String(n).padStart(2, '0');
export const clock = (t: number) => `${two(Math.floor((((t % DAY) + DAY) % DAY) / 60))}:${two((((t % 60) + 60) % 60) | 0)}`;
export const day = (t: number) => DAYS[Math.floor(t / DAY) + 1] ?? '';
/** `16:40` today, `Tue 04:10` on other days. */
export const stamp = (t: number) => (t >= 0 && t < DAY ? clock(t) : `${day(t)} ${clock(t)}`);
export const span = (min: number) => Math.abs(min) < 60 ? `${Math.abs(Math.round(min))} min` : `${Math.floor(Math.abs(min) / 60)} h ${two(Math.abs(Math.round(min)) % 60)}`;
export const signed = (min: number) => (min === 0 ? '' : `${min > 0 ? '+' : '\u2212'}${span(min)}`);
/** Reads `14:30` or `Tue 02:10`. */
export function readTime(text: string): number | null {
  const m = /^\s*(?:(sun|mon|tue|wed|thu)[a-z]*\s+)?(\d{1,2})[:.]?(\d{2})\s*$/i.exec(text);
  if (!m || +m[2]! > 23 || +m[3]! > 59) return null;
  const d = m[1] ? DAYS.findIndex((x) => x.toLowerCase() === m[1]!.toLowerCase()) - 1 : 0;
  return d * DAY + +m[2]! * 60 + +m[3]!;
}
