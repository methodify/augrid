/**
 * Checks the packages as npm would serve them: packs both, unpacks them into a scratch project, then
 * looks at the files, imports them in Node without a DOM, compiles a small consumer against their
 * types, and bundles all of core to check its size. Run `pnpm build` first.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'augrid-package-'));
const problems = [];
/** The README says about 90 kB. If a feature is worth more, change both. */
const MAX_CORE_KB = 100;
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

try {
  const manifests = {};
  for (const name of ['core', 'react']) {
    const from = join(root, 'packages', name);
    const to = join(dir, 'node_modules/@augrid', name);
    mkdirSync(to, { recursive: true });
    run('pnpm', ['pack', '--config.ignore-scripts=true', '--pack-destination', dir], from);
    const tarball = readdirSync(dir).find((f) => f.startsWith(`augrid-${name}-`));
    run('tar', ['xzf', join(dir, tarball), '--strip-components=1', '-C', to], dir);
    manifests[name] = JSON.parse(readFileSync(join(to, 'package.json'), 'utf8'));
    const files = run('tar', ['tzf', join(dir, tarball)], dir).trim().split('\n').map((f) => f.replace('package/', ''));
    for (const f of files) if (/\.test\.|\.map$|dist.test(.|$)/.test(f)) problems.push(`${name} ships ${f}`);
    if (!files.includes('README.md')) problems.push(`${name} has no README`);
    console.log(`@augrid/${name} ${manifests[name].version}: ${files.length} files`);
  }

  if (Object.keys(manifests.core.dependencies ?? {}).length > 0) problems.push('core has runtime dependencies');
  // The wrapper's range is always `>=a.b.c <x.y`.
  const range = manifests.react.peerDependencies['@augrid/core'];
  const [, low, high] = /^>=(\S+) <(\S+)$/.exec(range) ?? [];
  const number = (v) => v.split('.').reduce((n, part, i) => n + Number(part) * 1000 ** (2 - i), 0);
  const version = number(manifests.core.version);
  if (!low || version < number(low) || version >= number(high)) {
    problems.push(`react accepts core ${range}, which leaves out ${manifests.core.version}`);
  }

  for (const dep of ['react', 'react-dom', '@types']) {
    symlinkSync(join(root, 'packages/react/node_modules', dep), join(dir, 'node_modules', dep));
  }
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }');
  writeFileSync(
    join(dir, 'run.js'),
    `import { createGrid } from '@augrid/core';
import { AuGrid } from '@augrid/react';
if (typeof document !== 'undefined' || typeof createGrid !== 'function' || !AuGrid) process.exit(1);`,
  );
  run('node', ['run.js'], dir);

  writeFileSync(
    join(dir, 'app.tsx'),
    `import { createGrid, type ColDef, type GridApi } from '@augrid/core';
import { AuGrid, reactComponent } from '@augrid/react';
interface Row { id: string; price: number }
const Price = ({ value }: { value?: unknown }) => <b>{String(value)}</b>;
const columnDefs: ColDef<Row>[] = [{ field: 'id' }, { field: 'price', cellRenderer: reactComponent(Price) }];
export const api: GridApi<Row> = createGrid<Row>(document.body, { columnDefs, rowData: [] });
export const App = () => <AuGrid<Row> columnDefs={columnDefs} onGridReady={(e) => e.api.getDisplayedRowCount()} />;
// @ts-expect-error A wrong type has to fail, or the types have become \`any\`.
export const wrong: ColDef<Row> = { width: 'wide' };`,
  );
  const flags = '--noEmit --strict --jsx react-jsx --module esnext --target es2022 --moduleResolution bundler --lib es2022,dom,dom.iterable';
  run(join(root, 'node_modules/.bin/tsc'), [...flags.split(' '), 'app.tsx'], dir);

  // Everything core exports, minified and compressed: the most it can add to an application.
  const { output } = await build({
    root: dir,
    configFile: false,
    logLevel: 'error',
    build: {
      write: false,
      target: 'esnext', // An older target adds code for old browsers.
      // Not library mode, which leaves the whitespace in.
      rollupOptions: { input: join(dir, 'node_modules/@augrid/core/dist/index.js'), preserveEntrySignatures: 'strict' },
    },
  });
  const kB = gzipSync(output[0].code).length / 1000;
  console.log(`core bundle: ${kB.toFixed(1)} kB min+gzip`);
  if (kB > MAX_CORE_KB) problems.push(`The core bundle is ${kB.toFixed(1)} kB, over the limit of ${MAX_CORE_KB} kB`);
} catch (e) {
  problems.push([e.message, e.stdout, e.stderr].filter(Boolean).join('\n'));
} finally {
  rmSync(dir, { recursive: true, force: true });
}

for (const p of problems) console.error(p);
if (problems.length > 0) process.exit(1);
console.log('The packages import, compile, and hold only what they should.');
