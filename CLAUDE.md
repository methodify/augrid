# AuGrid

Free, MIT, framework-agnostic high-performance data grid (enterprise-grid class). Monorepo:
`packages/core` (@augrid/core, zero deps), `packages/react` (@augrid/react),
`apps/site` (augrid.dev).

Read `docs/PRODUCT.md` (scope) and `docs/ARCHITECTURE.md` (module map, interfaces,
performance rules) before changing core.

## Commands

- `pnpm test` — vitest run (jsdom). `pnpm test:watch` to iterate.
- `pnpm typecheck` — tsc across packages. Run before considering any change done.
- `pnpm build` — build packages. `pnpm check:package` — check what npm would serve.
- `pnpm --filter site dev` — augrid.dev (`apps/site`). `pnpm --filter site build` also
  checks every link. Read `apps/site/WRITING.md` and `apps/site/DESIGN.md` before
  changing it. A push to main deploys it.

## Hard rules

- Push to origin after landing a feature/fix. External consumers
  track the remote and file issues against what they can see — unpushed work
  doesn't exist for them. Update the pages in `apps/site` with every change to public
  behavior. Keep README/PRODUCT.md scope claims in sync with what
  actually shipped (a consumer read "not built now" and filed for an existing feature).
- Releases: bump versions, CHANGELOG section, tag `vX.Y.Z`, build, `pnpm pack`
  both packages, GitHub Release with the tarballs attached, then
  `npm publish --access public` both (org @augrid; core first, then react).
  A bare git tag is NOT consumable (source-only monorepo). Verify by
  npm-installing FROM THE REGISTRY in a scratch project and importing both
  packages in DOM-less Node — never skip this smoke test.

- Core has ZERO runtime dependencies. Never add one.
- Strict TS; no `any` in public types (internal casts allowed sparingly).
- Render path: no layout reads, no per-cell listeners (delegate at containers), no
  per-frame allocations in hot loops, `textContent` over `innerHTML`.
- All modules receive `GridContext` (`ctx`) — no module-level mutable state; multiple
  grids per page must be independent.
- Every public event/option/API method gets typed definitions in `src/types/`.
- Logic-first: pipeline/interaction logic must be testable without DOM; DOM code thin.
- Unit tests live next to code as `*.test.ts`.
- Release checklist gotcha: @augrid/react's peerDependencies range on
  @augrid/core must be bumped IN THE SAME commit as a version bump that
  leaves the range (found when v0.2.0's react tarball still pinned <0.2 and
  npm refused the install). The release URL smoke test catches this — never
  skip it.
- Binary/spec formats (xlsx): structural validation is necessary but NOT
  sufficient. Lenient readers (openpyxl) accept files Excel repairs. Validate
  by diffing against a known-good producer's output for the same feature, and
  encode the consumer's semantic rules as tests (e.g. xlsx `activePane` must
  name a pane the split creates; sheet names must be unique). And "opens
  cleanly" is STILL not sufficient — the feature must visibly work: native
  sparklines opened without complaint but plotted blank because Excel ignores
  hidden rows/cols unless `displayHidden="1"`. Human eyes on real
  Excel's rendering are part of the release check for any new xlsx feature.
