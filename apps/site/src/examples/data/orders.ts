/** Deterministic sample orders: the same rows on every visit, so text and screenshots can refer to them. */
export interface Order {
  id: string;
  customer: string;
  country: string;
  product: string;
  category: string;
  quantity: number;
  price: number;
  total: number;
  status: 'Pending' | 'Packed' | 'Shipped' | 'Delivered';
  placed: Date;
  /** Units sold in each of the last twelve weeks. */
  history: number[];
}

const PRODUCTS: [string, string, number][] = [
  ['Trail stove', 'Cooking', 64],
  ['Enamel mug', 'Cooking', 9.5],
  ['Titanium pot', 'Cooking', 48],
  ['Ridge tent', 'Shelter', 289],
  ['Bivy sack', 'Shelter', 119],
  ['Groundsheet', 'Shelter', 32],
  ['Down quilt', 'Sleep', 245],
  ['Foam pad', 'Sleep', 39],
  ['Camp pillow', 'Sleep', 24.5],
  ['Headlamp', 'Light', 45],
  ['Candle lantern', 'Light', 29],
];
const CUSTOMERS: [string, string][] = [
  ['Alder & Finch', 'Canada'],
  ['Bergström Outdoor', 'Sweden'],
  ['Cumbre Alta', 'Chile'],
  ['Dale Provisions', 'Norway'],
  ['Eastlake Supply', 'United States'],
  ['Fernhill Traders', 'New Zealand'],
  ['Gipfel & Tal', 'Austria'],
  ['Hoshino Camping', 'Japan'],
];
const STATUS: Order['status'][] = ['Pending', 'Packed', 'Shipped', 'Delivered'];

/** Small seeded generator (mulberry32). */
export function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeOrders(count: number, seed = 79): Order[] {
  const r = random(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  return Array.from({ length: count }, (_, i) => {
    const [product, category, price] = pick(PRODUCTS);
    const [customer, country] = pick(CUSTOMERS);
    const quantity = 1 + Math.floor(r() * 60);
    const base = 20 + r() * 60;
    const drift = (r() - 0.45) * 5;
    return {
      id: `SO-${2401 + i}`,
      customer,
      country,
      product,
      category,
      quantity,
      price,
      total: Math.round(quantity * price * 100) / 100,
      status: pick(STATUS),
      placed: new Date(2026, Math.floor(r() * 12), 1 + Math.floor(r() * 28)),
      history: Array.from({ length: 12 }, (_, w) => Math.max(0, Math.round(base + drift * w + (r() - 0.5) * 18))),
    };
  });
}

export const orders = makeOrders(200);
