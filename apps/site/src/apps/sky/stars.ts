import { random } from '../../examples/data/orders';
import { CONSTELLATIONS } from './constellations';

export const COUNT = 100_000;
/** The catalog lists stars down to this apparent magnitude. */
const LIMIT = 9;
const LIGHT_YEARS = 3.261564; // per parsec

export const CLASSES = ['O', 'B', 'A', 'F', 'G', 'K', 'M'] as const;
export type SpectralClass = (typeof CLASSES)[number];
export const SIZES = ['Supergiant', 'Giant', 'Main sequence'] as const;
export type Size = (typeof SIZES)[number];
export const VARIABLES = ['Beta Cephei', 'Cepheid', 'Delta Scuti', 'Eclipsing binary', 'Semiregular', 'Steady'] as const;

export interface Star {
  index: number;
  name: string;
  constellation: string;
  /** Right ascension and declination in degrees. */
  ra: number;
  dec: number;
  spectral: SpectralClass;
  /** Class with its subtype and luminosity class, such as `K2 III`. */
  type: string;
  /** Position along the classes: 0 is O0, 69 is M9. */
  step: number;
  size: Size;
  /** Apparent and absolute visual magnitude. They differ by the distance modulus. */
  magnitude: number;
  absolute: number;
  /** Light years. */
  distance: number;
  /** Total light, in suns. */
  luminosity: number;
  /** Surface temperature in kelvins, and the color index B\u2212V. */
  temperature: number;
  color: number;
  variable: (typeof VARIABLES)[number];
  /** Change in magnitude, and days per cycle. */
  amplitude: number;
  period: number | null;
}

/* ------------------------------------------------------------- astrophysics */

/** Straight-line lookup in a table of [step, value]. */
const table = (points: [number, number][]) => (x: number) => {
  let i = 1;
  while (i < points.length - 1 && points[i]![0] < x) i++;
  const [x0, y0] = points[i - 1]!;
  const [x1, y1] = points[i]!;
  return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
};
const ABSOLUTE: Record<Size, (s: number) => number> = {
  'Main sequence': table([[5, -5.6], [10, -4], [15, -1.1], [20, 0.65], [25, 1.95], [30, 2.7], [35, 3.5], [40, 4.4], [45, 5.1], [50, 5.9], [55, 7.35], [60, 8.8], [65, 12.3], [69, 15]]),
  Giant: table([[5, -6], [10, -5], [15, -2.2], [20, -0.2], [30, 1.4], [40, 1.2], [48, 0.85], [50, 0.75], [55, -0.2], [60, -0.5], [69, -0.6]]),
  Supergiant: table([[5, -6.6], [10, -6.3], [30, -6.2], [50, -5.6], [69, -5.4]]),
};
const TEMPERATURE = table([[5, 42000], [10, 30000], [15, 15200], [20, 9790], [25, 8180], [30, 7300], [35, 6650], [40, 5940], [45, 5560], [50, 5150], [55, 4410], [60, 3840], [65, 3170], [69, 2600]]);
const COLOR = table([[5, -0.33], [10, -0.3], [15, -0.17], [20, -0.02], [25, 0.15], [30, 0.3], [35, 0.44], [40, 0.58], [45, 0.68], [50, 0.81], [55, 1.15], [60, 1.4], [65, 1.64], [69, 1.9]]);
/** Giants are redder than dwarfs of the same class. */
const REDDER = table([[5, 0], [35, 0], [40, 0.07], [45, 0.18], [50, 0.2], [55, 0.33], [60, 0.16], [65, 0], [69, 0]]);
/** Bolometric correction: the light outside the visual band. */
const BOLOMETRIC = table([[5, -4.4], [10, -3.16], [15, -1.46], [20, -0.3], [25, -0.15], [30, -0.09], [35, -0.14], [40, -0.18], [45, -0.21], [50, -0.31], [55, -0.72], [60, -1.38], [65, -2.73], [69, -4]]);

/** How common each kind is among stars bright enough for the catalog: weight, classes from and to, size. */
const MIX: [number, number, number, Size][] = [
  [0.15, 5, 10, 'Main sequence'], [8.2, 10, 20, 'Main sequence'], [16, 20, 30, 'Main sequence'], [20, 30, 40, 'Main sequence'], [12.5, 40, 50, 'Main sequence'], [4, 50, 60, 'Main sequence'], [0.15, 60, 66, 'Main sequence'],
  [1.6, 10, 20, 'Giant'], [1.7, 20, 30, 'Giant'], [2.4, 30, 40, 'Giant'], [8.5, 44, 50, 'Giant'], [13, 49, 53, 'Giant'], [6.5, 53, 60, 'Giant'], [3.8, 60, 67, 'Giant'],
  [0.05, 6, 10, 'Supergiant'], [0.55, 10, 20, 'Supergiant'], [0.25, 20, 30, 'Supergiant'], [0.25, 30, 40, 'Supergiant'], [0.2, 40, 50, 'Supergiant'], [0.25, 50, 60, 'Supergiant'], [0.15, 60, 65, 'Supergiant'],
];
const WEIGHT = MIX.reduce((a, m) => a + m[0], 0);

/** Galactic to equatorial axes, J2000. */
const GX = [-0.0548755604, 0.4941094279, -0.867666149];
const GY = [-0.8734370902, -0.44482963, -0.1980763734];
const GZ = [-0.4838350155, 0.7469822445, 0.4559837762];
const RAD = Math.PI / 180;

/** Constellation at each cell of a 1.5\u00b0 grid. The real borders also run along right ascension and declination. */
function borders(): Uint8Array {
  const cells = new Uint8Array(240 * 120);
  const centers = CONSTELLATIONS.flatMap(([, area, ...at], c) =>
    at.map(([h, d]) => ({ c, x: Math.cos(d * RAD) * Math.cos(h * 15 * RAD), y: Math.cos(d * RAD) * Math.sin(h * 15 * RAD), z: Math.sin(d * RAD), r: Math.sqrt(area / at.length / Math.PI) * RAD })));
  for (let j = 0; j < 120; j++) {
    const d = (-90 + (j + 0.5) * 1.5) * RAD;
    for (let i = 0; i < 240; i++) {
      const a = (i + 0.5) * 1.5 * RAD;
      const x = Math.cos(d) * Math.cos(a);
      const y = Math.cos(d) * Math.sin(a);
      const z = Math.sin(d);
      let best = Infinity;
      for (const m of centers) {
        const gap = Math.acos(Math.min(1, x * m.x + y * m.y + z * m.z)) / m.r;
        if (gap < best) { best = gap; cells[j * 240 + i] = m.c; }
      }
    }
  }
  return cells;
}

/* ------------------------------------------------------------------ catalog */

export function makeStars(): Star[] {
  const r = random(20260914);
  const bell = () => r() + r() + r() + r() - 2; // about \u00b11, middle-heavy
  const cells = borders();
  const stars: Star[] = [];
  while (stars.length < COUNT) {
    let pick = r() * WEIGHT;
    let kind = MIX[0]!;
    for (const m of MIX) { kind = m; if ((pick -= m[0]) < 0) break; }
    const size = kind[3];
    // Hot dwarfs are rarer than cool ones within a class, so B leans to B9.
    const step = Math.floor((kind[1] + (kind[2] - kind[1]) * (kind[2] === 20 ? Math.sqrt(r()) : r())) * 10) / 10;
    const absolute = ABSOLUTE[size](step) + bell() * (size === 'Supergiant' ? 1.4 : size === 'Giant' ? 0.75 : 0.42);

    // How far away can it be and still make the catalog? Fainter stars are more numerous, as in real counts.
    const reach = Math.min(3200, 10 ** ((LIMIT - absolute + 5) / 5));
    const parsecs = reach * r() ** 0.444;
    const magnitude = absolute + 5 * Math.log10(parsecs / 10);
    if (parsecs < 1.4 || magnitude < -1.5) continue;

    // Stars thin out above and below the disk, young hot ones first, and crowd toward the galactic center.
    const layer = parsecs / (size === 'Supergiant' || step < 20 ? 65 : step < 30 ? 105 : step < 40 ? 150 : 190);
    const sinB = ((r() < 0.5 ? -1 : 1) * -Math.log(1 - r() * (1 - Math.exp(-layer)))) / layer;
    const cosB = Math.sqrt(1 - sinB * sinB);
    let l = r() * 2 * Math.PI;
    while (r() > Math.exp((parsecs * (Math.cos(l) - 1)) / 2200)) l = r() * 2 * Math.PI;
    const gx = cosB * Math.cos(l);
    const gy = cosB * Math.sin(l);
    const x = gx * GX[0]! + gy * GY[0]! + sinB * GZ[0]!;
    const y = gx * GX[1]! + gy * GY[1]! + sinB * GZ[1]!;
    const z = gx * GX[2]! + gy * GY[2]! + sinB * GZ[2]!;
    const ra = Math.min(359.99999, (Math.atan2(y, x) / RAD + 360) % 360);
    const dec = Math.asin(z) / RAD;

    const spectral = CLASSES[Math.floor(step / 10)]!;
    const bright = absolute < -6.6 ? 'Ia' : 'Ib';
    const color = COLOR(step) + (size === 'Main sequence' ? 0 : REDDER(step)) + bell() * 0.035;
    const temperature = Math.round((TEMPERATURE(step) * (size === 'Main sequence' ? 1 : 1 - REDDER(step) * 0.35) * (1 + bell() * 0.02)) / 10) * 10;

    let variable: Star['variable'] = 'Steady';
    let amplitude = 0.002 + r() * 0.012;
    let period: number | null = null;
    const p = r();
    const vary = (name: Star['variable'], low: number, high: number, from: number, to: number) => {
      variable = name;
      amplitude = low + (high - low) * r() ** 1.6;
      period = from * (to / from) ** r();
    };
    if (p < 0.02) vary('Eclipsing binary', 0.15, 0.9, 0.6, 28);
    else if (step < 16 && p < 0.09) vary('Beta Cephei', 0.02, 0.22, 0.1, 0.32);
    else if (size === 'Supergiant' && step >= 34 && step < 54 && p < 0.6) vary('Cepheid', 0.35, 0.98, 3, 45);
    else if (step >= 22 && step < 36 && size !== 'Supergiant' && p < 0.1) vary('Delta Scuti', 0.03, 0.45, 0.03, 0.28);
    else if (step >= 58 && size !== 'Main sequence' && p < 0.55) vary('Semiregular', 0.15, 0.98, 32, 420);

    const digit = Math.floor(step % 10);
    stars.push({
      index: 0, name: '', constellation: CONSTELLATIONS[cells[Math.min(119, Math.floor((dec + 90) / 1.5)) * 240 + Math.floor(ra / 1.5)]!]![0],
      ra, dec, spectral, step, size, type: `${spectral}${digit} ${size === 'Main sequence' ? 'V' : size === 'Giant' ? 'III' : bright}`,
      magnitude, absolute, distance: parsecs * LIGHT_YEARS, luminosity: 10 ** (0.4 * (4.74 - absolute - BOLOMETRIC(step))),
      temperature, color, variable, amplitude, period,
    });
  }
  // Numbered by right ascension, as printed catalogs are.
  const slices: Star[][] = Array.from({ length: 3600 }, () => []);
  for (const s of stars) slices[Math.floor(s.ra * 10)]!.push(s);
  const catalog = slices.flatMap((slice) => slice.sort((a, b) => a.ra - b.ra));
  catalog.forEach((s, i) => {
    s.index = i;
    s.name = `SC ${String(i + 1).padStart(6, '0')}`;
  });
  return catalog;
}

const POINTS = 40;
/** Two cycles of a star's light, as the change in magnitude with brighter upward. */
export function lightCurve(s: Star): number[] {
  const r = random(s.index * 7919 + 11);
  const phase = r();
  const a = s.amplitude;
  const second = 0.25 + r() * 0.6;
  return Array.from({ length: POINTS }, (_, i) => {
    const t = ((i / (POINTS - 1)) * 2 + phase) % 1;
    const noise = (r() - 0.5) * 0.02;
    switch (s.variable) {
      case 'Steady': return (r() - 0.5) * a * 2;
      case 'Cepheid': return a * (t < 0.28 ? -0.5 + t / 0.28 : 0.5 - ((t - 0.28) / 0.72) ** 0.8) + noise; // fast rise, slow fall
      case 'Eclipsing binary': {
        const dip = (at: number, depth: number) => depth * Math.max(0, 1 - (Math.abs(t - at) / 0.085) ** 2);
        return a * (0.5 - dip(0.25, 1) - dip(0.75, second)) + noise * 0.5;
      }
      case 'Semiregular': return a * (0.36 * Math.sin(2 * Math.PI * t) + 0.14 * Math.sin(2 * Math.PI * ((i / POINTS) * 2 * 1.62 + phase))) + noise;
      default: return (a / 2) * Math.sin(2 * Math.PI * t) + noise * 0.4;
    }
  });
}

/* ---------------------------------------------------------------- figures */

const two = (n: number) => String(n).padStart(2, '0');
/** `05h 55m 10.3s` */
export function hours(degrees: number): string {
  const t = Math.round((degrees / 15) * 36000) % 864000; // tenths of a second
  return `${two(Math.floor(t / 36000))}h ${two(Math.floor(t / 600) % 60)}m ${two(Math.floor(t / 10) % 60)}.${t % 10}s`;
}
/** `+07\u00b0 24\u2032 25\u2033` */
export function degrees(d: number): string {
  const t = Math.round(Math.abs(d) * 3600);
  return `${d < 0 ? '\u2212' : '+'}${two(Math.floor(t / 3600))}\u00b0 ${two(Math.floor(t / 60) % 60)}\u2032 ${two(t % 60)}\u2033`;
}
export const fixed = (n: number, digits: number) => n.toFixed(digits).replace('-', '\u2212');
export const three = (n: number) => (n >= 1000 ? (+n.toPrecision(3)).toLocaleString('en') : n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n >= 1 ? n.toFixed(2) : n.toPrecision(2));

/** What a black body of a star's color looks like to the eye, from hot blue to cool orange. */
const TINTS: [number, number, number, number][] = [
  [-0.35, 148, 178, 255], [-0.2, 164, 188, 255], [0, 198, 214, 255], [0.2, 224, 232, 255], [0.4, 248, 246, 255], [0.6, 255, 243, 226], [0.85, 255, 225, 184], [1.15, 255, 205, 146], [1.5, 255, 182, 108], [1.9, 255, 150, 72],
];
export function tint(color: number): [number, number, number] {
  let i = 1;
  while (i < TINTS.length - 1 && TINTS[i]![0] < color) i++;
  const a = TINTS[i - 1]!;
  const b = TINTS[i]!;
  const k = Math.max(0, Math.min(1, (color - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
}
