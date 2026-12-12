# vonhac — Frontend Design Charter

Single source of truth for the look, feel and structure of `apps/web`. It consolidates `docs/redesign-v2.md` (Addendum C art direction) and `docs/architecture.md` (layers). Product intent: `docs/VISION.md`. Structure rules: `architecture.yml`.

## 0. Classroom tool (v4): what `/` mounts
Approved design: `docs/design/classroom-tool.md`. Both entries (`main.tsx` offline single file, `platform-main.tsx` on the site) mount `app/App` -> `pages/classroom`. The notebook, welcome screen and platform shells are **parked**: code and unit tests stay, they are not routed (see "Parked" below). Screens: `docs/screens/v4-*.png`.

**Look.** Calm, airy, watercolour but restrained: plain cream paper, dark ink, saturated pitch colours only on note heads, one red Play. Minimal Vietnamese text (icon plus at most one word; solfège Đô Rê Mi **Pha** Son La Si). Tokens live in `shared/styles/classroom.css` (`--paper`, `--ink*`, `--chrome*`, `--hl*`, `--play`, `--hit: 64px` grown to `clamp(64px, 6.6vh, 80px)` on tall screens); every rule is scoped under `.classroom-app`; `[data-contrast="high"]` (☰ > Tương phản cao) swaps the token set.

**Regions** (grid in `pages/classroom/classroom.css`; thin chrome so the score gets the height):
| Row | Slice | What |
|---|---|---|
| top (`--hit` + 6) | `widgets/top-bar` | mascot + title (opens Bài), Hoàn tác / Làm lại, Âm thanh, Bài, Thư viện, ☰ (Tương phản cao, Nốt to, Xuất tệp, Mở tệp, Hướng dẫn, Thông tin) |
| overview (38) | `widgets/overview-strip` | one chip per bar grouped by page; tap = go to page, drag = choose a range to play |
| stage | `widgets/score-view` | the paper: staff, lyrics lanes, rhythm rows with pictures; page arrows at the sides |
| dock (`--hit` x 1.2 + 12) | `widgets/dock` | value chips (drag or tap), dot, rest, rhythm-row instruments + add, Play, tempo, loop |
| piano (`clamp(56px, 10vh, 112px)`) | `widgets/piano-strip` | rainbow piano C3..C6, collapsible |
| over stage | `widgets/side-panel` | Âm thanh / Bài / Thư viện panels (`features/sound-settings`, `widgets/side-panel/SongPanel`, `features/library`) |
Stacking (plain z-index inside `.classroom`): top 6, side panel 5, dock 4, stage 3, overview and piano 2; toasts and dialogs above.

**Legibility over density** (`widgets/score-view/fit.ts`, unit-tested): the score is laid out at a virtual staff gap of 20 and scaled. Lyrics never below 18 px and the staff gap never below 14 px on a 720 px tall screen (scaled with the viewport height); two systems per page only when both fit at that floor (3 % tolerance), else one system per page, which may grow 30 % past the usual size cap, and page turns follow playback. Up to 4 bars per system; fewer when the floor would be broken. Quiet hints on an empty score: a dashed note head in the first empty bar and a faint "Lời 1" in an empty lyric lane. An open side panel narrows the stage (`--panel-w`), so the score re-fits beside it.

**Performance moment** (Play): the dock fades and sinks, the piano gives way to a slim strip of coloured key tops (26 px, rounded bottom) that lights up with the melody, the paper grows into the freed room (instant scale, one frame after the music is scheduled), the current bar is highlighted, notes glow, piano keys light, rhythm pictures bounce, pages turn by system group. All of it is DOM attributes (`data-on`, `data-lit`, `data-now`, `data-playing`) painted by CSS, or short-lived HTML copies animated with WAAPI; never a React render per note.

**Performance rules learned the hard way** (the 4x-throttled `@perf` e2e guards them):
- Every page is drawn once (`PageView`, memoised); a page turn changes `data-pos` (opacity only). Pages that are not live use `content-visibility: hidden`; the next page is warmed shortly after a turn.
- Never animate or toggle anything on an ancestor of the SVG text that is inherited (`visibility`, `pointer-events`, custom properties) or a transform: Chrome re-lays out every SVG `<text>` below a transform change. The grow on Play is therefore instant, and score text uses `text-rendering: geometricPrecision` so a scale change does not re-shape it.
- Bouncing pictures go into `.sv-fx` (`contain: strict`), never into the SVG.
- Never toggle an inherited property (`pointer-events`, `visibility`) on a parent of many elements at Play: the piano keys ignore presses in JS while playing instead. Static lists (piano keys) are built once so React never re-renders them.
- Audio (`shared/audio/band.ts`): the click only unlocks audio and flips the state; the band starts in the next task, the first note sounds `START_DELAY` (0.2 s) later, and the look-ahead ramps from 0.25 s to `LOOKAHEAD_SECONDS` (0.35 s) so no single step schedules a burst of voices. Track buses are made ahead of Play (`preparePlayback`) and the AudioContext is built while idle (`audio.prewarm`, suspended until a gesture). `window.__vonhacBand` counts sounds scheduled late; the `@perf` test asserts none, and no task over 100 ms from the Play click to the last note.

**Input.** Pointer events for mouse, touch and pen; 8 px threshold between tap and drag (`features/place-note/drag.ts`). Targets at least `--hit` (64 px); note heads about 48 px at 1080p. Keyboard: overview pages are buttons (Enter), the piano is one tab stop (← → move, Enter/Space play). The dot chip shows the dotted twin of the picked value and is hidden when the class may not dot it; a tap on a rhythm rest writes a hit. The library keeps unreadable entries and offers "Tải tệp gốc" (the raw file); titles wrap, never cut; a failed save warns again (at most every 10 s) and a score that could not be stored is not listed. Shortcuts (`app/shortcuts.ts`, ignored while typing; a control reached by keyboard keeps Space and the arrows, sliders always keep their arrows, a control only clicked does not): Space play/stop, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, ←→ select, ↑↓ pitch, 1-7 write Đô..Si after the selection, Shift+digit value, 0 or R rest, `.` dot, Delete, PageUp/PageDown, Esc.

**Parked** (not mounted, kept with their unit tests): `pages/{student,teacher,tv,design-system,proto-*,rainbow-piano}`, `app/platform`, the notebook slices `entities/{page,note}`, `features/{nb-place-note,nb-playback,build-pieces,pages-library}`, `widgets/{sketchbook-page,piano-dock}`. They build from `parked.html` (`dev:parked`, `build:parked:mock` -> `dist-parked-mock`) and are tested by `bun run e2e:parked` (projects `proto` and `platform`). The sections below describe them.

## 1. North star
A calm, airy **storybook-watercolour sketchbook on a meadow** that a 6-9 year old can use alone, with a teacher beside them. Minimal text (icons, colour, motion explain), big touch targets (main actions at least 56px, enforced by e2e), works offline, runs at 60 fps on weak school PCs.

## 2. Tokens
All tokens are CSS custom properties in `apps/web/src/shared/styles/`:
- `tokens.css`: fonts (`--font-display` Quicksand, `--font-body` Be Vietnam Pro), surfaces (`--surface-*`, `--bg-*`), ink (`--ink-*`), borders, brand (`--topic-primary` festival red `#c93b2b`, used only for Play and the mascot badge, `--color-star` gold), status (`--color-success`, `--color-danger`), type scale (`--text-h1/h2/body/label`, fluid with container units).
- `v2.css`: z-index layer tokens (`--z-*`), sky gradient, glass, spacing `--pad`, high-contrast overrides (`[data-contrast="high"]`), and all component styles.
- Note colours are musical, not decorative: Đô red, Rê orange, Mi yellow, Pha green, Son teal, La blue, Si violet (`noteColor` in `packages/core`). Pastel versions for surfaces (piano keys, tabs), saturated for notes.
Rule: no raw colours in components; reuse a token or the note palette.

## 3. Layers (stacking)
backdrop 0, flora 1, page 10, draw slot 12, music 14, overlay 20, chrome 30, popover 40, tooltip 50, drawer 60, dialog 70, toast 80, fx 90, drag ghost 95. Always use the `--z-*` token, never a number.

## 4. Components of the parked notebook (where they live)
| Region | Code | Notes |
|---|---|---|
| UI primitives | `shared/ui` | Button, IconButton, Segmented, Pill, Card, Popover, Dialog, Tip (tooltip incl. touch long-press) |
| Scenery | `shared/ui` Backdrop, Flora, Logo | decorative, pointer-events none, pause when hidden / reduced motion |
| Top bar | `widgets/top-bar` | cream translucent ribbon, level folder tabs (Lớp 1/2/3), icon buttons with tooltips, mascot badge |
| Pencil case | `widgets/pencil-case` | wooden box, tabs Ghép / Nốt (/ Vẽ later); jigsaw tiles, note tiles, colour pots |
| Sketchbook page | `widgets/sketchbook-page` | spiral-bound paper, staff or bead row, selection card (Nghe / Xóa), big round Play button |
| Piano dock | `widgets/piano-dock` | rainbow piano in a wooden case, collapsible, 1-3 octaves |
| Drawer | `widgets/drawer` | pages library, how to play, info; logo in header |
| Screens | `pages/welcome`, `pages/notebook` | welcome: mascot, title, three wooden picture frames; notebook: the workspace |
Icons: hand-drawn feel, ~2px stroke, rounded caps, warm dark-brown ink (Lucide geometry restyled). Label buttons with icon plus at most one word.

## 5. Interaction rules
- Pointer drag with an 8px threshold separates tap from drag (`shared/lib/drag`); tap also works everywhere (tap-to-snap, tap-to-place).
- Refusals are gentle: a sad-face toast, a wiggle on the full measure, a glow on the missing jigsaw piece (motion, not sentences).
- Everything is undoable; destructive actions ask once with a friendly dialog (`ConfirmHost`).
- Keyboard shortcuts exist for adults (undo/redo, delete, play, help `?`) and are ignored while typing.

## 6. Motion
Calm, spring-like, no harsh bounce. **Only `transform` and `opacity` animate.** Idle life (clouds, flowers sway, a butterfly, floating notes) pauses when the tab is hidden and stops under `prefers-reduced-motion`. Piano press/lit state is painted by CSS from `data-down` / `data-lit` attributes, never via React renders; particles are capped (14) and removed when done. A page-level 4x CPU-throttled e2e test guards against long tasks during playback.

## 7. Art direction ("sổ vẽ màu nước trên đồng cỏ")
- Backdrop: soft watercolour sky (pale blue to warm cream), sunlit meadow with wildflowers; painterly, low contrast, never busy behind the page. Raster art in `shared/assets/art`, inlined into the single file.
- Materials: paper grain, slightly wobbly edges, warm wood with brass hinges, cream paper. Red only for Play and the mascot.
- Mascot: round stitched badge with a singing bird (seasonal accessory slot). The class logo ("Team cô Thúy") appears on the welcome screen, drawer header, info panel and print sheet, not in the top bar.
- Welcome and compose screens follow `docs/reference/mockups/` as mood, not pixel specs.
- Music correctness beats the mockups: 4th degree is **Pha**, ledger line for C4, stem direction by position, beams only within a beat, correct measure totals, one time signature on the first row, a clef on each row, double barline only at the end.

## 8. Layout invariants (enforced by e2e)
No clipping or horizontal overflow at 1366x768, 1280x720, 1024x768 and 820x1180 for all three levels; main controls fully inside the viewport; every main action at least 56px; no console errors and no external requests in any test.

## 9. Structure (FSD)
`shared -> entities -> features -> widgets -> pages -> app`. New UI goes in the lowest layer that can own it: a reusable primitive in `shared/ui`, a user behaviour in a `features/<verb>` slice with an `index.ts`, a screen region in `widgets/<region>`. Slices of `entities/`, `features/` and `widgets/` never import each other; compose them in a page or app. See `AGENTS.md`.

## 10. Shells & components (platform prototype P0b, parked)
Three shells share one design system (`docs/platform-design.md` section 2): **student** (kids 6-9, tablet), **teacher** (laptop, calm and dense), **TV** (1280x720 projector). The clickable prototype lives behind a separate Vite entry and is not part of the offline build: `bun run dev`, then open `/proto.html` (hash routes `#/gv/...`, `#/hs/...`, `#/tv`; the "Bản mẫu" chip at the bottom right jumps between roles). Mock data is in `shared/mock`; nothing talks to a server. Screens: `pages/proto-teacher`, `pages/proto-student`, `pages/proto-tv`; router and chip: `app/proto`. Screenshots: `docs/screens/p0-proto-<role>-<screen>-<w>x<h>.png`.

### Density presets
Plain CSS custom properties on `[data-density]` (`shared/styles/shells.css`); every component reads `--sh-*`, so a component never hard-codes a size.
| Token | student | teacher | tv |
|---|---|---|---|
| `--sh-hit` (min target) | 56px | 36px | 64px |
| `--sh-fs` (body) | 20px | 14px | 34px |
| `--sh-fs-h1` | 38px | 24px | 76px |
| `--sh-pad` / `--sh-gap` | 28 / 22px | 24 / 14px | 48 / 32px |
| `--sh-radius` | 26px | 10px | 28px |
| `--sh-row` (table row) | 72px | 46px | 96px |
Teacher buttons reuse `Button` but are restyled flat under `[data-density="teacher"]` (primary = calm blue `#2f6f8f`; red stays reserved for Play, danger and the mascot). Student/TV keep the tactile lip.

### Components (`shared/ui`, import from `@/shared/ui`)
| Component | Use |
|---|---|
| `AppShell` | Fixed regions: `nav`, `topbar`, content (scrolls), `aside`, `tray`, `scenery`; sets the density and `backdrop` (`paper`, `scene`, `dark`) |
| `Sidebar` | Teacher navigation: brand, items with a note-colour accent (`NavItem`), account block at the bottom |
| `PageHeader` | Breadcrumb, h1, subtitle, one primary action |
| `DataTable` | Typed columns, sortable headers (`aria-sort`), clickable rows are ONE tab stop with Up/Down/Home/End, open row = `aria-current` (never `aria-selected` on plain rows), `loading` skeleton, empty slot |
| `Tabs` | WAI-ARIA tabs: one tab stop, arrows/Home/End move focus and selection |
| `Drawer` | Right panel for the "drawer" layer: focus trap, Escape/backdrop close, focus returns to the opener |
| `Dialog`, `ConfirmDialog` | Existing modal (focus trap); the teacher shell restyles only its buttons |
| `EmptyState` | Picture, one sentence, one action |
| `StatusChip` | Icon + word, tones `neutral/info/success/warning/danger/draft` (colour never carries meaning alone) |
| `StarRating` | 1-3 stars; radio group with arrow keys when `onChange` is given (clearing is the caller's explicit button); `suggestion` = faded read-only hint |
| `Avatar` | Animal in a coloured ring; 6 distinct animals x 7 ring tokens `--avatar-ring-N` = 42 unique looks, unique inside a class |
| `Tooltip` | Wraps ONE focusable control (gets `aria-describedby`): hover, focus or touch long-press, Escape hides |
| `StateGate` | Loading / empty / error / offline of a list screen (the prototype chip can force each state) |
| `Switch`, `QrPlaceholder` | Labelled on/off switch; deterministic fake QR for the prototype |
Icons come only from `shared/ui/icon.ts`, which re-exports `@vonhac/ui-icons` (contract `docs/contracts/icons.md`).

### Layering of information (where each thing lives)
- **Always visible:** sidebar, page title, the one primary action (top right), status chips.
- **One tap:** row click opens the detail (assignment inbox, class, song review), tabs, filters.
- **Contextual:** the action that belongs to the selected row or step (stars and comment next to the preview, step form next to the step list).
- **Drawer / dialog:** print QR cards (drawer), paste names (dialog), anything long or rare.
- **First time only:** none in the prototype; reserve for the coach marks of the student shell.

### Live (TV and student follow the teacher)
`shared/lib/live-channel.ts` mocks the future SSE with a `BroadcastChannel` (`useLiveHost` in the teacher tab, `useLiveFollower` in TV and student tabs; the last state is also kept in localStorage so a TV tab opened late still shows the right step). The teacher live panel owns the state: step, lock, scores, countdown, pushed assignment, "Cô đang gọi!".

### Reuse of the notebook app
Read-only notebook pages use the real `StaffView` (`interactive={false}`, wrapped in `.ro-staff` to hide the building sockets) and the TV "Đàn lớn" step uses the real `Piano`; both are exported from their widget `index.ts` for this purpose. "Vở sáng tạo", "Đàn cầu vồng" and "Làm bài" deep-link to `/` (the existing app).

### Decisions applied after the UX review (lead's calls, owner may override)
- **Colour:** teacher primary is calm blue (`--sh-primary`); red only for Play, danger and the mascot (student tiles use green/blue/orange/purple, "Cô đang gọi!" is amber). No raw hex outside the token blocks of `shells.css`.
- **Grading:** the system's star suggestion is only a label plus faded stars ("Gợi ý: 2 sao"), never pre-filled or saved. Keys: `1` `2` `3` stars, `A` accept the suggestion, `Enter` save and next. The inbox has tabs Chờ chấm / Đã chấm / Chưa nộp and ends on "Xong cả lớp!".
- **Live lesson:** locking is instant and reversible (full-screen picture overlay on every student screen); "Kết thúc tiết" asks first; clicker keys (arrows, PageUp/PageDown); the teacher panel shows the TV code and URL for a second device.
- **TV:** light theme by default (cream paper, dark ink), "Phòng tối" is the dark option (`data-tv-theme`); no step counter; class name only on "Chào lớp", clock only on the countdown; team bars are a % of their own track from a zero baseline.
- **Student identity:** class code is validated (3 letters + 4 digits) with picture errors; every screen on the way has a way back ("Sai lớp", "Không phải em") and the top bar has "Đổi bạn" for shared tablets.
- **Icons still wanted from `@vonhac/ui-icons`:** `day-bai` (push an assignment to student tablets), `len` / `xuong` (reorder; the prototype rotates `buoc-truoc` / `buoc-tiep`), `keo-tha` (drag handle), `goi-y` (a suggestion light-bulb), `dong` (close).

## 11. Platform shells (P1, parked: built from `parked.html`)
The prototype stays (`proto.html`). The real shells live behind a second entry, `apps/web/platform.html` -> `src/platform-main.tsx` -> `app/platform/PlatformApp`. The offline single file (`bun run build`) is unchanged: notebook and piano only, no teacher, TV or network code.

### Routes (history API, `shared/lib/router`, no dependency)
| Path | Shell |
|---|---|
| `/` , `/bai-co-giao`, `/bai-hat`, `/bo-suu-tap`, `/tiet` | student (`pages/student`); `/?ma=CODE` is the QR link (joins straight to the names) |
| `/vo` | the classroom tool (`app/App`), opened from the student home |
| `/dan` | the rainbow piano on its own (`pages/rainbow-piano`: big keys, free play, home link); it is not the notebook |
| `/gv`, `/gv/lop`, `/gv/lop/:id`, `/gv/{tiet-hoc,bai-tap,bai-hat,hoc-lieu,cai-dat}` | teacher (`pages/teacher`); the last five are "sắp có" empty states |
| `/tv/:code` | TV (`pages/tv`): connecting / live / ended / error (10 s without a snapshot) |
| `/thiet-ke` | design-system page (`pages/design-system`): tokens, three densities, all icons, components and states |
`installLinkInterceptor` turns plain `<a href="/...">` clicks into history navigation (modified clicks, `target`, `download`, `data-native` stay native). Unknown paths show a friendly "Không có trang này" with a way home (student and `/gv`).

**Base path is `/`**: the platform build is served from the site root (`base: '/'`, absolute asset URLs, `/api` on the same origin). A static host or reverse proxy must fall back to `index.html` for every path that is not a file or `/api`. Serving under a sub-path would need `base` and the router prefix changed together.

### API adapters (`shared/api`)
`VonhacApi` from `@vonhac/contracts`, two adapters, chosen at build time by `__VONHAC_API__` (vite `define`, see `vite.platform.config.ts`):
- `createMockApi()` (`shared/api/mock`, imported on demand): in-memory, deterministic seed (`seed.ts`: teacher, classes 2A3 / 1A1 / 3A2, class 2A3 has picture codes, student 1 code Mèo Cá Ốc sên Chim), contract parsers validate every request, live streams through `applyCommand` / `toPublicSession`. `window.__vonhacMock` (`startDemoLive(tvCode?)`, `command(cmd)`, `dropNext()` = a lost event, `stats()`, `reset()`; TV code `KHONGCO` never exists) drives the TV and student streams in demos and e2e.
- `createHttpApi(base)`: fetch with `credentials: 'include'` and `redirect: 'manual'` (an Access login redirect is an expired session: `unauthenticated`, and the teacher shell shows "Phiên đăng nhập hết hạn" with a reload button), plus `EventSource` (closed after `ended`; `onStatus('closed')` when the browser gives up, so the TV says "not found" at once). Every response is parsed with the contract parser; failures are `ApiCallError` (`HttpCallError` keeps the status, only 501 means "sắp có"; a dead network is `internal` with message `network`, see `isNetworkError`).
Screens read data with `useQuery` (loading / ready / error / offline) and render it through `StateGate`.

### Scripts (`apps/web/package.json`)
`dev:platform`, `build:platform` -> `dist-platform`, `preview:platform`: the classroom tool for the site. Parked shells: `dev:parked`, `build:parked:mock` -> `dist-parked-mock` (used by the `platform` project of `e2e:parked`, served on :4175).

### Student shell notes
Join -> names -> 4-animal code (only if the class requires it) -> home (assignments card on top, 2x2 tiles). The tablet polls `hsLive` every 15 s and opens the student stream only while a lesson runs; "Cô đang gọi!" and the lock overlay follow it. A server that answers `internal` for assignments (not built yet) shows "sắp có", not an error.

### Teacher shell notes
Classes are fully wired: list / create / rename / delete (confirm), roster paste with a `planRoster` preview, rename and remove a student, picture-code switch, issue or reset a code (shown once, kept in memory to print on the cards), print QR cards (drawer preview; `PrintSheet` is portalled into `<body>` and `body.t-printing` hides the rest in `@media print`). QR codes are real: `shared/lib/qr` is a pure encoder (byte mode, level M, versions 1 to 10; Reed-Solomon, format and version bits pinned by known vectors, decoded with zbar for every version) drawn by `shared/ui/QrCode`; printed at 2.8 cm. Cards show the class code and the site host on separate lines.
