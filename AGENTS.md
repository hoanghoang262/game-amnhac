# vonhac — Agent & Engineering Rules

Read [architecture.yml](architecture.yml) and [docs/architecture.md](docs/architecture.md) before changing code.
For web UI work also read [docs/frontend/DESIGN.md](docs/frontend/DESIGN.md); product intent is in [docs/VISION.md](docs/VISION.md), status in [docs/roadmap.md](docs/roadmap.md).

## Core invariants (mechanically enforced by `bun run check`)
1. **Rings:** `packages/contracts` and `packages/core` are Ring 0: pure, no I/O, no framework, no Node built-ins, no clock, no randomness (`Date.now`, `Math.random`, `fetch`, `crypto`, `window`, `document`, `localStorage`... are banned; tsconfigs keep `types: []` and no DOM lib; guard test `tests/guards/architecture.test.ts` plus dependency-cruiser). `contracts` never imports `core`; `core` may import `contracts`.
2. **Apps:** `apps/web` imports workspace code from `contracts` and `core` only; `apps/api` from `contracts` only; the two apps never import each other. Only `apps/web` imports React; only `apps/api` imports Hono or `bun:*`.
3. **Web = Feature-Sliced Design:** `shared → entities → features → widgets → pages → app`; a layer imports only lower layers. Slices inside `entities/`, `features/` and `widgets/` never import each other (compose them in a page or app). A slice's `testing.ts` is for its own `*.test.ts` files only. A slice is imported from outside only through its `index.ts` (`@/features/playback`, never `@/features/playback/playback`). `@/` = `apps/web/src`.
4. **Stored format is versioned and lives in `contracts`** (`parseStoredPage`, `FORMAT_VERSION`). Changing the shape means a new version plus a migration and a test.
5. **Offline first:** `bun run build` must still produce ONE self-contained `apps/web/dist/index.html` (no network at runtime; every e2e test fails on an external request).
6. **Zero behaviour/visual drift in refactors:** unit tests and e2e assertions are the contract; do not weaken a test or a guard to make a change pass.
7. Kids-first UI: minimal text, Vietnamese solfège (Đô Rê Mi **Pha** Son La Si), only `transform`/`opacity` animate, respect reduced motion.

## Where to look
| Need | Go to |
|---|---|
| Pitch, staff mapping, measures, levels, building rules, timeline, edit ops, notation layout | `packages/core/src/music`, `packages/core/src/notation` |
| Score format v3 (`score.ts`), classroom library keys (`scoreLibrary.ts`), old page format, prefs, API DTOs | `packages/contracts/src` |
| Score editing, presets, timeline, lyrics/syllable text, score layout | `packages/core/src/score`, `packages/core/src/notation/scoreLayout.ts` |
| Audio engine (Web Audio), look-ahead scheduler, transport | `apps/web/src/shared/audio` |
| UI primitives, art assets, CSS tokens (`tokens.css`, `v2.css`), toasts/fx/drag/confirm singletons, prefs store, library storage | `apps/web/src/shared/{ui,assets,styles,lib,settings,storage}` |
| Classroom tool (what `/` mounts; design in `docs/frontend/DESIGN.md` section 0) | `apps/web/src/app/App.tsx`, `app/shortcuts.ts`, `pages/classroom` |
| Open score: editor store (undo/redo, selection, tool, mutes), library storage + autosave | `apps/web/src/entities/score` |
| Behaviours: place-note (tap/drag/keyboard), edit-note (handle), rhythm-edit, lyrics-edit, playback, library, sound-settings | `apps/web/src/features/*` |
| Screen regions: top-bar, overview-strip, score-view (paper, fit rules, playback DOM fx), dock, side-panel, piano-strip | `apps/web/src/widgets/*` |
| Parked (not mounted, kept with tests): notebook slices (`entities/{page,note}`, `features/{nb-*,build-pieces,pages-library}`, `widgets/{sketchbook-page,piano-dock}`), platform shells | `parked.html`, `src/parked-main.tsx`; e2e: `bun run e2e:parked` |
| HTTP API: `config`, `db` (migrations), `http`, `lib`, `modules/{identity,classroom,live}`, `app.ts` composition root, `main.ts` (only `bun:*` user) | `apps/api/src` |
| Deploy to CT 30023 (provision, ship, rollback, unit, env example) | `deploy/` (`deploy/README.md`) |
| Site entry (`build:platform`, mounts the classroom tool); parked shells | `apps/web/src/platform-main.tsx`; `app/platform`, `pages/{student,teacher,tv,design-system}`, `shared/{api,mock}` |
| e2e tests (Playwright, built single file) | `apps/web/tests/e2e` |
| Architecture rules | `architecture.yml`, `.dependency-cruiser.cjs`, `tests/guards` |
| Art sources and prompts | `art/` |

## Commands
```bash
export PATH="$HOME/.bun/bin:$PATH"
bun install
bun run dev          # web dev server (vite)
bun run check        # lint + typecheck (tsc -b) + depcheck + unit tests (vitest, all workspaces)
bun run dev:platform # site build of the classroom tool, dev server
bun run dev:api      # API dev server (dev teacher identity, port 4000)
bun run build        # single-file offline app -> apps/web/dist/index.html
bun run build:platform # site build (classroom tool) -> apps/web/dist-platform (served by apps/api)
bun run test:bun     # API smoke test on the real bun:sqlite (part of check)
deploy/ship.sh       # build:platform + ship to CT 30023 (--rollback to undo); first time: deploy/provision.sh
bun run e2e          # build, then Playwright on the classroom tool (projects main + @perf)
bun run e2e:parked   # parked notebook prototype + platform shells (projects proto, platform)
```
Playwright uses the cached headless shell; override with `CHROMIUM_PATH`. It serves `apps/web/dist` over http (`vite preview`, port 4173); do not switch the suite back to file:// (flaky localStorage reloads). `bun run format` applies Biome fixes.
Workspace deps use `workspace:*`, so install with Bun. After install, lint, typecheck, depcheck and test also run through `npx`/`npm run`, and Vite/Playwright run under Node (`npm run -w @vonhac/web build`).

## Verification before claiming done
`bun run check` must pass; for any UI-visible change also `bun run e2e` (all green) and a look at a screenshot.
