import { random } from '../../examples/data/orders';

/**
 * A simulated intraday market for one delivery day, 18 June 2026. Four invented
 * market areas trade one product for each hour. The simulation is seeded, so it
 * plays out the same way on every visit.
 */
export interface Area {
  id: string;
  name: string;
  /** Average number of MWh traded in an hourly product over the day. */
  depth: number;
  /** Day-ahead auction price for each hour of the day, EUR/MWh. */
  auction: number[];
}
export interface Product {
  id: string;
  area: string;
  areaName: string;
  /** Hour the delivery starts. */
  hour: number;
  delivery: string;
  gate: Gate;
  /** Minutes until trading closes. Negative once it has closed. */
  minutes: number;
  auction: number;
  bid: number | null;
  ask: number | null;
  last: number;
  change: number;
  /** Direction of the last trade against the one before. */
  tick: -1 | 0 | 1;
  volume: number;
  /** Trade prices over the last 60 minutes, one a minute. */
  trail: number[];
  /** Own position in MW. Positive is bought, negative is sold. */
  position: number;
  average: number;
  limit: number;
  use: number;
  /** Own resting order in MW. Positive buys, negative sells. */
  order: number | null;
  price: number | null;
  result: number;
}
export type Gate = 'open' | 'soon' | 'closed';
export interface Fill { id: string; delivery: string; area: string; size: number; price: number }

/** Trading ends this many minutes before delivery starts. */
export const GATE_MINUTES = 30;
export const SOON_MINUTES = 60;
/** 09:42:00, in seconds after midnight. */
export const START = 9 * 3600 + 42 * 60;
const FIRST_HOUR = 10;

export const AREAS: Area[] = [
  // Solenza has more solar than it can use at midday, so its price goes below zero.
  { id: 'SOL', name: 'Solenza', depth: 2100, auction: [71, 66, 62, 60, 61, 68, 82, 88, 64, 31, 9.4, -2.1, -11.8, -18.5, -14.2, -3.6, 12.7, 44.9, 86.3, 121.6, 138.4, 117.2, 96.8, 81.5] },
  { id: 'BRE', name: 'Brennau', depth: 3400, auction: [78, 74, 71, 69, 70, 77, 94, 102, 91, 74, 58.6, 47.2, 39.8, 35.1, 37.4, 46.3, 61.9, 84.7, 109.2, 132.8, 141.5, 126.4, 104.1, 90.2] },
  { id: 'HAL', name: 'Halmar', depth: 1500, auction: [52, 49, 47, 45, 46, 51, 63, 69, 61, 52, 46.3, 41.9, 38.2, 36.6, 38.9, 43.7, 51.4, 62.8, 78.5, 93.1, 98.7, 88.3, 71.6, 60.4] },
  { id: 'VES', name: 'Vestrand', depth: 900, auction: [44, 43, 42, 42, 42, 44, 49, 53, 51, 48, 46.8, 45.9, 45.2, 44.8, 45.1, 46.0, 47.7, 50.9, 55.6, 60.2, 61.8, 58.4, 53.1, 49.3] },
];

const cents = (v: number) => Math.round(v * 100) / 100 + 0;
const two = (n: number) => String(n).padStart(2, '0');
export const clock = (seconds: number) => `${two(Math.floor(seconds / 3600))}:${two(Math.floor(seconds / 60) % 60)}:${two(Math.floor(seconds) % 60)}`;

/** Positions, limits, and orders the desk starts the session with: [area, hour, position, limit, order, distance from the market]. */
const BOOK: [string, number, number, number, number?, number?][] = [
  ['SOL', 10, 25, 60], ['SOL', 11, 42, 60, -10, 1.1], ['SOL', 12, 35, 60, 15, 0.9], ['SOL', 13, 54, 60, -20, 1.6], ['SOL', 14, 66, 60, -15, 0.7],
  ['SOL', 15, 30, 60, 10, 1.4], ['SOL', 16, 8, 60], ['SOL', 17, -12, 50], ['SOL', 18, -28, 50, 10, 2.2], ['SOL', 19, -46, 50, 15, 1.8], ['SOL', 20, -38, 50, -5, 3.1], ['SOL', 21, -15, 50], ['SOL', 22, 0, 40, 10, 2.4],
  ['BRE', 10, -20, 100], ['BRE', 11, -35, 100, 20, 1.2], ['BRE', 13, 60, 100, -20, 1.5], ['BRE', 16, 25, 100], ['BRE', 18, 82, 100, -25, 1.9], ['BRE', 19, 96, 100, -30, 1.3], ['BRE', 20, 88, 100, -20, 2.6], ['BRE', 22, 10, 80],
  ['HAL', 12, -15, 40, 10, 0.8], ['HAL', 15, -22, 40], ['HAL', 19, -44, 40, 20, 1.1], ['HAL', 20, -31, 40, 10, 1.7],
  ['VES', 11, 5, 30], ['VES', 17, 18, 30, -10, 1.2], ['VES', 20, 24, 30, -10, 1.6],
];

export class Market {
  seconds = START;
  rows = new Map<string, Product>();
  private r = random(618);
  /** Fair value moves away from the auction and back, shared in part by neighboring hours. */
  private drift = new Map<string, number>();
  private mid = new Map<string, number>();
  private minute = START / 60;

  constructor() {
    for (const a of AREAS)
      for (let hour = FIRST_HOUR; hour < 24; hour++) {
        const id = `${a.id}-${two(hour)}`;
        const auction = a.auction[hour]!;
        const book = BOOK.find((b) => b[0] === a.id && b[1] === hour);
        // Cloud over Solenza this morning: the afternoon trades above the auction.
        const sun = a.id === 'SOL' && hour >= 12 && hour <= 16 ? 4.8 : a.id === 'SOL' ? -1.5 : a.id === 'HAL' ? -3.2 : 1.1;
        const target = sun + this.noise() * 1.9;
        const trail: number[] = [];
        let v = target * 0.35 + this.noise() * 2;
        for (let i = 0; i < 60; i++) trail.push(cents(auction + (v += (target - v) * 0.06 + this.noise() * 0.85)));
        this.drift.set(id, target);
        this.mid.set(id, auction + v);
        const last = trail[59]!;
        const near = Math.max(0.35, 1.25 - (hour - 10) * 0.07);
        const position = book?.[2] ?? 0;
        const row: Product = {
          id, area: a.id, areaName: a.name, hour, delivery: `${two(hour)}:00–${two(hour + 1)}:00`, gate: 'open', minutes: 0, auction,
          bid: null, ask: null, last, change: 0, tick: this.r() < 0.5 ? -1 : 1, volume: Math.round(a.depth * near * (0.8 + this.r() * 0.4)), trail,
          position, average: cents(auction + target * 0.2 + this.noise() * 2.5), limit: book?.[3] ?? { SOL: 60, BRE: 100, HAL: 40, VES: 30 }[a.id]!, use: 0, order: null, price: null, result: 0,
        };
        this.quote(row);
        if (book?.[4]) {
          row.order = book[4];
          row.price = Math.round((last - Math.sign(book[4]) * book[5]!) * 10) / 10;
        }
        this.rows.set(id, this.derive(row));
      }
  }

  private noise() { return this.r() + this.r() + this.r() - 1.5; }

  private quote(row: Product) {
    const mid = this.mid.get(row.id)!;
    const depth = AREAS.find((a) => a.id === row.area)!.depth;
    const half = 0.12 + (900 / depth) * 0.22 + this.r() * 0.3 + (row.hour - 10) * 0.02;
    row.bid = cents(mid - half);
    row.ask = cents(mid + half);
  }

  /** Fills in everything that follows from prices, position, and time. */
  private derive(row: Product): Product {
    row.minutes = Math.ceil(row.hour * 60 - GATE_MINUTES - this.seconds / 60);
    row.gate = row.minutes <= 0 ? 'closed' : row.minutes <= SOON_MINUTES ? 'soon' : 'open';
    if (row.gate === 'closed') { row.bid = row.ask = null; row.order = row.price = null; }
    row.change = cents(row.last - row.auction);
    row.use = Math.abs(row.position) / row.limit;
    row.result = Math.round(row.position * (row.last - row.average));
    return row;
  }

  get over() { return [...this.rows.values()].every((r) => r.gate === 'closed'); }

  /** Moves time on. Returns the products that changed, which of them traded, and the orders that filled. */
  step(seconds: number): { changed: Product[]; traded: string[]; fills: Fill[] } {
    this.seconds += seconds;
    const minute = Math.floor(this.seconds / 60);
    const minutes = minute - this.minute;
    this.minute = minute;
    const changed: Product[] = [], traded: string[] = [], fills: Fill[] = [];
    // A long step brings more news, but the screen still changes a few cells at a time.
    const pace = Math.min(3, Math.max(1, Math.sqrt(seconds / 2)));
    const shock = this.noise() * 0.1 * pace;
    for (const old of this.rows.values()) {
      if (old.gate === 'closed') continue;
      const lively = Math.min(0.75, (0.1 + 0.16 / (1 + old.minutes / 90)) * pace);
      const quoted = this.r() < lively;
      const trades = quoted && this.r() < 0.45;
      if (!quoted && !minutes) continue;
      const row = { ...old };
      if (quoted) {
        const target = row.auction + this.drift.get(row.id)!;
        const mid = this.mid.get(row.id)!;
        this.mid.set(row.id, mid + (target - mid) * 0.02 + shock + this.noise() * 0.34 * pace);
        this.quote(row);
      }
      if (trades) {
        const price = this.r() < 0.5 ? row.bid! : row.ask!;
        row.tick = price > row.last ? 1 : price < row.last ? -1 : row.tick;
        row.last = price;
        row.volume += Math.ceil(this.r() * 14 * pace);
        traded.push(row.id);
      }
      if (minutes) row.trail = [...row.trail.slice(minutes), ...Array<number>(Math.min(60, minutes)).fill(row.last)];
      else if (trades) row.trail = [...row.trail.slice(0, 59), row.last];
      const fill = this.match(row);
      if (fill) { fills.push(fill); if (!trades) traded.push(row.id); }
      this.rows.set(row.id, this.derive(row));
      changed.push(row);
    }
    return { changed, traded, fills };
  }

  /** An order trades when the other side of the market reaches its price. */
  private match(row: Product): Fill | null {
    const { order, price, bid, ask } = row;
    if (!order || price == null || bid == null || ask == null) return null;
    if (order > 0 ? ask > price : bid < price) return null;
    const at = order > 0 ? ask : bid;
    const next = row.position + order;
    // Adding to a position moves its average. Reducing it doesn't.
    if (row.position === 0 || Math.sign(row.position) === Math.sign(order)) row.average = cents((row.average * Math.abs(row.position) + at * Math.abs(order)) / Math.abs(next));
    else if (Math.sign(next) !== Math.sign(row.position)) row.average = at;
    row.position = next;
    row.order = row.price = null;
    return { id: row.id, delivery: row.delivery, area: row.areaName, size: order, price: at };
  }

  /** Changes the desk's own limit or order. An order that crosses the market trades at once. */
  amend(id: string, change: Partial<Pick<Product, 'limit' | 'order' | 'price'>>): { row: Product; fill: Fill | null } {
    const row = { ...this.rows.get(id)!, ...change };
    if (!row.order) row.order = row.price = null;
    else if (change.order !== undefined && row.price == null) row.price = cents(row.order > 0 ? row.bid! : row.ask!);
    const fill = this.match(row);
    this.rows.set(id, this.derive(row));
    return { row, fill };
  }
}
