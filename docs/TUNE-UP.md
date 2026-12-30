# Tune-up record

What a pass over the whole codebase looked for, found, and left alone. Read it before the next one, but
form your own view first: conditions change, and so do the reasons below.

## December 2026 (after 0.15.0)

### What we expected, and what was true

| We expected | It turned out |
| --- | --- |
| The render loop would hold the waste | It was in good order. The waste was in work around it: the header checkbox, auto height, and overlays read every row, or repeated themselves, on each render. |
| Slow pastes were a speed problem | They were a correctness problem. The grid sorted after each cell, so later cells landed on the wrong rows. One refresh at the end fixed both. |
| Sorting is slow because comparing is slow | Reading was slow: the value of both rows was read again for each comparison. |
| Tests covered the React wrapper | They covered its parts. The first test that mounted the real thing found a crash that had shipped since 0.9.0. |
| Reading a row once for its totals is always the same | It isn't for a `valueGetter` that uses its group's total. A reviewer who hadn't written the change found that; our random comparison had no such getter until then. |
| The architecture page described the code | It described the plan from before the code. |

### What changed, measured the same way before and after

Times are from a shared machine, which was busier for the second set. Treat small differences as none.

| | Before | After |
| --- | --- | --- |
| Paste 300 cells into 100,000 sorted rows (Chrome) | 316 ms | 13 ms |
| Update 1,000 of the rows without `getRowId` (Chrome) | 285 ms | 19 ms |
| Autosize 100 columns (Chrome) | 86 ms | 35 ms |
| Jump to unmeasured auto-height rows (Chrome) | 36 ms | 33 ms |
| Sort 100,000 rows by a number (jsdom) | 264 ms | 64 ms |
| Totals and pivot over 100,000 rows (jsdom) | 319 ms | 93 ms |
| Core package: files, download, unpacked | 523, 640 kB, 3.25 MB | 157, 256 kB, 1.0 MB |
| Core bundle, compressed | 90.3 kB | 90.9 kB |
| Build | 5.4 s | 3.5 s |
| Type check: core, react, site | 3.8, 2.8, 9.0 s | 3.4, 2.6, 7.7 s |
| Functional tests | 7.0 s, 829 tests | 6.3 s, 860 tests |
| Performance tests | 5.0 s | 5.7 s |
| Site build | 6.2 s | 6.3 s |

An earlier run on a busier machine showed the auto-height jump more than twice as fast. A quieter run
didn't, so count it as unchanged. The bundle grew a little, and the performance tests are slower: they now take the median of several
passes, so that a busy machine rarely fails them. On a developer's machine their time limits are looser than
before (100 and 140 ms, as CI already had), and their checks of what is rendered are stricter. We didn't measure memory, Firefox, or
Safari.

Scrolling, measured afterwards on a quiet machine with real wheel events, doesn't depend on the number
of rows: about 4 ms of main thread work per frame with 10,000 rows and with 1,000,000. On a processor
slowed four times it is about 18 ms for both, or 30 to 40 frames per second. If someone works on that,
style, layout, and paint cost more than the grid's own code. Repeat it with
`node apps/site/scripts/measure-scroll.mjs`.

### What holds the gains

- `rows/oneRefresh.test.ts` and `interaction/multiCellEdits.test.ts`: one refresh per action.
- `render/repeatedWork.test.ts`: how often rows are read and measured.
- `scripts/check-package.mjs`, in CI: no tests or source maps in the packages, and a size limit.
- `noUnusedLocals` in the shared TypeScript settings.
- The speed of sorting and totals has no check, only a comment in `rows/stages.ts`.

### What we decided against

- **Reading each cell's value only when something asks for it.** The survey rated the gain low.
- **One helper for mounting renderers, one for drags, one for sending events.** The copies look alike and
  change for different reasons.
- **Merging the infinite and server-side row models.** They share a block cache in spirit, but
  the second is a tree of them. A shared base would have to know about both.
- **Splitting the bundle.** The most an application could leave out is 18.6 kB.
- **Source maps with the sources inside.** They give back most of the saving.
- **Reordering CI.** A push is live in about two minutes, and the tests rightly come first.

### Signs that another pass would pay

- A new kind of row model, or a feature that adds its own loop over every row.
- The bundle check fails, and no single feature explains it.
- The same bug has to be fixed in both server row models.
- The functional tests take more than about 15 seconds.
