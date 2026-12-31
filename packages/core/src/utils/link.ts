/** Data must not be able to run a script or open a local file. */
const SAFE = new Set(['http:', 'https:', 'mailto:']);

/** The full address for a link, or null if it isn't one that is safe to open. */
export function linkUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  try {
    const parsed = new URL(url, typeof document === 'undefined' ? undefined : document.baseURI);
    return SAFE.has(parsed.protocol) ? parsed.href : null;
  } catch {
    return null; // a relative address outside a page, or not an address
  }
}
