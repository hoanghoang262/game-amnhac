# Redesign v2 — "ít chữ, nhiều hình, có chiều sâu"

Owner feedback (2026-12-11), verbatim intent:
- Too much text on screen. Show **smart, minimal information; more visuals**.
- Clear layout **with depth / hierarchy**. Show **only the interactions needed right now**; hide the rest in layers: tooltips, side panel (drawer), popovers, contextual UI.
- Current style looks **cramped and dull ("bí")**. The piano looks **one‑colour**.
- Use the class logo (`apps/web/src/shared/assets/brand/logo-*.webp`, favicon-64.png: "Trường Tiểu học Lê Chân · Lớp học Âm nhạc · Team cô Thúy").
- **Many more music‑note animations, more visual**.
- Make it the **friendliest possible** for 6–9 year olds and their teacher.

Everything in docs/spec.md still holds (music rules, levels, data, offline single file, a11y, Vietnamese) unless changed here.

## Text budget (hard rule)
- No instructional sentences on the main screen. Allowed: the app name, level names, ≤2‑word labels under big icons, the page title, numbers.
- Every explanation moves to: tooltip (hover on desktop, long‑press on touch, also on keyboard focus), the side panel, or the one‑time onboarding.
- Empty states are pictures + motion (e.g. an animated hand dragging a glowing note onto the staff) with at most 3 words ("Kéo nốt vào đây").

## Layers (progressive disclosure)
1. **Always visible (primary):** level switch, note palette, composition, a big round Play button, the piano.
2. **One tap away (secondary), icon buttons with tooltips:** undo, redo, record‑from‑piano, metronome, loop, tempo (popover with a tortoise↔rabbit slider), note colours.
3. **Contextual:** trash appears only while dragging; delete/move controls appear only around a selected note (small floating mini‑toolbar next to it); measure +/- and time signature in a "page settings" popover (gear) on the right page.
4. **Side panel (drawer from the right, tabs):** Các trang (pages, examples, export/import, print), Cách chơi, Thông tin học liệu. One icon button in the top bar opens it.
5. **First run only:** a welcome splash (big logo, app name, three big illustrated level cards to choose from) then 3 coach‑mark bubbles pointing at palette → page → Play. Never shown again (localStorage flag), reachable from the side panel.

## Visual direction
- **Depth:** a soft pastel sky/garden backdrop (echo the logo: rainbow staff lines waving, sparkles, flowers), the notebook as a floating object with real shadow and slight perspective; secondary controls as floating glassy/paper chips. Generous spacing — it must breathe.
- **Colour:** the 7 note colours are the visual language everywhere (palette, beads, noteheads option, piano, particles). Keep the sibling app's warmth (cream paper, festival red accents, Quicksand/Be Vietnam Pro) but brighter and more joyful.
- **Logo:** round badge in the top bar (~44px, with a subtle idle wobble/shine), large on the welcome splash, in the side panel header, favicon, print header.
- **Icons over words:** lucide‑react or original SVG; each icon button has an aria‑label and tooltip.

## Piano — "đàn cầu vồng"
- White keys get their note colour (a colour band or gradient towards the bottom, plus a coloured note‑name circle); black keys glossy dark with highlight.
- Pressed / played key glows in its colour, dips with depth, and **emits a note particle** (♪ in the key colour) that floats up and fades.
- Octave groups subtly separated; middle C marked by a small star.
- Label mode, colour toggle and the keyboard hint move into a small gear popover on the dock.

## Animation (framer‑motion + CSS transforms; 60 fps on weak school PCs; cap particles; respect prefers‑reduced‑motion)
- Background: slowly drifting coloured notes and waving rainbow staff lines (parallax, very low cost).
- Placing a note/bead: spring pop‑in + small sparkle burst in its colour + the sound.
- Refused drop: gentle wiggle + tiny sad face, no long text.
- Playback: the current note glows and bounces; a particle travels/flashes to the matching piano key; the playhead is a soft light, not a hard line.
- End of playback: a short celebration (confetti of coloured notes + a star, "Hay quá!").
- Level switch: page‑turn or slide transition.
- Idle hints: the Play button breathes when the page has notes and nothing is playing.

## Friendliness
- Hit targets ≥ 56px for children's main actions.
- Sound state chip: if audio is not running, show a pulsing speaker icon "Bật tiếng" — tapping it unlocks audio.
- Undo always one tap away; destructive actions confirm with a picture dialog.
- Everything still works by tap‑to‑place as well as drag.

---

# Addendum A (owner, 2026-12-11) — "trang trắng, ghép hình như lắp ráp"

Owner's words: the creative page must be a truly **blank page**: even the **treble clef and the staff lines** are pieces the children **put in themselves**, like a jigsaw / lego building game. **More room**: reallocate the space. **Flowers‑and‑leaves decoration for children** ("hoa lá cành"). The team should self‑review, iterate and optimise without waiting for the owner.

## Building pieces ("mảnh ghép")
The page starts empty except for soft, glowing **ghost sockets** showing where the next piece can snap. Pieces snap in with a satisfying click sound, a spring and a sparkle; they can be dragged back out (to the tray or the trash).

Lớp 2 / Lớp 3 (staff):
1. **Dòng nhạc** (a 5‑line staff strip). Each strip = one row of up to 4 measures. Max 2 strips (= 8 measures). This replaces "Thêm/Bớt ô nhịp".
2. **Khóa Son** snaps into the socket at the start of a row. Every row needs its own clef (as in real notation).
3. **Số chỉ nhịp** tiles (2/4 on Lớp 2; 2/4 and 3/4 on Lớp 3) snap after the clef of the **first** row only. This replaces the time‑signature control. Placing it makes the barlines appear (with a short animation) and the measures become note sockets.
4. **Vạch kết thúc** (final double barline): optional piece that snaps at the end of the last row; nice finishing touch (small celebration).
5. Notes/rests as before.

Rules (teaching moments, shown with pictures/motion, not sentences):
- A note can only be dropped on a row that has a clef and (via the first row) a time signature. Otherwise the missing piece in the tray glows and wiggles, and its ghost socket pulses — "what's missing?" is the hint.
- Removing a piece that notes depend on: a picture confirm (notes on that row will fall off); undo restores everything.
- A small visual **checklist** (icons, not text: dòng nhạc ✓ · khóa Son ✓ · số chỉ nhịp ✓ · vạch kết thúc ✓) shows progress; completing it gives a small reward animation.
- Playback needs at least one complete row; otherwise the Play button points (animation) at what's missing.

Lớp 1 (beads): pieces are **Sợi dây** (a bead string = 4 measures × 2 slots, max 2 strings = 16 slots) then beads. Strong/weak flowers appear on the string once it is placed.

Examples (Bài mẫu) open fully built. Stored format: bump the version, store the built structure (rows, clef per row, time signature placed, final barline), migrate old saved pages to "fully built". Tests for the structure logic, migration and the "can drop here?" rules.

## Space
- The composition page is the hero: it gets most of the screen. Replace the two equal pages with **one big page + a slim "hộp bút" (pencil‑case) tray** on the left with two tabs: **Ghép** (building pieces) and **Nốt** (notes/rests/beads). Big tiles, icons, ≤2‑word labels.
- The piano dock can be **collapsed** to a slim bar (one tap) and expands automatically when playing or recording; remember the state.
- Top bar slim; nothing else permanently on screen.

## Hoa lá cành
- Decorate generously but tastefully, in the spirit of the logo and the sibling app: flower and leaf vines along the notebook edges and corners, little flowers blooming / leaves sprouting when a piece or note snaps in, butterflies or birds drifting rarely in the backdrop, petals in the end‑of‑playback celebration.
- Original SVG art made in code only (no clipart). Keep it lightweight and performant; decorations never block interaction or reduce contrast on the staff.

## Process
Iterate yourself: screenshot → critique against this brief and the text budget → fix, several rounds, before reporting. Then an independent reviewer will check it.

---

# Addendum B (owner, 2026-12-11) — Bút vẽ trang trí + "đũa thần" AI

Goal: strengthen children's **drawing creativity**; give them room to decorate their music page freely.

## Bút vẽ (no AI, always available, offline)
- A third tray tab **Vẽ**. Selecting a brush puts the page into drawing mode (clear visual state; a big "♪ Nhạc" toggle returns to music mode). Music pieces/notes are never edited by accident while drawing.
- Tools: a few big brushes (bút chì, bút sáp, cầu vồng, kim tuyến/lấp lánh), 8–10 colour pots (the 7 note colours + black, white, pink), 3 sizes, eraser, undo (shares the page undo), clear drawing only.
- Stickers ("con dấu"): original SVG flowers, leaves, stars, hearts, butterflies, music notes, instruments; tap to stamp, drag to move, pinch/handles to scale/rotate.
- Strokes stored as vectors (simplified points, colour, width, brush) in the page JSON (format version bump + migration); drawn on a layer above the paper and below or above the staff (decorations must not hide notes — keep them behind the staff by default). Printed with the page.

## Đũa thần (AI, optional)
- After drawing a doodle, the child taps the magic wand: the doodle is sent (as a small PNG of just that doodle's strokes, no other data) to a local vision model that picks one label from **our own sticker library**; the doodle morphs (animation) into the clean sticker, keeping the child's colour and the doodle's size/position. "Giữ hình em vẽ" undoes it.
- Backend: owner's local Qwen 4 vision model (`qwen4-35b-a3b`, llama.cpp, OpenAI-compatible; ~0.15 s per doodle with `chat_template_kwargs: {enable_thinking: false}`, system prompt restricting the answer to the label list). The browser never talks to the model directly: a small proxy endpoint `/api/doodle` (label whitelist, image size cap, rate limit, timeout, no logging of images) runs next to the app on the owner's server.
- The offline single-file build has no AI: the wand only appears when `/api/doodle` (or a configured URL) answers a health check. Everything else works offline.

---

# Addendum C (owner, 2026-12-11) — ART DIRECTION from the owner's mockups (overrides earlier look notes)

References: `docs/reference/mockups/mockup-01-compose.webp`, `mockup-02-draw-wand.webp`, `mockup-03-welcome.webp` (full-size PNGs beside them). Owner: "this is the style I want — poetic, artistic; keep the music area airy and customisable; icon design, information layers, smooth animation are still yours to research and develop." Treat the mockups as the target mood and layout, not as pixel specs; fix their music mistakes.

## Style: "sổ vẽ màu nước trên đồng cỏ" (storybook watercolour)
- **Backdrop:** a soft watercolour sky (pale blue → warm cream) with loose clouds, a sunlit meadow at the bottom with wildflowers (daisies, red poppies, small yellow/purple flowers, clover), butterflies drifting, floating coloured music notes. Painterly, low contrast, never busy behind the page.
- **Hand‑made materials:** colored‑pencil / watercolour line quality; paper grain; slightly wobbly edges. Achieve in code (SVG `feTurbulence` + `feDisplacementMap` for wobble and paper grain, layered translucent fills for watercolour, rough strokes) — performant: render static layers once (cached), animate only transforms/opacity. Raster illustration slots are allowed for the backdrop if code art can't reach the mood (keep a slot; see "Asset slots").
- **Palette:** pastel versions of the 7 note colours for surfaces (piano keys, tabs), saturated ones for notes; warm wood; cream paper; festival red only for the Play button and the mascot badge.

## Components (as in the mockups)
- **Mascot badge (top‑left):** round red felt/stitched badge with a singing little bird (chim họa mi) — original SVG drawing; seasonal accessory slot (e.g. Santa hat in December, none by default). It is the app's mark and a helper character (greets, cheers on completion, points at missing pieces → fewer words). The "Team cô Thúy" class logo appears on the welcome screen (bottom/corner), in the side panel header, in Thông tin học liệu and on print — not in the top bar.
- **Top bar:** a light, translucent cream ribbon. Level switch as **folder tabs** "Lớp 1 · Lớp 2 · Lớp 3" (active tab raised, warm yellow, tiny sparkles). Right side: square cream icon buttons with hand‑drawn icons — undo, redo, metronome, loop, tortoise/rabbit speed, volume, ☰ (side panel). Tooltips on all.
- **Pencil case (left):** an open **wooden box with brass hinges** holding tabs **Ghép · Nốt · Vẽ**. Nốt tab: note tiles (đen, trắng, móc đơn pair, lặng đen) as cream paper tiles, then the coloured note "paint pots" (Đô Rê Mi Pha Son La Si) used to pick pitch colour/beads. Vẽ tab: brushes (bút lông, bút sáp…), colour pots, Tẩy, Hình dán, and a big golden **Đũa thần** tile.
- **Sketchbook page (centre, the hero):** spiral‑bound (metal coils along the top), cream paper, watercolour flower/vine doodles in corners that grow as the child builds. The big **round red Play button** sits on the page's top‑right corner. Lots of breathing room around the staff.
- **Notes:** whole note glyph coloured by pitch (head, stem, flag/beam), beams in the note colour (gradient between two colours when a beamed pair differs), selected note = soft golden glow + a tiny floating card **Nghe · Xóa** (icon + one word) above it.
- **Rainbow piano (bottom):** keys in pastel note colours inside a **wooden case**, black keys glossy dark wood/lacquer, labels at the bottom of each white key; a small tab with a chevron on the case top collapses/expands it (collapsed = only the top edge of the keys peeks out, as in mockup 02).
- **Welcome screen (mockup 03):** mascot badge, title "Vở Nhạc Sáng Tạo" in warm painted lettering (gradient red→orange) with a music‑staff flourish, ribbon subtitle "Học liệu số âm nhạc cho bé", three wooden picture frames: Lớp 1 (bead strings), Lớp 2 (staff as jigsaw pieces: clef, 2/4, notes), Lớp 3 (notes + piano + magic wand). Each card bounces gently on hover, opens its level.
- **Magic wand (mockup 02):** the scribble is swept by golden sparkles from the wand into a clean sticker (e.g. smiling sun, butterfly).

## Music corrections (the mockups are AI images — do NOT copy these errors)
- Vietnamese textbooks name the 4th degree **"Pha"**, not "Fa": use Đô Rê Mi **Pha** Son La Si everywhere (UI, labels, aria, tests). (Change from v1.)
- Real notation rules still apply: ledger line for C4, stems direction by position, beams only within a beat, correct measure totals, single time signature on the first row, clef on each row, final double barline only via the piece.
- Piano labels must match the actual key pitches (the mockup piano mislabels/duplicates keys).

## Jigsaw building (mockup 03, Lớp 2 card)
The staff‑building pieces of Addendum A should **look like jigsaw pieces** (paper pieces with tabs/blanks) while in the tray and while dragging; once snapped they merge seamlessly into one staff with a little "click" sparkle.

## Icons
Original hand‑drawn‑looking icon set (consistent stroke ~2px with slight wobble, rounded caps, warm dark brown ink, pastel fills) for all toolbar/tray icons; tortoise/rabbit for tempo; metronome; loop; speaker; menu; brush; crayon; eraser; sticker; wand; trash; ear (Nghe). Lucide may be used as geometry but must be restyled to this look.

## Motion (smooth, calm)
Spring‑based but gentle (no harsh bounces); page/level changes as a page flip or slide with the spiral binding staying put; idle life: clouds drift, flowers sway, a butterfly crosses occasionally, notes float; all decorative motion pauses when a tab is hidden and respects reduced motion; 60 fps target on weak PCs.

## Asset slots
Keep `apps/web/src/shared/assets/art/` with optional raster slots (backdrop‑sky, backdrop‑meadow, wood texture, paper texture) that override the code‑drawn defaults if present. Code‑drawn defaults must look good on their own.
