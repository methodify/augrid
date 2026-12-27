/**
 * name    file name in public/shots (without -light/-dark.webp)
 * path    page to open; /frame/<example>/ shows one example alone
 * width, height   viewport in CSS px (captured at 2x). Default 1200 × 700
 * clip    selector to crop to. Default: the example. null captures the viewport
 * steps   (page, { sleep }) => actions first: click, dblclick, drag, hover, key, type (see scripts/browser.mjs)
 */
export const SHOTS = [];
