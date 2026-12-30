import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { ComponentType } from 'react';
import type { Density, ThemeSpec } from '@augrid/core';
import { onSchemeChange, siteTheme } from '../lib/grid-theme';

type Page = ComponentType<{ theme: ThemeSpec }>;
const page = <T extends string>(load: () => Promise<Record<T, unknown>>, name: T) =>
  lazy(async () => ({ default: (await load())[name] as Page }));

const PAGES: Record<string, Page> = {
  'kitchen-sink': page(() => import('../feature-demos/KitchenSink'), 'KitchenSink'),
  planning: page(() => import('../feature-demos/Planning'), 'Planning'),
  'write-back': page(() => import('../feature-demos/WriteBack'), 'WriteBack'),
  'editable-pivot': page(() => import('../feature-demos/PivotPlan'), 'PivotPlan'),
  'server-side': page(() => import('../feature-demos/ServerSide'), 'ServerSide'),
  infinite: page(() => import('../feature-demos/Infinite'), 'Infinite'),
  sparklines: page(() => import('../feature-demos/Sparklines'), 'Sparklines'),
  'tree-and-pivot': page(() => import('../feature-demos/TreePivot'), 'TreePivot'),
  'master-detail': page(() => import('../feature-demos/MasterDetail'), 'MasterDetail'),
  benchmark: page(() => import('../feature-demos/Benchmark'), 'Benchmark'),
};

const DENSITIES: Density[] = ['compact', 'normal', 'comfortable'];

/** Runs one demo page with the site's theme and a density control. */
export function DemoHost({ slug, density: initial = 'normal' }: { slug: string; density?: Density }) {
  const [density, setDensity] = useState<Density>(initial);
  const [, bump] = useState(0);
  useEffect(() => onSchemeChange(() => bump((n) => n + 1)), []);
  const scheme = document.documentElement.dataset.theme;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const theme = useMemo(() => siteTheme(density), [density, scheme]);
  const Page = PAGES[slug]!;
  return (
    <>
      <fieldset className="demo-density">
        <legend>Density</legend>
        {DENSITIES.map((d) => (
          <label key={d}>
            <input type="radio" name="density" checked={d === density} onChange={() => setDensity(d)} />
            {d[0]!.toUpperCase() + d.slice(1)}
          </label>
        ))}
      </fieldset>
      {slug !== 'benchmark' && <p className="demo-sideways">Swipe sideways in a grid to see more columns.</p>}
      <Suspense fallback={<p className="demo-loading">Loading the demo.</p>}>
        <Page theme={theme} />
      </Suspense>
    </>
  );
}
