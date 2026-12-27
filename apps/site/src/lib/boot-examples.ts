import type { GridApi, ThemeSpec } from '@augrid/core';
import { onSchemeChange, siteTheme } from './grid-theme';

/**
 * An example module's default export builds the example inside `host` and
 * returns the grid (or grids) it made, so the site can keep their theme in step
 * with the page. Return nothing to opt out, for example when the example is
 * about theming.
 */
export type ExampleModule = {
  default: (host: HTMLElement) => GridApi<any> | GridApi<any>[] | void;
  density?: ThemeSpec['density'];
};

// In development the React plugin instruments .tsx files and expects this
// preamble, which Astro only adds to pages that contain a React island.
if (import.meta.env.DEV) {
  const w = window as unknown as Record<string, unknown>;
  w.$RefreshReg$ ??= () => {};
  w.$RefreshSig$ ??= () => (type: unknown) => type;
}

const modules = import.meta.glob<ExampleModule>('../examples/**/*.{ts,tsx}');

async function start(el: HTMLElement): Promise<void> {
  const name = el.dataset.example!;
  const load = modules[`../examples/${name}.ts`] ?? modules[`../examples/${name}.tsx`];
  if (!load) throw new Error(`Example not found: ${name}`);
  const mod = await load();
  const made = mod.default(el);
  const grids = made ? (Array.isArray(made) ? made : [made]) : [];
  const sync = () => {
    for (const g of grids) if (!g.isDestroyed()) g.setGridOption('theme', siteTheme(mod.density));
  };
  sync();
  onSchemeChange(sync);
  el.dataset.ready = '';
}

/** Start each example shortly before it scrolls into view. */
export function bootExamples(): void {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        void start(e.target as HTMLElement);
      }
    },
    { rootMargin: '400px' },
  );
  for (const el of document.querySelectorAll<HTMLElement>('[data-example]:not([data-started])')) {
    el.dataset.started = '';
    io.observe(el);
  }
}
