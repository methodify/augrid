import { COUNT, tint } from './stars';
import type { Star } from './stars';

/** Where each star falls in a plot, from 0 to 1 on both axes. */
export interface Projection {
  x: Float32Array;
  y: Float32Array;
  /** Draws the lines and labels over the stars. */
  frame: (g: CanvasRenderingContext2D, w: number, h: number) => void;
  /** Light per star: the sky follows magnitude, the diagram counts stars. */
  light: Float32Array;
}

const RAD = Math.PI / 180;
/** The sky map is centered on 12 hours: the galaxy's center falls to the left of it, and Orion to the right. */
const CENTER = 180;
/** Equal-area projection of the whole sky. East is to the left, as when you look up. */
function hammer(ra: number, dec: number): [number, number] {
  let l = ra - CENTER;
  if (l > 180) l -= 360;
  if (l < -180) l += 360;
  const c = Math.cos(dec * RAD);
  const z = Math.sqrt(1 + c * Math.cos((l * RAD) / 2));
  return [0.5 - (c * Math.sin((l * RAD) / 2)) / z / 2, 0.5 - Math.sin(dec * RAD) / z / 2];
}

export const INK = 'rgba(214, 224, 255, 0.78)';
const LINE = 'rgba(170, 188, 255, 0.17)';
const font = (px: number) => `${px}px "Sofia Sans Semi Condensed", "Sofia Sans", sans-serif`;

export function skyMap(stars: Star[]): Projection {
  const x = new Float32Array(COUNT);
  const y = new Float32Array(COUNT);
  const light = new Float32Array(COUNT);
  for (const s of stars) {
    const [u, v] = hammer(s.ra, s.dec);
    x[s.index] = 0.02 + u * 0.96;
    y[s.index] = 0.03 + v * 0.94;
    light[s.index] = Math.min(16, Math.max(0.13, 10 ** (0.3 * (5.2 - s.magnitude))));
  }
  const line = (g: CanvasRenderingContext2D, w: number, h: number, n: number, at: (k: number) => [number, number]) => {
    g.beginPath();
    for (let k = 0; k <= n; k++) {
      const [u, v] = at(k / n);
      g.lineTo((0.02 + u * 0.96) * w, (0.03 + v * 0.94) * h);
    }
    g.stroke();
  };
  return {
    x, y, light,
    frame(g, w, h) {
      g.strokeStyle = LINE;
      g.lineWidth = 1;
      for (let d = -60; d <= 60; d += 30) line(g, w, h, 72, (k) => hammer(CENTER - 179.99 + k * 359.98, d));
      for (let a = -120; a <= 120; a += 60) line(g, w, h, 48, (k) => hammer((CENTER + a + 360) % 360, -90 + k * 180));
      g.strokeStyle = 'rgba(170, 188, 255, 0.4)';
      for (const side of [-179.999, 179.999]) line(g, w, h, 64, (k) => hammer(CENTER + side, -90 + k * 180));
      g.fillStyle = INK;
      g.font = font(12.5);
      g.textAlign = 'center';
      for (const a of [-120, -60, 0, 60, 120]) {
        const [u, v] = hammer((CENTER + a + 360) % 360, 0);
        const text = `${(((CENTER + a + 360) % 360) / 15).toFixed(0)}h`;
        const [px, py] = [(0.02 + u * 0.96) * w, (0.03 + v * 0.94) * h];
        g.fillStyle = 'rgba(5, 10, 30, 0.72)';
        g.fillRect(px - 13, py - 8, 26, 16);
        g.fillStyle = INK;
        g.fillText(text, px, py + 4.5);
      }
    },
  };
}

/** Color runs from hot blue at the left to cool red, and brightness upward. */
export const RANGE = { color: [-0.45, 2.0] as const, absolute: [-9.4, 13] as const };
const PAD = { left: 34, right: 10, top: 10, bottom: 24 };
const CLASS_AT: [string, number][] = [['O', -0.32], ['B', -0.15], ['A', 0.12], ['F', 0.43], ['G', 0.72], ['K', 1.12], ['M', 1.62]];

export function colorMagnitude(stars: Star[]): Projection {
  const x = new Float32Array(COUNT);
  const y = new Float32Array(COUNT);
  const light = new Float32Array(COUNT).fill(0.62);
  const p: Projection = {
    x, y, light,
    frame(g, w, h) {
      const Y = (m: number) => PAD.top + ((m - RANGE.absolute[0]) / (RANGE.absolute[1] - RANGE.absolute[0])) * (h - PAD.top - PAD.bottom);
      const X = (c: number) => PAD.left + ((c - RANGE.color[0]) / (RANGE.color[1] - RANGE.color[0])) * (w - PAD.left - PAD.right);
      g.strokeStyle = LINE;
      g.fillStyle = INK;
      g.font = font(12.5);
      g.textAlign = 'right';
      g.textBaseline = 'middle';
      for (let m = -5; m <= 10; m += 5) {
        g.beginPath();
        g.moveTo(PAD.left, Math.round(Y(m)) + 0.5);
        g.lineTo(w - PAD.right, Math.round(Y(m)) + 0.5);
        g.stroke();
        g.fillText(String(m).replace('-', '\u2212'), PAD.left - 8, Y(m));
      }
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      for (const [c, at] of CLASS_AT) g.fillText(c, X(at), h - 7);
    },
  };
  for (const s of stars) {
    x[s.index] = (s.color - RANGE.color[0]) / (RANGE.color[1] - RANGE.color[0]);
    y[s.index] = (s.absolute - RANGE.absolute[0]) / (RANGE.absolute[1] - RANGE.absolute[0]);
  }
  return p;
}

/** One plot of the whole catalog: stars below, selection and drag rectangle above. */
export class Plot {
  private under: CanvasRenderingContext2D;
  private over: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private rgb: Float32Array;
  private inset: typeof PAD;

  constructor(under: HTMLCanvasElement, over: HTMLCanvasElement, private p: Projection, stars: Star[], padded: boolean) {
    this.under = under.getContext('2d')!;
    this.over = over.getContext('2d')!;
    this.inset = padded ? PAD : { left: 0, right: 0, top: 0, bottom: 0 };
    this.rgb = new Float32Array(COUNT * 3);
    for (const s of stars) {
      const c = tint(s.color);
      // Squared, so that faint overlaps keep their hue instead of washing out.
      for (let k = 0; k < 3; k++) this.rgb[s.index * 3 + k] = (c[k]! / 255) ** 2;
    }
  }

  px = (i: number) => this.inset.left + this.p.x[i]! * (this.w - this.inset.left - this.inset.right);
  py = (i: number) => this.inset.top + this.p.y[i]! * (this.h - this.inset.top - this.inset.bottom);

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    for (const g of [this.under, this.over]) {
      g.canvas.width = Math.round(w * scale);
      g.canvas.height = Math.round(h * scale);
      g.setTransform(scale, 0, 0, scale, 0, 0);
    }
  }

  /** Adds up the light of every star. Stars the grid's filter leaves out stay as a faint trace. */
  stars(visible: Uint8Array, shown: number) {
    const g = this.under;
    const W = g.canvas.width;
    const H = g.canvas.height;
    if (!W || !H) return;
    const scale = W / this.w;
    const sum = new Float32Array(W * H * 3);
    const { rgb, p } = this;
    const add = (px: number, py: number, i: number, amount: number) => {
      if (px < 0 || py < 0 || px >= W || py >= H) return;
      const o = (py * W + px) * 3;
      sum[o] = sum[o]! + rgb[i * 3]! * amount;
      sum[o + 1] = sum[o + 1]! + rgb[i * 3 + 1]! * amount;
      sum[o + 2] = sum[o + 2]! + rgb[i * 3 + 2]! * amount;
    };
    const area = scale / 2;
    // The fewer stars are left, the brighter they are drawn.
    const gain = shown === COUNT ? 0.62 : 1.05 * Math.max(1, Math.min(6, Math.sqrt(30000 / Math.max(1, shown))));
    for (let i = 0; i < COUNT; i++) {
      const on = visible[i] === 1;
      const l = p.light[i]! * (on ? gain : 0.045) * area;
      const x = Math.round(this.px(i) * scale);
      const y = Math.round(this.py(i) * scale);
      add(x, y, i, l);
      const side = l * 0.42;
      add(x + 1, y, i, side); add(x - 1, y, i, side); add(x, y + 1, i, side); add(x, y - 1, i, side);
      if (on && p.light[i]! > 1.5) {
        // Bright stars get a disk and a soft glow.
        const r = Math.ceil(Math.sqrt(p.light[i]!) * 1.7 * scale);
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const d = (dx * dx + dy * dy) / (r * r);
          if (d < 1) add(x + dx, y + dy, i, p.light[i]! * (0.5 * (1 - d) ** 6 + 0.035 * (1 - d) ** 2));
        }
      }
    }
    const image = g.createImageData(W, H);
    const out = image.data;
    for (let i = 0, o = 0; i < sum.length; i += 3, o += 4) {
      const a = sum[i]!; const b = sum[i + 1]!; const c = sum[i + 2]!;
      out[o + 3] = 255;
      if (a + b + c === 0) { out[o] = 5; out[o + 1] = 10; out[o + 2] = 30; continue; }
      out[o] = 5 + 250 * Math.sqrt(1 - Math.exp(-a));
      out[o + 1] = 10 + 245 * Math.sqrt(1 - Math.exp(-b));
      out[o + 2] = 30 + 225 * Math.sqrt(1 - Math.exp(-c));
    }
    g.putImageData(image, 0, 0);
  }

  marks(selected: readonly number[], label: string | null, box: [number, number, number, number] | null) {
    const g = this.over;
    g.clearRect(0, 0, this.w, this.h);
    this.p.frame(g, this.w, this.h);
    g.fillStyle = '#ffd400';
    const size = selected.length > 4000 ? 1 : selected.length > 400 ? 1.6 : 2.6;
    if (selected.length > 1) for (const i of selected) g.fillRect(this.px(i) - size / 2, this.py(i) - size / 2, size, size);
    if (selected.length === 1) {
      const x = this.px(selected[0]!);
      const y = this.py(selected[0]!);
      g.strokeStyle = '#ffd400';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 8, 0, 7);
      g.stroke();
      if (label) {
        g.font = `600 14px "Sofia Sans Semi Condensed", sans-serif`;
        const right = x < this.w - 110;
        g.textAlign = right ? 'left' : 'right';
        g.textBaseline = 'middle';
        g.shadowColor = '#050a1e';
        g.shadowBlur = 5;
        g.fillText(label, x + (right ? 13 : -13), y);
        g.shadowBlur = 0;
        g.textBaseline = 'alphabetic';
      }
    }
    if (box) {
      const [x0, y0, x1, y1] = box;
      g.fillStyle = 'rgba(255, 212, 0, 0.12)';
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      g.strokeStyle = '#ffd400';
      g.lineWidth = 1.5;
      g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    }
  }

  inside([x0, y0, x1, y1]: [number, number, number, number], visible: Uint8Array): number[] {
    const [l, r] = x0 < x1 ? [x0, x1] : [x1, x0];
    const [t, b] = y0 < y1 ? [y0, y1] : [y1, y0];
    const hits: number[] = [];
    for (let i = 0; i < COUNT; i++) {
      if (!visible[i]) continue;
      const x = this.px(i);
      const y = this.py(i);
      if (x >= l && x <= r && y >= t && y <= b) hits.push(i);
    }
    return hits;
  }

  /** The star at a point. Brighter ones are easier to hit. */
  nearest(x: number, y: number, visible: Uint8Array, reach = 12): number | null {
    let best = reach;
    let hit: number | null = null;
    for (let i = 0; i < COUNT; i++) {
      if (!visible[i]) continue;
      const d = Math.hypot(this.px(i) - x, this.py(i) - y) - Math.min(4, this.p.light[i]!);
      if (d < best) { best = d; hit = i; }
    }
    return hit;
  }

  /** The closest star in a direction, for the arrow keys. */
  step(from: number, dx: number, dy: number, visible: Uint8Array): number | null {
    let best = Infinity;
    let hit: number | null = null;
    for (let i = 0; i < COUNT; i++) {
      if (!visible[i] || i === from) continue;
      const x = this.px(i) - this.px(from);
      const y = this.py(i) - this.py(from);
      const along = x * dx + y * dy;
      const off = Math.abs(x * dy) + Math.abs(y * dx);
      if (along < 3 || off > along) continue;
      const d = along + off * 2 - Math.min(6, this.p.light[i]!);
      if (d < best) { best = d; hit = i; }
    }
    return hit;
  }
}
