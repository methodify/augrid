import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

export const collections = {
  docs: defineCollection({
    loader: glob({ pattern: '**/*.mdx', base: './src/content/docs' }),
    schema: z.object({
      title: z.string(),
      /** One sentence: what the reader can do after this page. Shown under the title, in search and in link previews. */
      description: z.string(),
    }),
  }),
};
