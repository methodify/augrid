/** Collects shots/*.mjs. Each exports SHOTS: see scripts/shots.mjs for the fields. */
import { readdirSync } from 'node:fs';
const files = readdirSync(new URL('./shots/', import.meta.url)).filter((f) => f.endsWith('.mjs')).sort();
export const SHOTS = (await Promise.all(files.map((f) => import(`./shots/${f}`)))).flatMap((m) => m.SHOTS);
