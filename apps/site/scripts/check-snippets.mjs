/**
 * Type-checks every ts/tsx code block in the documentation and the package READMEs
 * against the real packages, so a sample that would not compile fails the build.
 *
 * Fence options:
 *   ```ts                 statements; the names in PRELUDE are already in scope
 *   ```ts options         properties of a GridOptions object, no outer braces
 *   ```ts column          properties of a ColDef object, no outer braces
 *   ```ts nocheck         skipped (pseudo-code, signatures); use rarely
 */
import ts from 'typescript';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const docs = join(root, 'src/content/docs');
const PRELUDE = `
import * as __core from '@augrid/core';
import type * as __t from '@augrid/core';
declare global {
  /** The sample data shape used across the docs. */
  interface Order { id: string; customer: string; country: string; product: string; category: string; quantity: number; price: number; total: number; status: string; placed: Date; notes?: string; history: number[]; }
  const api: __t.GridApi<Order>;
  const host: HTMLElement;
  const rows: Order[];
  const columnDefs: __t.ColDefOrGroup<Order>[];
  const node: __t.IRowNode<Order>;
  const server: any;
}
`;
const files = new Map();
const where = new Map();
const sources = readdirSync(docs, { recursive: true }).filter((f) => f.endsWith('.mdx')).sort().map((f) => join(docs, f));
for (const pkg of ['core', 'react']) sources.push(join(root, '../../packages', pkg, 'README.md'));
for (const path of sources) {
  const f = relative(root, path);
  const text = readFileSync(path, 'utf8');
  const re = /^([ \t]*)```(tsx?)\b([^\n]*)\n([\s\S]*?)^[ \t]*```/gm;
  for (let m, n = 0; (m = re.exec(text)); n++) {
    const meta = m[3].trim().split(/\s+/);
    if (meta.includes('nocheck')) continue;
    const body = m[4];
    const line = text.slice(0, m.index).split('\n').length + 1;
    const imports = [...body.matchAll(/^\s*import[\s\S]*?from\s+['"][^'"]+['"];?|^\s*import\s+['"][^'"]+['"];?/gm)].map((x) => x[0]);
    // Blank imports in place so reported line numbers still match.
    let code = body;
    for (const i of imports) code = code.replace(i, i.replace(/[^\n]/g, ' '));
    code = code.replace(/^(\s*)export default /gm, '$1void ').replace(/^(\s*)export (?=const|function|class|interface|type)/gm, '$1');
    const wrap = meta.includes('options')
      ? ['const __o: import("@augrid/core").GridOptions<Order> = {', '};']
      : meta.includes('column')
        ? ['const __c: import("@augrid/core").ColDef<Order> = {', '};']
        : ['export async function __sample() {', '}'];
    const out = `${imports.join(' ').replace(/\n/g, ' ')} ${wrap[0]}\n${code}\n${wrap[1]}\nexport {};`;
    const name = join(root, 'src/__snippets__', `${f.replace(/[/.]/g, '_')}_${n}.tsx`);
    files.set(name, out);
    where.set(name, { file: f, line });
  }
}
const prelude = join(root, 'src/__snippets__/prelude.ts');
files.set(prelude, PRELUDE);
const cfg = ts.parseJsonConfigFileContent(ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile).config, ts.sys, root).options;
const options = { ...cfg, noEmit: true, incremental: false, skipLibCheck: true, noUnusedLocals: false, noUnusedParameters: false, allowUnusedLabels: true, types: ['node'] };
delete options.plugins;
const h = ts.createCompilerHost(options);
const orig = { read: h.readFile, exists: h.fileExists, get: h.getSourceFile };
h.fileExists = (f) => files.has(f) || orig.exists(f);
h.readFile = (f) => files.get(f) ?? orig.read(f);
h.getSourceFile = (f, l, ...r) => (files.has(f) ? ts.createSourceFile(f, files.get(f), l, true) : orig.get(f, l, ...r));
const program = ts.createProgram([...files.keys()], options, h);
let bad = 0;
for (const [name, at] of where) {
  const sf = program.getSourceFile(name);
  for (const d of [...program.getSyntacticDiagnostics(sf), ...program.getSemanticDiagnostics(sf)]) {
    const l = sf.getLineAndCharacterOfPosition(d.start ?? 0).line;
    console.error(`${at.file}:${at.line + l}  ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);
    bad++;
  }
}
console.log(`${where.size} code samples checked, ${bad} errors`);
process.exit(bad ? 1 : 0);
