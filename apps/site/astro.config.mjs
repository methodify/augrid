import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import { fileURLToPath } from 'node:url';
import { codeThemes } from './src/lib/code-theme.mjs';

const src = (p) => fileURLToPath(new URL(`../../packages/${p}/src/index.ts`, import.meta.url));

/**
 * `astro dev` serves the packages from source, so grid changes show up without
 * a build. Production resolves their built `dist`, so the deployed site runs
 * exactly what consumers install, and a broken package build fails the deploy.
 */
export default defineConfig({
  site: 'https://augrid.dev',
  trailingSlash: 'always',
  integrations: [mdx(), react()],
  devToolbar: { enabled: false },
  markdown: { shikiConfig: { themes: codeThemes, defaultColor: false } },
  vite: {
    resolve: { alias: process.argv.includes('dev') ? { '@augrid/core': src('core'), '@augrid/react': src('react') } : {} },
  },
});
