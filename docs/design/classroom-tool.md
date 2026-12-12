# Classroom music tool: design (v4, approved 2026-12-11)

## Intent
A tool a primary music teacher uses **on her own laptop, shown on the class TV/projector**, during a 35-minute "tiết tăng cường". Children come up to the teacher's machine and place notes like lego; the class hears it played back with a rainbow piano and percussion. The teacher wants it **as easy as possible**: open and teach, no login, no setup.

Core loop: teacher reads notes aloud → children place them on the staff (and tap rhythm rows) → press Play → melody + percussion "band" plays, piano lights up → teacher adjusts tempo / pitch / instruments.

## Goals / non-goals / anti-goals
- Goals: hold real grade 1–3 textbook songs (see Evidence); melody + 1–3 rhythm rows played together; readable from 6–8 m; one screen; calm, uncluttered, minimal text.
- Non-goals now: login, classes, assignments, grading, student devices (optional later), AI import from song name/image (later; leave a "Thư viện" slot for it), repeats with 1st/2nd endings (phase 2), Curwen hand signs (phase 2).
- Anti-goals: dense toolbars, sentences on screen, decoration near the score, settings scattered in several places, anything needing a server to teach.

## Evidence (all 9 grade 1–3 Âm nhạc textbooks, 68 songs)
Typical song 16 bars on 4 lines; max ~30 bars / 8 lines. 2/4 63%, 4/4 25%, 3/4 12%. Keys C, F, G, D. Range A3–F5. Grade 1 already has sixteenths, dotted eighth+sixteenth, dotted quarter, pickup bar, ties, eighth/quarter rests, 2–3 verses of lyrics, tempo words ("Vừa phải", "Vui tươi"). Rhythm (tiết tấu) is printed staffless: stemmed notes/rests with short barlines, an instrument or body-percussion picture under each note, optional syllables (ta / ti-ti / ta-a / um; tùng / cắc / keng); accompaniment = 1–3 picture rows stacked under the melody, aligned by beat. No melodic instruments are played in grades 1–3. CTST colours pitches like our rainbow (Đô red, Rê orange, Mi yellow, …).

## Layout (16:9, 1280×720 to 1920×1080)
```
┌ top bar (thin): 🐦 title ·························· [Âm thanh] [Bài] [Thư viện] ☰ ┐
│ overview strip: every bar as a small block; current page framed; click to jump    │
│ SCORE (≥60% height): 2 systems per page, each = melody staff + lyrics lanes       │
│   + its rhythm rows, aligned by beat. Plain paper, dark ink, no decoration here.  │
│ dock: [note values + rests] [percussion picks]    ( ▶ )   🐢━●━🐇   🔁            │
│ rainbow piano strip (collapsible; lights up on playback; click to hear)           │
└───────────────────────────────────────────────────────────────────────────────────┘
```
- Information layers: **always visible** = score, dock, play/stop, tempo, loop, piano. **One click** (panel slides from the right, one open at a time): *Âm thanh* (instrument per row, transpose ±, volume per row, metronome), *Bài* (title, level preset, time signature, key, tempo word, pickup, lyrics editing per verse, add/remove rhythm rows), *Thư viện* (new, open, save, duplicate, examples; later "Nhập bài"). **In context**: selecting a note shows a small handle next to it (Nghe · trường độ · xoá · lên/xuống). **Menu ☰**: high contrast, export/import file, help, about/credits.
- Playback = performance moment: dock fades, score grows, current bar highlighted, page turns by system pair, piano keys light, percussion pictures bounce on their hits.
- No Lớp 1/2/3 tabs: "Bài mới" asks Lớp 1/2/3 once (preset: allowed values, time signatures, default rows); changeable in *Bài*.
- Editing: pick a value in the dock, click/tap a staff position → note placed with pitch from height, coloured by pitch; keyboard shortcuts for the teacher. Rhythm rows: pick instrument + value, tap the beat slot. Lyrics: typed per verse, one syllable per note (space/hyphen advances).

## Style
Storybook watercolour notebook, toned down for projection: cream flat paper, dark brown-black ink for staff/notes, saturated pitch colours, watercolour only on outer frame + mascot. Chrome neutral warm; icons from `@vonhac/ui-icons` + one-word labels (Vietnamese, Đô Rê Mi Pha Son La Si). Targets ≥ 64 px, note heads ~48 px at 1080p, text ≥ 20 px. Motion: note pop on place, glow wave on play, slide on page turn; only transform/opacity; reduced motion respected.

## Model (shared contract — implement exactly; names may gain fields, not lose them)
Ticks are **sixteenth notes** (quarter = 4). Stored format v3 (`packages/contracts`), with migration from v2 (eighth ticks ×2, level→preset, one melody track, no rhythm rows) and v1.
```ts
type TimeSig = '2/4' | '3/4' | '4/4'
type KeySig = 'C' | 'G' | 'F' | 'D'
type PercId = 'trong' | 'thanh-phach' | 'song-loan' | 'triangle' | 'tambourine' | 'vo-tay' | 'giam-chan'
type MelodyInstrument = 'piano' | 'sao' | 'xylophone' | 'dan-bau'   // playback timbre only
interface ScoreNote { p: number | null /* MIDI (written, key applied at playback), null = rest */; d: number /* sixteenths */; tie?: true /* tie to next */; lyric?: (string | null)[] /* per verse */ }
interface RhythmHit { d: number; rest?: true; syllable?: string }
interface RhythmRow { id: string; instrument: PercId; bars: RhythmHit[][] }
interface Score {
  version: 3; title: string; preset: 'lop1' | 'lop2' | 'lop3'; timeSig: TimeSig; key: KeySig
  tempoWord?: string; bpm: number; pickupTicks: number /* 0 = none */; verses: 1 | 2 | 3
  melody: { instrument: MelodyInstrument; bars: ScoreNote[][] }
  rhythm: RhythmRow[]            // 0..3 rows, same bar count as melody
  transpose: number             // semitones, -6..+6, playback only
  volumes: { melody: number; rows: Record<string, number> }   // 0..1
}
```
Limits: ≤ 32 bars (pickup counts separately), ≤ 3 rhythm rows, ≤ 3 verses, pitch A3 (57) – G5 (79) written.

Timeline (pure, `packages/core`) — one sorted event list for all tracks:
```ts
interface PlayEvent { time: number; duration: number; tick: number; ticks: number
  track: 'melody' | string /* rhythm row id */; midi: number | null /* sounding pitch incl. key + transpose */
  perc?: PercId; bar: number; index: number /* note index in bar */ }
```
plus beats (strong/weak) and bar start times; tie chains merge into one sounding event.

Layout (pure, `packages/core/src/notation`): given score + width → systems (bars per system chosen to fit, 4 by default), pages of 2 systems, x positions per tick shared by melody, lyric lanes and rhythm rows so everything aligns by beat; pickup bar, key signature, ties, beaming (eighths/sixteenths by beat), ledger lines.

## Build graph
| Node | Goal | Scope | Depends | Agent |
|---|---|---|---|---|
| M1 | Score model v3 + migration, edit ops, presets/rules, timeline, layout | `packages/contracts`, `packages/core` (new modules beside old ones) | — | implementer |
| A1 | Audio: percussion voices (7), melody timbres (4), multi-track scheduler on `PlayEvent`, per-track volume, transpose, live tempo change | `apps/web/src/shared/audio` | — (uses the types above) | implementer |
| U1 | The classroom screen (layout, dock, panels, overview, playback performance mode, editing, lyrics, rhythm rows), storage of v3 scores, replaces the notebook as the app at `/` and in the offline single file | `apps/web/src/{entities,features,widgets,pages,app}` | M1, A1 | implementer-hard |
| E1 | Examples (folk / public-domain melodies + textbook-style rhythm exercises, with credits), e2e, perf, screenshots, ship | `apps/web` tests, library data, deploy | U1 | implementer |

Parked (kept, not mounted): platform shells (student/teacher/TV), apps/api classroom modules. vonhac.hoangnh.online serves the tool.

## Examples ("Bài mẫu", E1)
Nine pieces ship in `apps/web/src/features/library/examples.ts` (public domain only, no modern textbook songs): five melodies (Hot cross buns, Mary had a little lamb, Frère Jacques, Ah! vous dirai-je maman, Ode to Joy) and four rhythm exercises (no melody line: the melody bars are left empty, the rows carry ta / ti / ta-a / um or tùng / cắc). Each piece has a `credit` ("Dân ca Pháp", "L. v. Beethoven (trích)", "Bài tập tiết tấu – vonhac"), shown in ☰ > Thông tin. Opening a card adds a COPY to the library; the example data is frozen and never edited. Lyrics: only traditional French words (Frère Jacques) and original solfège reading of Ode to Joy; no Vietnamese translations of foreign songs.
