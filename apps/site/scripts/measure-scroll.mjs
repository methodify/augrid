/**
 * Measures scrolling: real wheel events in Chrome, and Chrome's own trace of the main thread.
 * Run `pnpm build` first, and close what else is busy: `node apps/site/scripts/measure-scroll.mjs`.
 *
 * `list` is the least a virtual list can do, so its main thread time is the browser's own. Compare
 * that, not its frames: Chrome drew them outside the main thread, and without a graphics card here. `16 px` has the same rows
 * at half the height, which separates the number of rows from the height of the scroll area.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, normalize } from 'node:path';
import { loadavg } from 'node:os';
import { launch, sleep } from './browser.mjs';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const server = createServer(async (req, res) => {
  const path = normalize(new URL(req.url, 'http://x').pathname);
  try {
    const body = await readFile(join(root, path));
    res.setHeader('content-type', path.endsWith('.js') ? 'text/javascript' : 'text/html').end(body);
  } catch {
    res.writeHead(path === '/favicon.ico' ? 204 : 404).end();
  }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}/apps/site/scripts/measure-scroll.html`;

const CASES = [
  { name: 'list, 10k', kind: 'list', rows: 1e4 },
  { name: 'list, 1M', kind: 'list', rows: 1e6 },
  { name: 'grid, 10k', kind: 'grid', rows: 1e4 },
  { name: 'grid, 100k', kind: 'grid', rows: 1e5 },
  { name: 'grid, 1M', kind: 'grid', rows: 1e6 },
  { name: 'grid, 1M, 16 px', kind: 'grid', rows: 1e6, height: 16 },
  // Every row in view is new in every frame.
  { name: 'fast: list, 1M', kind: 'list', rows: 1e6, delta: 2400 },
  { name: 'fast: grid, 1M', kind: 'grid', rows: 1e6, delta: 2400 },
  { name: 'fast: full grid, 1M', kind: 'full', rows: 1e6, delta: 2400 },
  // A processor four times slower.
  { name: 'slow CPU: list, 1M', kind: 'list', rows: 1e6, slowdown: 4 },
  { name: 'slow CPU: grid, 10k', kind: 'grid', rows: 1e4, slowdown: 4 },
  { name: 'slow CPU: grid, 1M', kind: 'grid', rows: 1e6, slowdown: 4 },
  { name: 'slow CPU: full grid, 1M', kind: 'full', rows: 1e6, slowdown: 4 },
];
const SECONDS = 2;
const PARTS = { script: ['FunctionCall', 'FireAnimationFrame'], style: ['UpdateLayoutTree'], layout: ['Layout'], paint: ['PrePaint', 'Paint', 'Layerize', 'Commit'] };

const at = (xs, p) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? 0;

async function measure(browser, { kind, rows, height = 32, delta = 240, slowdown = 1 }) {
  const page = await browser.page(`${base}?kind=${kind}&rows=${rows}&height=${height}`, { width: 1120, height: 660, scale: 1 });
  try {
    for (let i = 0; i < 200 && !(await page.ev('!!window.ready').catch(() => false)); i++) await sleep(100);
    await page.ev(`document.querySelector('.au-body-center-vp').scrollTop = ${(rows * height) / 2}`);
    await page.mouse('mouseMoved', 400, 300);
    const wheel = async (ms) => {
      const end = performance.now() + ms;
      while (performance.now() < end) {
        void page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 400, y: 300, deltaX: 0, deltaY: delta });
        await sleep(16);
      }
    };
    if (slowdown > 1) await page.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
    await wheel(700); // warm-up, not counted

    const events = [];
    let finished;
    const done = new Promise((r) => (finished = r));
    page.listen.onEvent = (m) => {
      if (m.method === 'Tracing.dataCollected') events.push(...m.params.value);
      if (m.method === 'Tracing.tracingComplete') finished();
    };
    await page.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', '__metadata'] } });
    const from = await page.ev(`(frames_.length = 0, document.querySelector('.au-body-center-vp').scrollTop)`);
    await wheel(SECONDS * 1000);
    const state = await page.ev(`({ frames: frames_.slice(), top: document.querySelector('.au-body-center-vp').scrollTop, visible: document.visibilityState })`);
    await page.send('Tracing.end');
    await done;
    // Once scrolling has settled, the right row has to be there.
    const wrong = await page.ev(`(async () => {
      const frame = () => new Promise(requestAnimationFrame);
      for (let last = -1, still = 0; still < 10; await frame()) {
        const now = document.querySelector('.au-body-center-vp').scrollTop;
        still = now === last ? still + 1 : 0;
        last = now;
      }
      const vp = document.querySelector('.au-body-center-vp').getBoundingClientRect();
      const top = document.querySelector('.au-body-center-vp').scrollTop;
      const hit = document.elementFromPoint(vp.left + 150, vp.top + 300);
      const want = 'r' + Math.floor((top + 300) / ${height}) + ' ';
      return hit.textContent.startsWith(want) ? '' : want + 'expected, found ' + hit.textContent;
    })()`);
    if (wrong) throw new Error(wrong);
    if (state.visible !== 'visible') throw new Error('The tab is hidden, so its frames mean nothing.');
    if (page.errors.length > 0) throw new Error(page.errors[0]);

    // The renderer's main thread is the one that runs animation frames.
    const main = events.find((e) => e.name === 'FireAnimationFrame');
    const own = events.filter((e) => e.pid === main.pid && e.tid === main.tid && e.ph === 'X');
    const spent = (names) => {
      // Nested events of one group count once.
      let end = 0;
      let sum = 0;
      for (const e of own.filter((x) => names.includes(x.name)).sort((a, b) => a.ts - b.ts)) {
        const stop = e.ts + (e.dur ?? 0);
        if (stop > end) sum += stop - Math.max(end, e.ts);
        end = Math.max(end, stop);
      }
      return sum / 1000 / state.frames.length;
    };
    const tasks = own.filter((e) => e.name === 'RunTask').map((e) => (e.dur ?? 0) / 1000);
    return {
      frames: state.frames.length / SECONDS,
      p95: at(state.frames, 0.95),
      late: state.frames.filter((f) => f > 25).length,
      rows: Math.round((state.top - from) / height / SECONDS),
      busy: tasks.reduce((s, t) => s + t, 0) / state.frames.length,
      longest: Math.max(...tasks),
      ...Object.fromEntries(Object.entries(PARTS).map(([k, names]) => [k, spent(names)])),
    };
  } finally {
    await page.close();
  }
}

const browser = await launch();
try {
  const table = {};
  for (const c of CASES) {
    const r = await measure(browser, c);
    table[c.name] = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v.toFixed(k === 'rows' || k === 'late' ? 0 : 1))]));
  }
  console.log('frames: per second. p95: 95th percentile time between frames. late: frames over 25 ms.');
  console.log('rows: scrolled per second. The rest is main thread ms per frame, and the longest single task.');
  console.table(table);
  console.log(`Load on this machine: ${loadavg()[0].toFixed(1)} at the end. If one case stands out, run it again.`);
} finally {
  await browser.close();
  server.close();
}
