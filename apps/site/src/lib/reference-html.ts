import { allTypes, type MemberGroup } from './reference';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const known = new Set(allTypes().map((t) => t.name));
/** These have a page of their own. */
const PAGES: Record<string, string> = {
  GridOptions: '/docs/reference/grid-options/',
  ColDef: '/docs/reference/column-definitions/',
  ColGroupDef: '/docs/reference/column-definitions/',
  GridApi: '/docs/reference/grid-api/',
  GridEventMap: '/docs/reference/events/',
};
export const typeHref = (name: string) => PAGES[name] ?? `/docs/reference/types/#${name}`;

/** Escaped type text with every known type name linked. */
export function typeHtml(type: string): string {
  return esc(type).replace(/\b[A-Z]\w+\b/g, (w) => (known.has(w) ? `<a href="${typeHref(w)}">${w}</a>` : w));
}

/** JSDoc text: code spans and paragraphs are all it uses. */
export function prose(doc: string, inline = false): string {
  const code = (s: string) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  if (inline) return code(doc);
  return doc.split(/\n\s*\n/).map((p) => `<p>${code(p.replace(/\n/g, ' '))}</p>`).join('');
}

export const headingsOf = (gs: MemberGroup[]) => gs.map((g) => ({ depth: 2, slug: slugOf(g.title), text: g.title }));
