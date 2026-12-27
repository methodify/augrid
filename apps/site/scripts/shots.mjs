/**
 * Captures the site's screenshots, light and dark, from the running examples.
 *   node scripts/shots.mjs [name-prefix...]     uses BASE, default http://localhost:4321
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { launch, sleep } from './browser.mjs';
import { SHOTS } from '../shots.config.mjs';

const base = process.env.BASE ?? 'http://localhost:4321';
const only = process.argv.slice(2);
const jobs = SHOTS.filter((s) => !only.length || only.some((o) => s.name.startsWith(o))).flatMap((s) => [{ ...s, dark: false }, { ...s, dark: true }]);
mkdirSync('public/shots', { recursive: true });
let failed = 0;
async function take(browser, s) {
  const p = await browser.page(base + s.path, { width: s.width ?? 1200, height: s.height ?? 700, dark: s.dark });
  try {
    await p.until(s.ready ?? '.au-row .au-cell');
    await p.ev('document.fonts.ready.then(() => true)');
    await sleep(250);
    await s.steps?.(p, { sleep });
    await sleep(300);
    let clip;
    if (s.clip !== null) {
      const [, , x, y, width, height] = await p.until(s.clip ?? '[data-shot], [data-example]');
      clip = { x, y, width, height };
    }
    const buf = await p.capture({ clip });
    writeFileSync(`public/shots/${s.name}-${s.dark ? 'dark' : 'light'}.webp`, buf);
    console.log(`${s.name} ${s.dark ? 'dark' : 'light'} ${(buf.length / 1024).toFixed(0)} kB${p.errors.length ? '  ERRORS ' + JSON.stringify(p.errors.slice(0, 3)) : ''}`);
    if (p.errors.length) failed++;
  } catch (e) {
    failed++;
    console.error(`${s.name} ${s.dark ? 'dark' : 'light'} FAILED: ${e.message}`);
  } finally {
    await p.close();
  }
}
const queue = [...jobs];
// A browser each: Chrome doesn't paint tabs that another tab hides.
await Promise.all([0, 1, 2].map(async () => {
  const browser = await launch();
  while (queue.length) await take(browser, queue.shift());
  await browser.close();
}));
process.exit(failed ? 1 : 0);
