# AuGrid site design: the timetable

Read this before you change how the site looks. Tokens and shared pieces are in `src/styles/site.css`.

## The idea
AuGrid looks like the printed railway timetable: yellow sheet for departures, white sheet for arrivals, black figures, red for express trains.
Its signature is the planner's train graph, which draws the same times as lines, so changing one cell visibly moves everything that depends on it.

The tradition is specific: continental station posters print departures on yellow and arrivals on white, and planners use a time-distance graph to see what a late train does to the others. Yellow also covers gold without a coin or a periodic-table square.

## What was rejected
- Split-flap boards: a costume, slow to read, and used everywhere.
- Ledger green or cream paper with ticks: nostalgic, and close to the cream-and-serif default.
- Tide and star tables: attractive, but nobody edits them. A planner changes a timetable and has to see the effect.
- A row of big facts, and feature cards: the feature list is a real grid you can search instead.
- Blue links: on white, a link is ink with an underline. Blue is for strings in code and types in the reference.

## Color
Yellow is where you set off (hero, quick start). White is where you arrive and read (docs, reference). Text contrast is in brackets.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--paper` | `#FFFFFF` | `#0A1330` | Page |
| `--ink` | `#000000` (21) | `#FFFFFF` | Headings, heavy rules |
| `--text` | `#1F2126` (16.1) | `#EDF0FA` (16.1) | Body |
| `--muted` | `#565B66` (6.8; 6.1 on tint) | `#AFB9DA` (9.4) | Captions, comments |
| `--tint` | `#F1F3F6` | `#121D42` | Code, group rows |
| `--rule` / `--raster` | `#C9CDD6` / `#E6E8EE` | `#3A4878` / `#1E2A55` | Dividers, row rules |
| `--yellow` | `#FFD400` (black 14.7) | `#FFD400` (black 14.7) | Current page, chosen view, callout |
| `--red` | `#B00020` (7.3) | `#FF9A94` (8.0 on code) | Numbers in code |
| `--blue` | `#0B4F8A` (7.6 on tint) | `#8FCBFF` (9.5 on code) | Strings in code, types in the reference |
| `--sheet` | `#FFD400` | `#12235C` | Departure ground |
| `--sheet-ink` | `#000000` (14.7) | `#FFFFFF` | Text on the sheet |
| `--sheet-muted` | `#3D3300` (8.8) | `#BAC4E6` (8.5) | Half-hour labels |
| `--sheet-red` | `#A8001C` (5.5) | `#FF9A94` (7.3) | Express trains only |
| `--sheet-lift` | `#FFFFFF` | `#FFD400` | Moved, not saved, on the sheet |
| `--pending` | `#6B5600` (7.1) | `#FFD400` (12.8) | Previewed values on paper |
| `--mark` | `#FFE873` (text 13.1) | `#5A5120` (text 7.0) | Selected rows |

Dark is the station board at night: blue ground, white figures, and yellow kept for what changed. Never put yellow text on white (1.4).

## Type
All open license (OFL), self-hosted from `public/fonts/`. Sofia Sans was drawn for a city's public transport signs. Local stand-ins with adjusted sizes hold the layout while the fonts load.

| Role | Family | Size / line / weight |
|---|---|---|
| Hero | Sofia Sans Extra Condensed | 46 to 108 / 0.88 / 800 |
| Page title | same | up to 76 / 0.9 / 800 |
| Section | same | up to 68 on the landing page, 38 in the docs / 800 |
| Body | Sofia Sans | 18 / 1.6 / 400 |
| Grid, labels, buttons | Sofia Sans Semi Condensed | 15 to 17 / 400 to 600, headers 700 |
| Code | Commit Mono | 14 to 14.5 / 400, keywords 700 |

Tabular figures everywhere. Sentence case everywhere. Extra Condensed is for headings and the logo word, never for text you read.

## Spacing and layout
- Left aligned throughout. Page edge `clamp(20px, 3.4vw, 56px)`; landing sections 64 to 112px top and bottom.
- Docs: page list, text column, contents list. Below 1290px the contents list becomes a disclosure at the top of the page. On phones the page list opens from the bar under the header.
- Text is held to a readable measure. Code, tables, and grids fill the column. Anything wider scrolls inside its own box, so the page never scrolls sideways.
- Tables open with a 2px ink rule and close with 1px. Rows use the raster color. No vertical boxes.
- Square corners, no shadows, no gradients. Circles are reserved for stops on a line.
- The train graph runs off the right edge. Nothing else does.

## Logo
The mark is a train graph of one return journey: out, a wait at the far end, and back, crossed by a station line. It reads as an A.
The station line runs edge to edge because station lines do. The word is set in Sofia Sans Extra Condensed 800.
- `src/components/Logo.astro` draws the mark in `currentColor`. The header puts it on a yellow square, except on the sheet, where it has no square. `public/favicon.svg` is the square on its own.
- Clear space is half the mark's height. Don't round the square or tilt it.

## Grid variables
`siteTheme(density, params)` in `src/lib/grid-theme.ts` gives every grid the page's tokens as `var()` references, so one switch changes both. The hero passes its own sheet colors in `src/landing/hero.ts`.

| `--au-*` | Paper (docs, landing) | Light / dark | Departure sheet, light / dark |
|---|---|---|---|
| `background-color`, `odd-row-background-color`, `header-background-color` | `--paper` | `#FFFFFF` / `#0A1330` | `#FFD400` / `#12235C` |
| `foreground-color` | `--text` | `#1F2126` / `#EDF0FA` | `#000000` / `#FFFFFF` |
| `border-color`, `accent-color` | `--ink` | `#000000` / `#FFFFFF` | same |
| `row-border-color` | `--raster` | `#E6E8EE` / `#1E2A55` | `#A98C00` / `#4A5EA6` |
| `row-hover-color`, `group-row-background-color` | `--tint` | `#F1F3F6` / `#121D42` | hover `#FFDF40` / `#1B2F70` |
| `selected-row-background-color` | `--mark` | `#FFE873` / `#5A5120` | not used |
| `range-selection-background-color` | `--range` | yellow at 34% / 20% | white at 28% |
| `range-selection-border-color`, `focus-border-color` | `--range-line` | `#000000` / `#FFD400` | `--sheet-ink` |
| `value-change-flash-color` | `--yellow` | `#FFD400` | not used |

Normal density uses 34px rows, a 42px header, and 16px text. Compact and comfortable keep the grid's own row heights. Cells that show a preview on the sheet use the `pending` cell state, with `--sheet-lift` as the ground and black text.

The grid adds its stylesheet after the page's, so a rule that overrides it needs a doubled class: `.au-root.au-root`.

## Code colors
Four inks: keywords bold ink, strings blue, numbers red, comments muted. Everything else is body text. The themes are in `src/lib/code-theme.mjs`.

## Reference pages
- A name, its type, and one or two sentences, in that order, separated by row rules. The name comes first because people arrive looking for it.
- Types wrap instead of scrolling, and link to the types they mention.
- Every entry has its own address, and the linked entry gets a yellow edge. Each page has a filter.

## Demos
- The four applications come first, with screenshots. The ten feature demos are a list.
- An application page has the site header, one line that names it and links to the docs, and then the application at full height. An application may have its own character inside that frame, using the same tokens.

## Screenshots
- Show the real grid. No device frames, browser chrome, tilt, or shadow.
- Always show one thing in progress: a range, an edit, or a preview.
- Capture light and dark at 2x. `Shot.astro` swaps them with the theme.
- `public/og.png` is the hero at 1200 by 630 with the logo and headline above it. Capture it again if the hero changes.

## The memorable element
The rules of the timetable carry on out of the grid and become the station lines of the train graph. Edit a cell or drag a stop, and both drawings move, with unsaved times lifted onto white.

Use it on the landing page and the social image. Nowhere else.

Keep these quiet: docs pages (white, with one yellow item in the page list and one in the contents), section headings, buttons, and hover states. The contents list drawn as a line of stops is the only railway reference in the docs. The one unprompted movement is the trains drawing once on load; it's off when reduced motion is set. No train pictures and no railway puns in copy.

## Floor
- No sideways page scroll at 390px wide.
- A 3px ink outline on keyboard focus. Opening a page never moves focus.
- Nothing shifts when a grid starts, so give its container a height in CSS.
- Color never carries meaning alone: pair it with weight, a mark, or a word.
- Printing drops the navigation and uses light colors.
