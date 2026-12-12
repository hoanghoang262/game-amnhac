# Kiến trúc / Architecture

Bun workspace monorepo. Rules live in `architecture.yml` and are enforced by `.dependency-cruiser.cjs` (`bun run depcheck`) and `tests/guards`. The app is a single-file offline build (React 19 + Vite + vite-plugin-singlefile).

## Workspaces
```
packages/contracts   pure: stored page format (versioned, parseStoredPage), Library/Prefs types + sanitizePrefs, API DTOs
packages/core        pure: music logic and notation layout (imports contracts only)
apps/web             React app, Feature-Sliced Design, builds the classroom tool twice: apps/web/dist/index.html (offline single file, `main.tsx`) and apps/web/dist-platform (`platform-main.tsx`, served by apps/api); parked notebook/platform shells build from `parked.html`
apps/api             Bun + Hono modular monolith (identity, classroom, live) + SQLite; serves the web build; see "apps/api" below
```
Dependency direction: `contracts ← core ← apps/web`, `contracts ← apps/api`. Apps never import each other.

### apps/api (`@vonhac/api`)
`src/main.ts` is the only file importing `bun:*`: it loads config, opens `bun:sqlite`, migrates and exports `{port, fetch, idleTimeout}`. Everything else is runtime-neutral, so vitest runs it under Node with `node:sqlite` (`src/testing/harness.ts`); repositories depend on the small `SqlDb` interface (`src/db/sql.ts`), never on a driver.
| dir | role |
|---|---|
| `config` | `loadConfig(env)`: `VONHAC_ENV` (default production), `PORT`, `VONHAC_DB`, `VONHAC_WEB_DIR`, `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`, `SESSION_SECRET`, `VONHAC_TEACHER_EMAILS`, `VONHAC_TRUSTED_PROXIES`, `VONHAC_HOST`, `VONHAC_ORIGIN`, dev-only `VONHAC_DEV_TEACHER_EMAIL`; production fails fast |
| `db` | `SqlDb`, `transaction`, append-only `MIGRATIONS` (version in `PRAGMA user_version`), WAL + foreign keys (end-of-year cascade) |
| `http` | `HttpError` -> contract `ApiError` status, `readBody` (contract parsers), CSRF (same-origin `Origin`, JSON body), static files with SPA fallback, 501 stubs for modules not built (assignments, songs, doodle) |
| `lib` | CSPRNG ids/codes, HMAC signer, scrypt for picture codes, in-memory rate limiter |
| `modules/identity` | teacher: Cloudflare Access JWT (RS256, JWKS cache) then `TeacherDirectory` allow-list (401 no identity, 403 not a teacher); student: class code, pick, picture code, signed `vonhac_hs` cookie |
| `modules/classroom` | classes, roster paste (`planRoster`, `nextAvatar`), students, picture codes, end-of-year cascade; every query scoped by teacher |
| `modules/live` | lessons (minimal CRUD), live sessions, `applyCommand`, in-memory `LiveHub`, SSE (`state` snapshot first, per-connection `seq`, heartbeat) |
`Cf-Connecting-Ip` is trusted only from `VONHAC_TRUSTED_PROXIES` peers (main.ts passes the TCP peer in). Student sessions carry a picture-code generation, so a reset ends them; a class that requires codes rejects students without one. Open SSE streams are capped per address and per student; wrong picture codes lock a student for 10 minutes after 5 (trade-off in `deploy/README.md`). `bun run --cwd apps/api test:bun` runs a smoke test on the real `bun:sqlite`. `app.ts` is the composition root. Gate: every `/api/gv/*` and every path starting `/gv` needs a valid Access identity on the teacher list.

### packages/core (`@vonhac/core`, one barrel `src/index.ts`)
`music/`: pitch, timesig, note, piece (jigsaw `Build`), build (rules), edit (copy/paste/transpose), levels, staff, keyboard, pianoLayout, timeline (`rangeTimeline`: from/to/count-in), serialize (`parsePage` = contracts structural check + level rules). `notation/`: layout maths, beams, metrics, Bravura glyph paths. No clock/random: note ids come from a counter.

### packages/contracts (`@vonhac/contracts`)
`primitives` (LevelId, TimeSig, Ticks), `page` (format v2 + v1 migration input, limits, `parseStoredPage`), `library` (saved pages), `prefs` (Prefs, defaults, sanitize), `api` (HealthResponse, `VonhacApi`), `identity`, `classroom`, `roster`, `lesson`, `live` (commands, public live view), `assignment`, `song`, `catalogue`, `routes`, `validate` (shared parsers).

### Parsing pipeline (stored page -> `NotebookPage`)
Two stages, always in this order:
1. **Structure** (`contracts.parseStoredPage`): kind, version, level id, time signature, measures array and count, build shape, and every note's shape (object, duration is 1/2/4, pitch is an integer or null). v1 pages are padded to whole rows.
2. **Level rules** (`core.parsePage`): time signature allowed at the level, pitch in the level's range and a natural, duration allowed by the level's palette, measure capacity, clef/time-signature pieces present, bead-row slot counts.
Consequence: when a file has several faults, a structural fault is reported before any level-rule fault (for example a bad duration in measure 1 wins over an overflow in measure 0). The four double-fault cases are pinned in `packages/core/src/music/serialize.test.ts`.

### apps/web/src (FSD; alias `@/` = `apps/web/src`)
| layer | slices / segments |
|---|---|
| `shared` | `ui` (Button, Dialog, Popover, Tip, Backdrop, Flora, FxLayer, Toaster, ConfirmHost, Logo; app code imports them from `@/shared/ui`), `assets` (art, brand), `styles` (tokens.css, v2.css), `audio` (engine = Web Audio adapter, scheduler, transport, preview, instrument list), `lib` (generic drag, fx, toast, confirm singletons), `settings` (prefs store), `storage` (thin adapter: read/validate/write the library over a KV), `api` (HTTP and mock adapters of `VonhacApi`), `mock` (in-memory data for the mock build) |
| `entities` | `score` (editor store: undo/redo, selection, tool, mutes, fx events; library storage, session and autosave). Parked: `page`, `note` |
| `features` | `place-note` (tap, drag from the dock, keyboard entry), `edit-note` (note handle), `rhythm-edit`, `lyrics-edit`, `playback` (timeline -> band, playhead events), `library` (new/open/duplicate/delete, file export/import), `sound-settings`. Parked: `nb-place-note`, `nb-playback`, `build-pieces`, `pages-library` |
| `widgets` | `top-bar`, `overview-strip`, `score-view` (paper, `fit.ts` legibility rules, playback DOM fx), `dock`, `side-panel` (+ SongPanel), `piano-strip` (widgets never import each other; pages compose them). Parked: `sketchbook-page`, `piano-dock` |
| `pages` | `classroom`. Parked: `student`, `teacher`, `tv`, `design-system`, `proto-*`, `rainbow-piano` |
| `app` | `App.tsx` (classroom shell, panels, hosts), `shortcuts.ts`; `platform/` (parked platform router, `PlatformApp`) |

The audio engine is I/O (Web Audio), so it lives in `shared/audio`. Its testable parts stay pure: the `Scheduler` takes an injected clock/sink and interval functions (`scheduler.test.ts`), and `engine.test.ts` drives the engine through a fake context.

## Layers of the parked notebook (z-index tokens in `shared/styles/v2.css`; the classroom tool's stacking is in `docs/frontend/DESIGN.md` section 0)
| token | value | what |
|---|---|---|
| backdrop | 0 | `shared/ui/Backdrop` (meadow raster, waves, drifting notes) |
| flora | 1 | corners / vines (`shared/ui/Flora`, page corner images) |
| page | 10 | `pages/notebook` > `widgets/sketchbook-page/Page` (paper) |
| draw | 12 | `.layer-draw[data-slot="draw"]` empty slot: the drawing pen layer plugs in here |
| music | 14 | `.composition`: `StaffView` or `BeadRow` (staff, pieces, notes) |
| overlay | 20 | `SelectionBar`, ghosts/sockets live inside the SVG |
| chrome | 30 | top bar, piano dock |
| popover 40 / tooltip 50 | | `shared/ui/Popover`, `Tip` |
| drawer 60 / dialog 70 | | `widgets/drawer`, `pages/welcome`, coach marks, `ConfirmHost` |
| toast 80 / fx 90 / ghost 95 | | `Toaster`, `FxLayer`, `widgets/drag-ghost` |

## Data flow (classroom tool)
Pointer or key -> `features/*` (pure `core/score` edits) -> `entities/score` `apply`/`commit` (refusal: fx wiggle + toast) -> `useEditor` selectors -> React. Autosave (`entities/score` `startAutosave`) watches `rev`. Playback: `core` timeline -> `shared/audio` band -> playhead events (`features/playback` `subscribePlayhead`) -> DOM attributes in `score-view`, `overview-strip`, `piano-strip`.

## Data flow (parked notebook)
Pointer -> `shared/lib/drag.beginPress` (tap vs drag) -> drop handlers (registered by StaffView/BeadRow) -> `features/place-note` / `build-pieces` -> `entities/page` `actions.*` (pure `core` checks) -> store -> React. Autosave (`features/pages-library`) subscribes to the store. Playback: `core.rangeTimeline` -> `shared/audio` `Scheduler` -> `AudioEngine`; lit keys go to the piano through `subscribeLit` (DOM data-attributes, no React render).

## Piano performance rule
Press/lit state = `data-down` / `data-lit` on the key element; CSS paints it (transform/opacity). Pointer listeners are native; particles are short-lived DOM nodes (at most 14 at once) animated with the Web Animations API and removed when done. `window.__pianoLatency` records pointer-event -> `noteOn` returned (ms).

## Drawing pen (next node)
Tray tabs are the `TRAY_TABS` array in `widgets/pencil-case/PencilCase.tsx`; `appState.trayTab` already allows `'draw'`; `pageMode: 'music' | 'draw'` exists; the drawing layer mounts in `.layer-draw`.

## Tests and checks
`bun run check`: biome (lint+format) -> `tsc -b` (all projects) -> dependency-cruiser -> vitest (one run over `packages/*`, `apps/*`, `tests/guards`). `bun run e2e`: build, then Playwright in `apps/web/tests/e2e` (headless Chromium via `CHROMIUM_PATH`, default the cached headless shell). The suite serves the built single file with `vite preview` on 127.0.0.1:4173 (a file:// origin loses localStorage writes on an immediate reload under CPU load); one test, `offline.spec.ts`, still opens it from file:// to prove it runs offline. `bun run e2e:parked` runs the parked prototype and platform shells.
Note: dependency-cruiser does not support TypeScript 7's API, so it parses with swc (`parser: "swc"`); it prints a harmless `missing-tsc-transpiler` notice.
