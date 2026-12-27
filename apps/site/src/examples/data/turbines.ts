import { random } from './orders';

/** One reading from an invented wind farm. */
export interface Turbine {
  id: string;
  site: string;
  wind: number;
  /** Megawatts. */
  power: number;
  rotor: number;
  status: 'Running' | 'Idle' | 'Service';
}

const SITES = ['Ravn Ridge', 'Solano Pass', 'Tamarind Bay'];
const RATED = 4.2;

/** Fraction of rated power at a wind speed in m/s. */
const curve = (wind: number) => (wind < 3 ? 0 : Math.min(1, ((wind - 3) / 9) ** 2));
const round = (n: number) => Math.round(n * 100) / 100;

function reading(t: Pick<Turbine, 'id' | 'site' | 'status'>, wind: number): Turbine {
  const share = t.status === 'Service' ? 0 : curve(wind);
  const status = t.status === 'Service' ? 'Service' : share > 0 ? 'Running' : 'Idle';
  return { ...t, status, wind: round(wind), power: round(RATED * share), rotor: round(share && 6 + share * 9) };
}

/** A farm that produces the same sequence of readings every time. */
export function windFarm(count: number, seed = 17) {
  const r = random(seed);
  let farm = Array.from({ length: count }, (_, i) =>
    reading({ id: `T${String(i + 1).padStart(2, '0')}`, site: SITES[i % SITES.length]!, status: i % 11 === 6 ? 'Service' : 'Running' }, 5 + r() * 8),
  );
  return {
    rows: () => farm,
    /** Change some of the turbines and return only those rows, as new objects. */
    next(share = 0.25): Turbine[] {
      const changed: Turbine[] = [];
      farm = farm.map((t) => {
        if (t.status === 'Service' || r() > share) return t;
        const next = reading(t, Math.max(0, Math.min(16, t.wind + (r() - 0.5) * 3)));
        changed.push(next);
        return next;
      });
      return changed;
    },
  };
}
