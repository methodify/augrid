import { BERTHS, berthOf, planOf, schedule, shareCranes, total } from './plan';
import type { Plan, Vessel } from './plan';

/** A vessel's copy, so that a preview never touches the working plan. */
const copy = (v: Vessel): Vessel => ({ ...v, packages: v.packages.map((p) => ({ ...p })) });

export const fixed = (v: Vessel) => v.started != null;

/** Why a ship can't go to a berth, or null when it can. */
export function refuse(v: Vessel, berth: string): string | null {
  if (v.berth === berth) return null;
  if (v.sailed != null) return `${v.name} has sailed.`;
  if (fixed(v)) return `${v.name} is alongside and working, so it stays at ${v.berth.toLowerCase()}.`;
  const b = berthOf(berth);
  return v.length > b.length ? `${berth} takes ships up to ${b.length} m. ${v.name} is ${v.length} m.` : null;
}

/** Puts a ship before `slot` in the service order. At the edge of two berths, it keeps its own if it can. */
export function moveTo(order: readonly Vessel[], id: string, slot: number, berth?: string): { order: Vessel[] } | { error: string } {
  const from = order.findIndex((v) => v.id === id);
  const v = order[from]!;
  const rest = order.filter((x) => x !== v);
  let at = slot > from ? slot - 1 : slot;
  const above = rest[at - 1]?.berth;
  const below = rest[at]?.berth;
  const target = berth ?? (above === v.berth || below === v.berth ? v.berth : (above ?? below ?? v.berth));
  if (fixed(v)) return { error: v.sailed != null ? `${v.name} has sailed.` : `${v.name} is alongside and working. Its place in the order can't change.` };
  const no = refuse(v, target);
  if (no) return { error: no };
  // A ship that is already working comes first at its berth.
  while (rest[at] && rest[at]!.berth === target && fixed(rest[at]!)) at++;
  const next = copy(v);
  if (target !== v.berth) {
    next.berth = target;
    next.cranes = Math.min(v.cranes, berthOf(target).cranes.length);
    shareCranes(next);
  }
  rest.splice(at, 0, next);
  return { order: rest };
}

/** Index after the last ship at a berth. */
export const endOf = (order: readonly Vessel[], berth: string) => {
  const last = order.map((v) => v.berth).lastIndexOf(berth);
  if (last >= 0) return last + 1;
  const b = BERTHS.findIndex((x) => x.name === berth);
  const next = order.findIndex((v) => BERTHS.findIndex((x) => x.name === v.berth) > b);
  return next < 0 ? order.length : next;
};

/** The working plan: ships in service order, what follows from it, and every step back. */
export class Board {
  plan: Plan;
  /** Shown while a ship is being dragged. */
  preview: Plan | null = null;
  private past: { ids: string[]; ships: Vessel[] }[] = [];

  constructor(public order: Vessel[], public published: Plan) {
    this.plan = schedule(order);
  }

  get view(): Plan {
    return this.preview ?? this.plan;
  }
  get steps() {
    return this.past.length;
  }
  ship(id: string) {
    return this.order.find((v) => v.id === id)!;
  }

  /** Minutes between ready to sail and the close of the booked tide window. Null when the ship needs no tide. */
  spare(id: string, plan = this.view): number | null {
    const booked = this.published[id]?.window;
    return booked && this.ship(id).sailed == null ? booked.to - plan[id]!.ready : null;
  }
  missed(plan = this.plan): Vessel[] {
    return this.order.filter((v) => (this.spare(v.id, plan) ?? 0) < 0);
  }

  /** Applies a change and returns the ships whose sailing time moved. */
  change(fn: () => void): Vessel[] {
    const before = this.plan;
    this.past.push({ ids: this.order.map((v) => v.id), ships: this.order.map(copy) });
    fn();
    this.plan = schedule(this.order);
    return this.order.filter((v) => before[v.id]!.sails !== this.plan[v.id]!.sails);
  }
  /** Takes an order made by `moveTo`, keeping each ship's own object. */
  accept(order: Vessel[]) {
    this.order = order.map((v) => {
      const own = this.ship(v.id);
      return own === v ? own : Object.assign(own, v);
    });
  }
  undo() {
    const last = this.past.pop();
    if (!last) return;
    this.accept(last.ids.map((id) => last.ships.find((s) => s.id === id)!));
    this.plan = schedule(this.order);
  }
  publish() {
    this.published = this.plan;
    this.past = [];
  }
}

export const done = (v: Vessel) => total(v, (p) => p.done);
export const planned = (v: Vessel) => total(v, planOf);
