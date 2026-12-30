# Architecture

How the grid fits together, and the rules that keep it fast. For what a file does, read the comment
at its top. For why the big choices were made, read `DECISIONS.md`.

## Where things are

```
packages/core/src
  grid.ts        Builds every part, connects options to them, and takes them down
  gridApi.ts     The public API: thin calls into the parts
  context.ts     GridContext, and the interface of each service on it
  types/         Every public type. The API reference on augrid.dev is generated from it
  columns/       Column definitions, state, widths, groups, and generated pivot columns
  rows/          The three row models behind IRowModel, and the client model's stages
  values/        Reading, formatting, and parsing one cell's value
  render/        The DOM: page structure, rows, header, overlays
  interaction/   Focus, selection, ranges, editing, clipboard, drags, menus
  features/      Filters, sort, undo, find, export, sparklines, side bar, and the rest
  style/         Base CSS as a string, themes, densities
packages/react/src   <AuGrid>, and the adapter that renders React components through portals
apps/site            augrid.dev: documentation, reference, and demos
scripts/check-package.mjs   Checks what npm would serve
```

Tests sit next to the code they test. In `src/test`, `mountGrid.ts` mounts a real grid in jsdom, and
`mockContext.ts` builds a context without a renderer. Prefer the real parts to stand-ins.

## One context per grid

`Grid` creates a `GridContext` (`ctx`) and passes it to every part. Parts find each other through it,
so there is no shared state between grids on a page. The order in the `Grid` constructor matters:

1. Options, events, API, values, columns
2. Sort and filters, because the row model asks for them
3. The row model and the renderer
4. Selection, focus, editing, and the other services
5. `initialState`, then `rowModel.start()`, then the state's expanded groups and page, which need rows

Row models implement `IRowModel`. A method that only some models have is optional there, and callers
use `?.`. Don't cast to a specific model.

## From a change to the screen

```
option, API call, or input ─► the part that owns it ─► rowModel.refreshModel(step)
                                                          │ runs the stages from `step` on
                                                          ▼
                                   modelUpdated event, then ctx.scheduleRender() ─► one render per frame
```

- `OptionsService.update()` calls `Grid.onOptionsChanged` with the changed keys. An option that has to
  act while the grid is running needs a line there. Options that are read when used need none.
- A part that must act calls the other directly, as sorting calls `rowModel.onSortChanged()`. Everyone
  else listens to events. The same event reaches `addEventListener` and the `onXxx` option.
- `scheduleRender()` can be called any number of times per frame. `renderNow()` does the work.

### The client model's stages

`group → filter → aggregate (and pivot) → sort → flatten`, in `rows/stages.ts` and
`clientSideRowModel.ts`. A refresh starts at the first stage a change affects, and runs the rest. A
`valueGetter` belongs to the application and can be slow, so sorting reads each value once, not once
per comparison. Totals read a field once, but run a getter at each group level, because it can use the
totals of the groups below.

`hold(fn)` keeps the displayed rows still while `fn` runs, then refreshes once from the earliest stage
anyone asked for. Use it for any action with several changes, such as a paste. Without it, rows move
between two writes and the second one lands on the wrong row. Work that needs the new rows goes in
`whenRefreshed(fn)`.

The infinite and server-side models load blocks, and leave sorting and filtering to the server.
`getRow()` can request a block, so use `peekRow()` when you only want to look.

## Editing

Paste, cut, fill, and Delete write through `EditingService.commitValue()`: check that the cell is
editable, parse, validate, then write. An open editor takes the same steps, but can stay open with a
message. A new way to change a cell has to use it too, inside
`batch()`, which gives the changes one `batchId`, one undo step, and one refresh.

With `readOnlyEdit`, and always for totals on group rows and pivot cells, nothing is written. The grid raises
`cellEditRequest` and shows whatever data comes back.

## Rendering

- Only the rows and columns in view, and a few more, are in the DOM. Rows are recycled: an element
  stands for a different row after a scroll, so never keep one as a stand-in for a row.
- A row has up to three elements: pinned left, center, and pinned right.
- The center viewport is the only thing that scrolls. Header, pinned parts, and pinned rows follow
  with transforms.
- Each cell remembers what it last drew, and writes to the DOM only when an input differs. If you add
  something that changes a cell's look, add it to the inputs that `CellCtrl` compares.
- Framework components mount in an element of their own. The grid removes that element whole, because
  the framework unmounts later and has to find its nodes in place.

`data-au-row-id`, `data-au-row-index`, `data-au-col`, and `data-au-header-col` are public. Applications
use them to find the row and column of an element.

## Performance rules

1. No layout reads while rendering. Sizes come from the column and row models, and from a
   `ResizeObserver`. The exceptions measure on purpose: autosize and auto height, in one pass
   each, and placing a popup editor.
2. No listeners on cells or rows. Listen on a container and find the cell from the event.
3. No work that reads every row on each render. Do it when the rows change, and keep the result.
4. No allocations per cell on the scroll path.
5. `textContent`, never `innerHTML`, for anything that comes from data.

`src/test/*Perf.test.ts` guards the time per frame, with generous limits because a shared machine is
noisy. `render/repeatedWork.test.ts` and `rows/oneRefresh.test.ts` count work instead, so prefer that
kind of test for a new rule.

## Styles

Colors, fonts, and the sizes people want to change are `--au-*` variables. `style/baseStyles.ts` is injected once per document or
shadow root, and a grid's theme is set as variables on its own element. Menus open inside
the grid. Tooltips and drag images live at the end of `<body>`, so `carryTheme()` copies the theme to
them.
