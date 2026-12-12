# Score format v3 (classroom tool)

Source: `packages/contracts/src/score.ts`. Design: `docs/design/classroom-tool.md`.
`SCORE_FORMAT_VERSION = 3`. The notebook format (`FORMAT_VERSION = 2`, `parseStoredPage`) stays for the old app. Same file kind `vo-nhac-sang-tao`; a stored score is `{ kind, ...Score }` (`toStoredScore`).

## Units
Ticks are **sixteenths** (quarter = 4). Bar capacity: 2/4 = 8, 3/4 = 12, 4/4 = 16. Durations allowed anywhere: 1 2 3 4 6 8 12 16 (16th, 8th, dotted 8th, quarter, dotted quarter, half, dotted half, whole).
The score time signature type is `ScoreTimeSig` (`'2/4' | '3/4' | '4/4'`); `TimeSig` still means the notebook one until the UI switches over.

## Shape
`Score { version: 3, title, preset: 'lop1'|'lop2'|'lop3', timeSig, key: 'C'|'G'|'F'|'D', tempoWord?, bpm, pickupTicks, verses: 1|2|3, melody { instrument, bars: ScoreNote[][] }, rhythm: RhythmRow[], transpose, volumes { melody, rows } }`.
`ScoreNote { p: number|null, d, tie?: true, lyric?: (string|null)[] }`, `RhythmHit { d, rest?, syllable? }`, `RhythmRow { id, instrument: PercId, bars: RhythmHit[][] }`.

## Rules checked by `parseStoredScore` (never throws; `{ok:true, score}` or `{ok:false, error}`)
- 1..32 bars, **not counting the pickup bar**. When `pickupTicks > 0` it is `melody.bars[0]` (and bar 0 of every rhythm row) and holds at most `pickupTicks`; `0 <= pickupTicks < bar capacity`.
- 0..3 rhythm rows with unique ids, each with exactly as many bars as the melody; a bar's content never exceeds its capacity (underfilled bars are fine: a bar may be work in progress).
- Written pitch (**written naturals only, no accidentals in grades 1-3**; the key signature alters them at playback: F makes B flat, G makes F sharp, D makes F and C sharp): a natural note (white key) 57..79 (A3..G5), or `null` for a rest; rests carry no tie. The key signature is applied at playback, never stored in pitches.
- A `tie` joins a note to the note at the very next tick with the same pitch (next note of the bar, or the first note of the next bar when this bar is full). Any other tie is dropped by the parser.
- `lyric` has at most `verses` entries, syllables up to 24 chars. transpose -6..+6 integer, bpm 30..240, volumes clamped 0..1 (missing ones default 0.8).
- Preset rules (which values/time signatures a class may use) are **not** checked on parse; they guide editing only (`packages/core` `PRESETS`).

## Migration (v1, v2 notebook pages -> v3)
Eighth ticks x2; level 1/2/3 -> preset lop1/lop2/lop3; `timeSig` and `bpm` kept (missing bpm -> 80, clamped); key C; one `piano` melody track; no rhythm rows; no pickup; 1 verse; empty page -> 1 empty bar. v1 pages are padded to whole rows by the v2 parser first. A v2 pitch outside 57..79 or not a natural fails the parse.

## Classroom library (`scoreLibrary.ts`)
localStorage, one key per score: `vonhac:bai:<id>` holds a stored score (`toStoredScore`), and the index `vonhac:thu-vien:v1` is `ScoreLibraryIndex { version: 1, currentId, items: { id, title, preset, updatedAt }[], migrated? }` (`parseScoreLibraryIndex` never throws; ids match `^[a-z0-9-]{1,40}$`). On first start the old notebook library (`STORAGE_KEY`) is imported once through `parseStoredScore` (v2 -> v3) and `migrated: true` is set; the old key is never modified. Files exported from the tool are one stored score (`.json`), opened with `parseStoredScore`.

## Changing the shape
New version number, a migration from v3, and a test (see `packages/contracts/src/score.test.ts`).
