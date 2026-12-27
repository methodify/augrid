/**
 * Reads the public types and returns what the reference pages show. Running at
 * build time from the source means the reference cannot drift from the code.
 */
import ts from 'typescript';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const CORE = join(process.cwd(), '../../packages/core/src');
const TYPES = join(CORE, 'types');

export interface Member {
  name: string;
  type: string;
  optional: boolean;
  doc: string;
  /** From a trailing "Default: x." sentence. */
  defaultValue: string | null;
}
export interface MemberGroup {
  title: string;
  members: Member[];
}
export interface TypeDecl {
  name: string;
  file: string;
  kind: 'interface' | 'type';
  doc: string;
  source: string;
  members: Member[] | null;
}

const sources = new Map<string, ts.SourceFile>();
function source(file: string): ts.SourceFile {
  let sf = sources.get(file);
  if (!sf) {
    sf = ts.createSourceFile(file, readFileSync(join(TYPES, file), 'utf8'), ts.ScriptTarget.Latest, true);
    if (!import.meta.env?.DEV) sources.set(file, sf);
  }
  return sf;
}

function docOf(node: ts.Node): string {
  const parts = ts.getJSDocCommentsAndTags(node).filter(ts.isJSDoc);
  const last = parts[parts.length - 1];
  return last ? (ts.getTextOfJSDocComment(last.comment) ?? '').trim() : '';
}

function splitDefault(doc: string): { doc: string; defaultValue: string | null } {
  const m = /\s*Default: (`[^`]+`(?:[^.\n]|\.(?!\s|$))*|[^\n]+?)\.?\s*$/.exec(doc);
  return m ? { doc: doc.slice(0, m.index).trim(), defaultValue: m[1]!.trim() } : { doc, defaultValue: null };
}

/** Re-indent a multi-line type so it reads from column zero. */
function dedent(text: string): string {
  const lines = text.replace(/\/\*\*[\s\S]*?\*\/\s*/g, '').split('\n');
  const pads = lines.slice(1).filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length);
  const cut = pads.length ? Math.min(...pads) : 0;
  return [lines[0], ...lines.slice(1).map((l) => l.slice(cut))].join('\n').trim();
}

function toMember(m: ts.TypeElement, sf: ts.SourceFile): Member | null {
  if (!m.name) return null;
  const { doc, defaultValue } = splitDefault(docOf(m));
  let type = '';
  if (ts.isPropertySignature(m)) type = m.type?.getText(sf) ?? 'unknown';
  else if (ts.isMethodSignature(m)) {
    const generics = m.typeParameters ? `<${m.typeParameters.map((p) => p.getText(sf)).join(', ')}>` : '';
    type = `${generics}(${m.parameters.map((p) => p.getText(sf)).join(', ')}) => ${m.type?.getText(sf) ?? 'void'}`;
  }
  return { name: m.name.getText(sf), type: dedent(type), optional: !!m.questionToken, doc, defaultValue };
}

function findInterface(file: string, name: string): ts.InterfaceDeclaration {
  const found = source(file).statements.find(
    (s): s is ts.InterfaceDeclaration => ts.isInterfaceDeclaration(s) && s.name.text === name,
  );
  if (!found) throw new Error(`reference: ${name} not found in ${file}`);
  return found;
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Members of an interface, split at its section comments. */
export function groups(file: string, name: string, fallback = 'General'): MemberGroup[] {
  const sf = source(file);
  const out: MemberGroup[] = [];
  let current: MemberGroup = { title: fallback, members: [] };
  for (const m of findInterface(file, name).members) {
    const lead = sf.text.slice(m.getFullStart(), m.getStart(sf, false));
    const heading = [...lead.matchAll(/\/\*(?!\*)\s*([\s\S]*?)\s*\*\//g)].pop();
    if (heading) {
      if (current.members.length) out.push(current);
      current = { title: sentence(heading[1]!.replace(/-{3,}/g, '').trim()), members: [] };
    }
    const member = toMember(m, sf);
    if (member) current.members.push(member);
  }
  if (current.members.length) out.push(current);
  return out;
}

/** Every exported type, for the types page and for linking type names. */
export function allTypes(): TypeDecl[] {
  const out: TypeDecl[] = [];
  for (const file of readdirSync(TYPES).filter((f) => f.endsWith('.ts')).sort()) {
    const sf = source(file);
    for (const s of sf.statements) {
      const exported = ts.canHaveModifiers(s) && ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      if (!exported) continue;
      if (ts.isInterfaceDeclaration(s)) {
        const heritage = s.heritageClauses?.map((h) => h.getText(sf)).join(' ') ?? '';
        const generics = s.typeParameters ? `<${s.typeParameters.map((p) => p.getText(sf)).join(', ')}>` : '';
        out.push({
          name: s.name.text,
          file,
          kind: 'interface',
          doc: docOf(s),
          source: `interface ${s.name.text}${generics}${heritage ? ' ' + heritage : ''}`,
          members: s.members.map((m) => toMember(m, sf)).filter((m): m is Member => !!m),
        });
      } else if (ts.isTypeAliasDeclaration(s)) {
        out.push({ name: s.name.text, file, kind: 'type', doc: docOf(s), source: dedent(s.getText(sf).replace(/^[\s\S]*?export /, '')), members: null });
      }
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export interface ThemeVar {
  name: string;
  param: string;
  light: string | null;
  dark: string | null;
}

/** Every `--au-*` variable the grid's CSS reads, with its built-in value. */
export function themeVariables(): ThemeVar[] {
  const read = (p: string) => readFileSync(join(CORE, p), 'utf8');
  // Built-in styles first: their fallbacks are the documented defaults.
  const css = ['style/baseStyles.ts', 'render/overlays.ts', 'features/cellStates.ts', 'features/sparkline/sparklineRenderer.ts']
    .map(read)
    .join('\n');
  const themes = read('style/themes.ts');
  const params = (name: string) => {
    const body = new RegExp(`${name}[^{]*\\{([\\s\\S]*?)\\n\\};`).exec(themes)![1]!;
    return new Map([...body.matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1]!, m[2]!]));
  };
  const light = params('LIGHT_PARAMS');
  const dark = params('DARK_PARAMS');
  const camel = (v: string) => v.replace(/^--au-/, '').replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
  const kebab = (p: string) => '--au-' + p.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  const fallback = new Map<string, string | null>();
  for (const m of css.matchAll(/var\((--au-[a-z0-9-]+)/g)) {
    // Walk to the matching paren so nested var() fallbacks survive whole.
    let depth = 1;
    let i = m.index! + m[0].length;
    const start = i;
    while (i < css.length && depth > 0) {
      if (css[i] === '(') depth++;
      else if (css[i] === ')') depth--;
      i++;
    }
    const rest = css.slice(start, i - 1).trim();
    const value = rest.startsWith(',') ? rest.slice(1).trim() : null;
    if (!fallback.get(m[1]!)) fallback.set(m[1]!, value);
  }
  for (const p of light.keys()) if (!fallback.has(kebab(p))) fallback.set(kebab(p), null);
  return [...fallback]
    .map(([name, def]) => ({
      name,
      param: camel(name),
      light: light.get(camel(name)) ?? def,
      dark: dark.get(camel(name)) ?? def,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
