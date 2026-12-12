# Vở nhạc sáng tạo & Đàn piano số — design spec (v1)

## Intent
A digital learning material (học liệu số) for primary music, **grades 1, 2, 3 in one app**, to be submitted to the Hải Phòng shared repository (Công văn 6633/SGDĐT, 07/10/2026). It is a music game: children open a **notebook** whose left page holds note shapes; they drag notes onto the blank right page to compose freely, then a **virtual 3‑octave piano** plays their piece back. The teacher uses it on a classroom TV/projector; children use it on tablets or computers.

The owner already runs a sibling app, "Thư viện Âm nhạc 4.0 · Lớp 3" (https://amnhac.hoangnh.online, React 19 + Vite + Tailwind v4 + framer‑motion + lucide‑react). This app must **look like it belongs to that family** so it can later become one more "không gian" inside it. See `docs/reference/` (screenshots + `theme-tokens.css` extracted from that app).

## Goals
1. Virtual piano, **3 octaves C3–C6 (37 keys, black keys playable)**, multi‑touch, sounds immediately.
2. Notebook composer with **3 levels** (one per grade), switchable at the top.
3. Play the composition: piano keys light up and the current note highlights in the notebook in sync.
4. Works **fully offline as one file** (`dist/index.html`), opened by double‑click or from any static host.
5. Carries the metadata the công văn requires (see "Thông tin học liệu").

## Non‑goals (v1)
Accounts, backend, sharing between devices, chords, bass clef, writing sharps/flats in the notebook, ties/dots, lyrics, Curwen hand‑sign artwork (planned for v2 — leave a slot in the Lớp 1 bead UI where a hand‑sign picture can go later), integration into the sibling app.

## Anti‑goals (fail even if it "works")
- Wrong music: notes at the wrong staff position, wrong durations, measures that overflow.
- Anything copied from textbooks (SGK scans, their melodies as samples) or unlicensed clipart/audio.
- Tiny hit targets or drag‑only interactions that a 6‑year‑old on an interactive whiteboard cannot use.
- Needs internet at runtime.

## Levels
Durations are counted in eighth‑note ticks: eighth = 1, quarter = 2, half = 4. Time signature 2/4 = 4 ticks per measure, 3/4 = 6.

| | Lớp 1 — "Chuỗi hạt nhạc" | Lớp 2 — "Khuông nhạc" | Lớp 3 — "Nhạc sĩ nhí" |
|---|---|---|---|
| Page | No staff. A row of bead slots, grouped 2 per measure (2/4), 8 measures = 16 slots; strong beat marked with a red flower, weak beat with a yellow flower under each slot | Treble‑clef staff, 2/4, 4 measures (button to add up to 8) | Treble‑clef staff, choose 2/4 or 3/4, 4 measures (add up to 8) |
| Palette | 7 coloured beads Đô Rê Mi Fa Son La Si (+ high Đô), each = 1 beat; empty slot = rest | Nốt đen, nốt trắng, dấu lặng đen | Nốt móc đơn, nốt đen, nốt trắng, dấu lặng đen |
| Pitch range | C4–C5 | C4–C5 (C4 drawn with its ledger line) | C4–G5 |

Lớp 2/3 placement: x position picks the measure and insertion point inside it; y position snaps to the nearest line/space within the range. A measure may not exceed its tick capacity: if a dropped note does not fit, it is refused with a gentle message ("Ô nhịp này đầy rồi!") and a wiggle. A measure that is not full plays the missing time as silence and is drawn with a soft dashed hint. Consecutive eighths inside one beat should be beamed in pairs; if that proves too costly, individual flags are acceptable for v1, but say so.

## Interactions
- **Drag** from the palette onto the page (pointer events, mouse + touch + pen).
- **Tap‑to‑place** as an equal alternative: tap a palette item (it stays selected), then tap the page.
- Each placed note sounds once on placement.
- Tap a placed note to select it; drag it vertically to change pitch, horizontally to move it; a trash can on the left page and a Delete button remove it. Undo / Redo. "Xoá trang" asks to confirm in‑app (no browser `confirm()`).
- **"Ghi từ đàn"** (record) toggle: notes played on the piano are appended to the page as quarter notes (Lớp 1: beads). Out‑of‑range or black keys play but are not written, with a short hint.

## Piano
C3–C6. Label mode toggle: Đô Rê Mi… / C D E… / ẩn. Optional note colours on white keys. Middle C marked. Computer keyboard mapping for the teacher (one octave of white keys on the home row, black keys on the row above, Z/X shift octave). Horizontal scroll with snap on narrow screens; on ≥1280px all 37 keys fit.

Note colours (shared by beads, coloured noteheads and keys): Đô #e53935, Rê #fb8c00, Mi #fdd835 (use dark ink on it), Fa #43a047, Son #00acc1, La #1e88e5, Si #8e24aa.

## Sound
Web Audio only, synthesised, nothing downloaded: a pleasant piano‑like tone (a few harmonic partials, fast attack, exponential decay, gentle low‑pass), polyphonic, with a limiter so many keys don't clip. The AudioContext starts on first user gesture (iPad Safari). Playback uses a look‑ahead scheduler (not setTimeout per note). Tempo 60–120 BPM, default 80 ("Vừa phải"). Optional metronome (strong/weak click). Loop toggle.

## Saving
Several notebook pages stored in localStorage (list, new, rename, delete), with a version number on the stored format. Export / import a page as a `.json` file. Print the current page (print stylesheet: clean staff, no UI). Ship 3 short **original** example pages (one per level), clearly titled as examples.

## Thông tin học liệu (required by the công văn)
An "ⓘ Thông tin học liệu" dialog with: tên học liệu; môn Âm nhạc; lớp 1, 2, 3; loại học liệu (mô phỏng / hỗ trợ tự học); tác giả: placeholder "[Tên giáo viên / nhóm tác giả]"; yêu cầu cần đạt written as a draft with a visible note that the teacher must check it against Chương trình GDPT 2018 môn Âm nhạc; hướng dẫn sử dụng for teacher and for students; thiết bị (a current browser, speakers, a touch screen is optional); nguồn & bản quyền (all graphics drawn in code, sound synthesised, fonts under SIL OFL); ghi nhận AI (built with AI assistance, checked by the teacher).

## Look & feel
Follow the sibling app: cream paper surfaces (`--surface-sheet #fffdf8`, `--bg-linen`), warm card borders, tactile buttons with a bottom "lip" shadow, radius 20/14/pill, Quicksand for display text and Be Vietnam Pro for body (bundle Vietnamese + Latin subsets, SIL OFL, e.g. via @fontsource), rainbow ribbon accent, playful flowers. Primary colour the festival red (`#c93b2b`, lip `#8f2418`), secondary amber. The notebook should feel like a real open exercise book: two pages, a spiral or stitched spine, faint ruled paper. Calm, eased motion; respect `prefers-reduced-motion`. Hit targets ≥ 48px. All UI text in Vietnamese with full diacritics.

Layout (landscape ≥ 1024px): top bar (title, level switcher "Lớp 1 · Lớp 2 · Lớp 3", pages menu, ⓘ) → open notebook (left page: palette + trash + tools; right page: transport bar Phát/Dừng · tempo · nhịp máy · lặp, then the composition) → piano dock across the bottom. Portrait tablet / phone: stack vertically; piano scrolls.

## Technical decisions (builder's calls, stated)
- React 19 + TypeScript + Vite + Tailwind v4 (+ framer‑motion / lucide‑react if useful) to match the sibling app.
- `vite-plugin-singlefile` so `dist/index.html` is the whole app; fonts and everything else inlined. Budget < 3 MB.
- Notation drawn as custom SVG (large, child‑friendly, optional coloured noteheads). The treble clef and rest glyphs must come from a licence‑clean source (e.g. a SMuFL font under SIL OFL, or an original path).
- Pure music logic (pitch↔staff position, tick capacity, insertion, serialisation, playback timeline) lives in framework‑free modules with Vitest unit tests.
- Scripts: `dev`, `build`, `test`, `typecheck`, `lint`.

## Done when
`npm run build` gives one offline `dist/index.html`; tests, typecheck and lint pass; in a browser all three levels can compose, play back in sync with the piano, save, reload, export/import and print; it looks like the sibling app.
