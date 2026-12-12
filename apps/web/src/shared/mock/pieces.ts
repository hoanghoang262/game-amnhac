import { createPiece, makeNote, type Piece } from '@vonhac/core'

type Spec = [midi: number | null, ticks: 1 | 2 | 4]

/** Short 2/4 pieces (Lớp 2 staff) used as "submitted notebook pages" in the prototype. */
function piece(measures: Spec[][], tag: string, sig: '2/4' | '3/4' = '2/4'): Piece {
  const base = createPiece(sig, measures.length)
  return {
    ...base,
    measures: measures.map((m, mi) =>
      m.map(([midi, ticks], i) => makeNote(midi, ticks, `${tag}-${mi}-${i}`)),
    ),
  }
}

export const SAMPLE_PIECES: Piece[] = [
  piece(
    [
      [
        [60, 2],
        [64, 2],
      ],
      [[67, 4]],
      [
        [69, 2],
        [67, 2],
      ],
      [
        [64, 2],
        [null, 2],
      ],
    ],
    'a',
  ),
  piece(
    [
      [
        [64, 2],
        [64, 2],
      ],
      [
        [65, 1],
        [67, 1],
        [69, 2],
      ],
      [
        [67, 2],
        [64, 2],
      ],
      [[60, 4]],
    ],
    'b',
  ),
  piece(
    [
      [
        [67, 2],
        [67, 2],
      ],
      [
        [69, 2],
        [71, 2],
      ],
      [[72, 4]],
      [
        [67, 2],
        [null, 2],
      ],
    ],
    'c',
  ),
]

/** Lớp 1: bead strings (8 measures of 2 quarter notes). */
const BEADS: Piece[] = [
  piece(
    [
      [
        [60, 2],
        [64, 2],
      ],
      [
        [67, 2],
        [64, 2],
      ],
      [
        [65, 2],
        [69, 2],
      ],
      [
        [67, 2],
        [64, 2],
      ],
      [
        [62, 2],
        [65, 2],
      ],
      [
        [64, 2],
        [67, 2],
      ],
      [
        [62, 2],
        [71, 2],
      ],
      [
        [72, 2],
        [null, 2],
      ],
    ],
    'bead-a',
  ),
  piece(
    [
      [
        [64, 2],
        [64, 2],
      ],
      [
        [65, 2],
        [67, 2],
      ],
      [
        [69, 2],
        [67, 2],
      ],
      [
        [64, 2],
        [60, 2],
      ],
      [
        [62, 2],
        [64, 2],
      ],
      [
        [65, 2],
        [62, 2],
      ],
      [
        [64, 2],
        [60, 2],
      ],
      [
        [60, 2],
        [null, 2],
      ],
    ],
    'bead-b',
  ),
]
/** Lớp 3: nhịp 3/4. */
const WALTZ: Piece[] = [
  piece(
    [
      [
        [60, 2],
        [64, 2],
        [67, 2],
      ],
      [
        [72, 4],
        [67, 2],
      ],
      [
        [65, 1],
        [67, 1],
        [69, 1],
        [67, 1],
        [64, 2],
      ],
      [
        [62, 2],
        [60, 4],
      ],
    ],
    'w-a',
    '3/4',
  ),
  piece(
    [
      [
        [67, 2],
        [65, 2],
        [64, 2],
      ],
      [
        [62, 4],
        [64, 2],
      ],
      [
        [65, 2],
        [67, 2],
        [69, 2],
      ],
      [
        [67, 4],
        [null, 2],
      ],
    ],
    'w-b',
    '3/4',
  ),
]

export type SampleKind = { level: 1 | 2 | 3; piece: Piece }
/** A sample paper for a class grade; `i` picks one of a few variants. */
export function samplePaper(grade: 1 | 2 | 3, i: number): SampleKind {
  if (grade === 1)
    return { level: 1, piece: BEADS[i % BEADS.length] ?? (SAMPLE_PIECES[0] as Piece) }
  if (grade === 3)
    return { level: 3, piece: WALTZ[i % WALTZ.length] ?? (SAMPLE_PIECES[0] as Piece) }
  return { level: 2, piece: SAMPLE_PIECES[i % SAMPLE_PIECES.length] ?? (SAMPLE_PIECES[0] as Piece) }
}
