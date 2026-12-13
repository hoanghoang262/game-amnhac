import type {
  KeySig,
  MelodyInstrument,
  PercId,
  Score,
  ScorePreset,
  ScoreTimeSig,
} from '@vonhac/contracts'
import {
  addMelodyTrack,
  addRhythmRow,
  insertNoteOnTrack,
  insertScoreNote,
  newScoreFromPreset,
  type ScoreResult,
  setBpm,
  setKey,
  setLyric,
  setRhythmHit,
  setRowSyllables,
  setShowLyrics,
  setTimeSig,
  setTitle,
} from '@vonhac/core'

/**
 * "Bài mẫu": public-domain melodies and textbook-style rhythm exercises that ship with the tool.
 * Pure data + a builder on the core edit ops (so every piece obeys its class preset). A teacher
 * opens a COPY; the pieces here are frozen and never edited.
 *
 * Every melody carries its solfège as the lyric (children read the notes before they sing).
 * Notation of the sources below: melody tokens `C4:4` = note + octave : sixteenths (`r:4` a rest);
 * rhythm tokens `x4` = a hit, `r4` = a rest (sixteenths). Pitches are written naturals (the key
 * signature is applied at playback), middle C = C4 = 60.
 */

export interface ExamplePiece {
  id: string
  title: string
  /** Original name and source, shown in the credits. */
  credit: string
  score: Score
}

interface RowSpec {
  instrument: PercId
  /** One pattern for every bar, or one per bar. */
  bars: string | string[]
  /** `true`: ta / ti / ta-a / um under the hits; a word: that word under every hit, `um` under rests. */
  say?: true | string
}

interface ExtraMelodySpec {
  instrument: MelodyInstrument
  bars: string[]
}

interface Source {
  id: string
  title: string
  credit: string
  preset: ScorePreset
  timeSig: ScoreTimeSig
  key: KeySig
  bpm: number
  /** Melody bars; empty = a rhythm exercise (no melody line). */
  melody: string[]
  /** Optional simultaneous extra melodic instruments (band arrangement). */
  extraMelodies?: ExtraMelodySpec[]
  rows: RowSpec[]
  /** Bar count of an exercise without melody. */
  bars?: number
}

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** Solfège by pitch class of a written natural (Vietnamese: Pha, not Fa). */
export const SOLFEGE: Record<number, string> = {
  0: 'Đô',
  2: 'Rê',
  4: 'Mi',
  5: 'Pha',
  7: 'Son',
  9: 'La',
  11: 'Si',
}

function midiOf(name: string): number | null {
  if (name === 'r') return null
  const m = /^([A-G])(\d)$/.exec(name)
  if (!m) throw new Error(`bad pitch ${name}`)
  return 12 * (Number(m[2]) + 1) + (STEP[m[1] as string] as number)
}

function must(r: ScoreResult, what: string): Score {
  if (!r.ok) throw new Error(`${what}: ${r.reason}`)
  return r.score
}

const tokens = (bar: string): string[] => bar.split(/\s+/).filter(Boolean)

function build(src: Source): Score {
  const barCount = src.melody.length || src.bars || 8
  let s = newScoreFromPreset(src.preset, { title: src.title, bars: barCount, rhythmRows: 0 })
  s = setTitle(s, src.title)
  s = must(setTimeSig(s, src.timeSig), `${src.id} time signature`)
  s = setKey(s, src.key)
  s = setBpm(s, src.bpm)
  // melody
  src.melody.forEach((bar, b) => {
    tokens(bar).forEach((tok, i) => {
      const [name, d] = tok.split(':') as [string, string]
      s = must(
        insertScoreNote(s, b, i, { p: midiOf(name), d: Number(d) }),
        `${src.id} bar ${b + 1}`,
      )
    })
  })
  // every sounding note is read aloud by its solfège name (Đô Rê Mi Pha Son La Si)
  s.melody.bars.forEach((bar, b) => {
    bar.forEach((n, i) => {
      if (n.p === null) return
      s = must(setLyric(s, b, i, 0, SOLFEGE[n.p % 12] as string), `${src.id} lyric bar ${b + 1}`)
    })
  })
  // optional extra melodic band tracks
  src.extraMelodies?.forEach((em, idx) => {
    s = must(addMelodyTrack(s, em.instrument), `${src.id} extra melody ${idx + 1}`)
    const tid = s.extraMelodies[s.extraMelodies.length - 1]?.id as string
    em.bars.forEach((bar, b) => {
      tokens(bar).forEach((tok, i) => {
        const [name, d] = tok.split(':') as [string, string]
        s = must(
          insertNoteOnTrack(s, tid, b, i, { p: midiOf(name), d: Number(d) }),
          `${src.id} ${tid} bar ${b + 1}`,
        )
      })
    })
  })
  // rhythm rows
  src.rows.forEach((row, r) => {
    s = must(addRhythmRow(s, row.instrument), `${src.id} row ${r + 1}`)
    const id = `r${r + 1}`
    for (let b = 0; b < barCount; b++) {
      const pattern = typeof row.bars === 'string' ? row.bars : (row.bars[b] ?? '')
      let tick = 0
      for (const tok of tokens(pattern)) {
        const d = Number(tok.slice(1))
        const hit = tok[0] === 'r' ? { d, rest: true as const } : { d }
        s = must(setRhythmHit(s, id, b, tick, hit), `${src.id} row ${id} bar ${b + 1}`)
        tick += d
      }
    }
    if (row.say === true) s = setRowSyllables(s, id, true)
    else if (typeof row.say === 'string') {
      const word = row.say
      s = {
        ...s,
        rhythm: s.rhythm.map((rw) =>
          rw.id === id
            ? {
                ...rw,
                bars: rw.bars.map((bar) =>
                  bar.map((h) => ({ ...h, syllable: h.rest === true ? 'um' : word })),
                ),
              }
            : rw,
        ),
      }
    }
  })
  // Keep solfège lyrics stored on notes while hiding the lyric lane by default so showNoteNames isn't duplicated
  s = setShowLyrics(s, false)
  return s
}

const SOURCES: Source[] = [
  {
    id: 'hot-cross-buns',
    title: 'Bánh nóng',
    credit: 'Hot cross buns · Dân ca Anh',
    preset: 'lop1',
    timeSig: '2/4',
    key: 'C',
    bpm: 96,
    melody: [
      'E4:4 D4:4',
      'C4:8',
      'E4:4 D4:4',
      'C4:8',
      'C4:2 C4:2 C4:2 C4:2',
      'D4:2 D4:2 D4:2 D4:2',
      'E4:4 D4:4',
      'C4:8',
    ],
    rows: [{ instrument: 'trong', bars: 'x4 r4' }],
  },
  {
    id: 'mary-lamb',
    title: 'Chú cừu nhỏ',
    credit: 'Mary had a little lamb · Dân ca Mỹ',
    preset: 'lop1',
    timeSig: '2/4',
    key: 'C',
    bpm: 100,
    melody: [
      'E4:4 D4:4',
      'C4:4 D4:4',
      'E4:4 E4:4',
      'E4:8',
      'D4:4 D4:4',
      'D4:8',
      'E4:4 G4:4',
      'G4:8',
      'E4:4 D4:4',
      'C4:4 D4:4',
      'E4:4 E4:4',
      'E4:4 E4:4',
      'D4:4 D4:4',
      'E4:4 D4:4',
      'C4:8',
    ],
    rows: [{ instrument: 'trong', bars: 'x4 r4' }],
  },
  {
    id: 'frere-jacques',
    title: 'Kìa chuông reo',
    credit: 'Frère Jacques · Dân ca Pháp',
    preset: 'lop2',
    timeSig: '2/4',
    key: 'G',
    bpm: 100,
    melody: [
      'G4:4 A4:4',
      'B4:4 G4:4',
      'G4:4 A4:4',
      'B4:4 G4:4',
      'B4:4 C5:4',
      'D5:8',
      'B4:4 C5:4',
      'D5:8',
      'D5:2 E5:2 D5:2 C5:2',
      'B4:4 G4:4',
      'D5:2 E5:2 D5:2 C5:2',
      'B4:4 G4:4',
      'G4:4 D4:4',
      'G4:8',
      'G4:4 D4:4',
      'G4:8',
    ],
    extraMelodies: [
      {
        instrument: 'sao',
        bars: [
          'r:8',
          'r:8',
          'G4:4 A4:4',
          'B4:4 G4:4',
          'G4:4 A4:4',
          'B4:4 G4:4',
          'B4:4 C5:4',
          'D5:8',
          'B4:4 C5:4',
          'D5:8',
          'D5:2 E5:2 D5:2 C5:2',
          'B4:4 G4:4',
          'D5:2 E5:2 D5:2 C5:2',
          'B4:4 G4:4',
          'G4:4 D4:4',
          'G4:8',
        ],
      },
    ],
    rows: [{ instrument: 'trong', bars: 'x4 r4' }],
  },
  {
    id: 'ah-vous-dirai-je',
    title: 'Ngôi sao nhỏ',
    credit: 'Ah! vous dirai-je, maman · Dân ca Pháp',
    preset: 'lop3',
    timeSig: '4/4',
    key: 'C',
    bpm: 96,
    melody: [
      'C4:4 C4:4 G4:4 G4:4',
      'A4:4 A4:4 G4:8',
      'F4:4 F4:4 E4:4 E4:4',
      'D4:4 D4:4 C4:8',
      'G4:4 G4:4 F4:4 F4:4',
      'E4:4 E4:4 D4:8',
      'G4:4 G4:4 F4:4 F4:4',
      'E4:4 E4:4 D4:8',
      'C4:4 C4:4 G4:4 G4:4',
      'A4:4 A4:4 G4:8',
      'F4:4 F4:4 E4:4 E4:4',
      'D4:4 D4:4 C4:8',
    ],
    extraMelodies: [
      {
        instrument: 'xylophone',
        bars: [
          'E4:8 C5:8',
          'C5:8 B4:8',
          'A4:8 G4:8',
          'F4:8 E4:8',
          'B4:8 A4:8',
          'G4:8 F4:8',
          'B4:8 A4:8',
          'G4:8 F4:8',
          'E4:8 C5:8',
          'C5:8 B4:8',
          'A4:8 G4:8',
          'F4:8 E4:8',
        ],
      },
    ],
    rows: [
      { instrument: 'trong', bars: 'x4 r4 x4 r4' },
      { instrument: 'thanh-phach', bars: 'r4 x4 r4 x4' },
    ],
  },
  {
    id: 'ode-to-joy',
    title: 'Khúc hát Niềm vui',
    credit: 'Ode an die Freude · L. v. Beethoven (trích)',
    preset: 'lop3',
    timeSig: '2/4',
    key: 'C',
    bpm: 100,
    melody: [
      'E4:4 E4:4',
      'F4:4 G4:4',
      'G4:4 F4:4',
      'E4:4 D4:4',
      'C4:4 C4:4',
      'D4:4 E4:4',
      'E4:6 D4:2',
      'D4:8',
      'E4:4 E4:4',
      'F4:4 G4:4',
      'G4:4 F4:4',
      'E4:4 D4:4',
      'C4:4 C4:4',
      'D4:4 E4:4',
      'D4:6 C4:2',
      'C4:8',
    ],
    extraMelodies: [
      {
        instrument: 'sao',
        bars: [
          'G4:8',
          'A4:4 B4:4',
          'B4:4 A4:4',
          'G4:4 F4:4',
          'E4:8',
          'F4:4 G4:4',
          'G4:6 F4:2',
          'F4:8',
          'G4:8',
          'A4:4 B4:4',
          'B4:4 A4:4',
          'G4:4 F4:4',
          'E4:8',
          'F4:4 G4:4',
          'F4:6 E4:2',
          'E4:8',
        ],
      },
    ],
    rows: [
      { instrument: 'trong', bars: 'x4 r4' },
      { instrument: 'thanh-phach', bars: 'r4 x4' },
    ],
  },
  // ---- rhythm exercises: no melody line, two rows (the pattern and a steady beat) ----
  {
    id: 'tiet-tau-1',
    title: 'Tiết tấu: ta, ti-ti, ta-a',
    credit: 'Bài tập tiết tấu – vonhac',
    preset: 'lop1',
    timeSig: '2/4',
    key: 'C',
    bpm: 80,
    melody: [],
    bars: 8,
    rows: [
      {
        instrument: 'trong',
        bars: ['x4 x4', 'x2 x2 x4', 'x4 x2 x2', 'x8', 'x4 x4', 'x2 x2 x2 x2', 'x4 r4', 'x8'],
        say: true,
      },
      { instrument: 'thanh-phach', bars: 'x4 x4' },
    ],
  },
  {
    id: 'tiet-tau-2',
    title: 'Tiết tấu: hỏi đáp tùng cắc',
    credit: 'Bài tập tiết tấu – vonhac',
    preset: 'lop1',
    timeSig: '2/4',
    key: 'C',
    bpm: 84,
    melody: [],
    bars: 8,
    rows: [
      {
        instrument: 'trong',
        bars: ['x4 x4', 'r4 r4', 'x4 x2 x2', 'r4 r4', 'x2 x2 x4', 'r4 r4', 'x4 x4', 'r4 r4'],
        say: 'tùng',
      },
      {
        instrument: 'thanh-phach',
        bars: ['r4 r4', 'x4 x4', 'r4 r4', 'x4 x2 x2', 'r4 r4', 'x2 x2 x4', 'r4 r4', 'x8'],
        say: 'cắc',
      },
    ],
  },
  {
    id: 'tiet-tau-3',
    title: 'Tiết tấu: nhịp 3 phách',
    credit: 'Bài tập tiết tấu – vonhac',
    preset: 'lop2',
    timeSig: '3/4',
    key: 'C',
    bpm: 84,
    melody: [],
    bars: 8,
    rows: [
      {
        instrument: 'song-loan',
        bars: [
          'x4 x4 x4',
          'x2 x2 x4 x4',
          'x4 x2 x2 x4',
          'x12',
          'x4 x4 x4',
          'x2 x2 x2 x2 x4',
          'x8 r4',
          'x12',
        ],
        say: true,
      },
      { instrument: 'trong', bars: 'x4 r8' },
    ],
  },
  {
    id: 'tiet-tau-4',
    title: 'Tiết tấu: nhịp 4 phách',
    credit: 'Bài tập tiết tấu – vonhac',
    preset: 'lop3',
    timeSig: '4/4',
    key: 'C',
    bpm: 88,
    melody: [],
    bars: 8,
    rows: [
      {
        instrument: 'thanh-phach',
        bars: [
          'x4 x4 x4 x4',
          'x2 x2 x4 x8',
          'x4 x4 x8',
          'x16',
          'x6 x2 x4 x4',
          'x1 x1 x1 x1 x4 x8',
          'x4 r4 x8',
          'x16',
        ],
        say: true,
      },
      { instrument: 'trong', bars: 'x4 r4 x4 r4' },
    ],
  },
  {
    id: 'mua-lan-le-hoi',
    title: 'Múa lân lễ hội',
    credit: 'Nhịp trống múa lân · Lễ hội Việt Nam',
    preset: 'lop1',
    timeSig: '2/4',
    key: 'C',
    bpm: 104,
    melody: [],
    bars: 8,
    rows: [
      {
        instrument: 'trong',
        bars: ['x4 x4', 'r4 x4', 'x4 x4', 'r4 x4', 'x2 x2 x4', 'r4 x4', 'x2 x2 x2 x2', 'x8'],
        say: 'bùng',
      },
      {
        instrument: 'song-loan',
        bars: ['r4 r4', 'x4 r4', 'r4 r4', 'x4 r4', 'r4 r4', 'x4 r4', 'r4 r4', 'x4 r4'],
        say: 'choang',
      },
    ],
  },
]

const freeze = <T>(o: T): T => {
  if (o && typeof o === 'object') {
    for (const v of Object.values(o)) freeze(v)
    Object.freeze(o)
  }
  return o
}

/** All the examples, in the order the panel shows them (frozen: copy before opening). */
export const EXAMPLES: readonly ExamplePiece[] = Object.freeze(
  SOURCES.map((src) => ({
    id: src.id,
    title: src.title,
    credit: src.credit,
    score: freeze(build(src)),
  })),
)

/** A fresh, editable copy of an example's score. */
export function copyOfExample(id: string): Score | null {
  const ex = EXAMPLES.find((e) => e.id === id)
  return ex ? structuredClone(ex.score) : null
}
