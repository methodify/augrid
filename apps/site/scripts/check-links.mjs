/**
 * Fails when an internal link or asset in dist/, or a link to the site in a package README,
 * points at a page, file, or heading that does not exist.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const pages = readdirSync('dist', { recursive: true }).filter((f) => f.endsWith('.html'));
const html = new Map(pages.map((f) => ['/' + f.replace(/index\.html$/, ''), readFileSync(join('dist', f), 'utf8')]));
const ids = new Map([...html].map(([u, t]) => [u, new Set([...t.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));
let bad = 0;
let count = 0;
const readmes = ['core', 'react'].map((p) => {
  const text = readFileSync(`../../packages/${p}/README.md`, 'utf8');
  return [`${p}/README.md`, [...text.matchAll(/\]\(https:\/\/augrid\.dev(\/[^)]*)\)/g)].map((m) => ` href="${m[1]}"`).join('')];
});
for (const [from, text] of [...html, ...readmes]) {
  for (const [, raw] of text.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|data:|javascript:)/.test(raw)) continue;
    count++;
    const url = new URL(raw.replace(/&amp;/g, '&'), new URL(from, 'http://x/'));
    const path = decodeURIComponent(url.pathname);
    const file = join('dist', path);
    const ok = html.has(path) || (existsSync(file) && statSync(file).isFile());
    const hash = decodeURIComponent(url.hash.slice(1));
    if (!ok || (hash && html.has(path) && !ids.get(path).has(hash))) {
      console.error(`${from} -> ${raw}`);
      bad++;
    }
  }
}
console.log(`${html.size} pages, ${count} internal links, ${bad} broken`);
process.exit(bad ? 1 : 0);
