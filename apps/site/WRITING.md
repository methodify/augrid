# Writing for augrid.dev

For anyone adding or changing pages in `src/content/docs`. The table of contents is `src/nav.ts`.

## What a page is for

One page answers one question a developer has while building. It opens with the thing working, then explains it.
Order: a live example, the smallest code that does it, the options that matter, the behavior that surprises people,
then links to what comes next. The description line says what the reader can do after reading.

Aim for 400 to 900 words. Do not repeat the reference: link to it. Tables of options list only what this page is about.

## Rules

- **Check every claim against the source** in `packages/core/src` or by running it. Existing docs can be out of date;
  the code decides. If something does not work as you expected, say so in your report. Do not document a wish.
- State limits where the reader meets them: which row models support it, what it does not combine with.
- Follow the house style: second person, active voice, conditions before instructions, sentence case headings,
  serial commas, no "simply", "just", "easy", "currently", "please", "note that", "e.g.", "i.e.", "etc.",
  no exclamation marks, no idioms. Short, concrete sentences.
- No marketing words (powerful, seamless, blazing, robust). No performance numbers.
- Never name another grid product, a customer, or an internal ticket.
- Headings name the task ("Change the page size"), not the feature list. Do not write an H1: the title is the H1.
- Use American English and one term per thing: *grid*, *row*, *cell*, *column definition*, *option*, *callback*, *event*,
  *row model*, *group row*, *leaf row*, *stored value*, *pending value*.

## Building blocks

These are available in every page without importing them.

```mdx
<Example name="editing/cell-ranges" height={360} caption="Drag across cells, then drag the corner." />
<Shot name="excel-export" alt="What the image shows, for someone who cannot see it" caption="Optional." />
<Note title="Optional title">An aside.</Note>
<Note kind="warning">Something that loses data or surprises people.</Note>
<Tabs labels={['TypeScript', 'React']}>
<div>

```ts
…
```

</div>
<div>

```tsx
…
```

</div>
</Tabs>
```

`{` and `<` are syntax in MDX prose. Put them in backticks.

### Examples

`src/examples/<section>/<name>.ts` is both what runs and what readers see, so write it as the code they would write:
short, commented only where it is not obvious, no site plumbing. Prefer the feature page's own domain data over filler.

- Default-export a function that takes the host element, creates the grid there, and returns its API (or an array of APIs).
- The site applies its theme to every returned grid. Return nothing only when the example is about theming.
- Extra controls: build them inside `host` with the class `example-bar` for the row of buttons and inputs above the grid,
  and give the grid's own element `flex: 1; min-height: 0`. The stage is a column flex container.
- Shared data is in `src/examples/data`. Data must be deterministic: use `random(seed)`, never `Math.random()` or today's date.
- Each example must look like something real, and show the feature at first sight, without the reader doing anything.

### Code samples

`node scripts/check-snippets.mjs` compiles every `ts` and `tsx` block. These names are in scope: `api`, `host`, `rows`,
`columnDefs`, `node`, `server` (any), and the `Order` type. Declare anything else, or import it.

- ` ```ts ` statements
- ` ```ts options ` properties of a `GridOptions` object, without braces
- ` ```ts column ` properties of a `ColDef`, without braces
- ` ```ts nocheck ` skipped. Only for signatures and pseudo-code.

### Screenshots

Prefer a live example. Use a screenshot when the state takes work to reach (an open menu, a drag in progress, Excel).
Add an entry to `shots/<section>.mjs`, then run `pnpm --filter site shots <name>` with the dev server up.

## Before you finish

```
pnpm --filter site typecheck
pnpm --filter site build
```

Then open each page and look at it, light and dark, wide and at phone width.
