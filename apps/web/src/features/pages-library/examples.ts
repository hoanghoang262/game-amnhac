import type { NotebookPage, Ticks } from '@vonhac/core'
import { createPiece, makeNote, type Piece } from '@vonhac/core'

type Spec = [midi: number | null, ticks: Ticks]

function pieceOf(sig: '2/4' | '3/4', measures: Spec[][]): Piece {
  const base = createPiece(sig, measures.length)
  return {
    ...base,
    measures: measures.map((m, mi) =>
      m.map(([midi, ticks], i) =>
        makeNote(midi, ticks, `ex-${sig === '2/4' ? 'a' : 'b'}${mi}-${i}`),
      ),
    ),
  }
}

export interface ExamplePage {
  id: string
  /** Short description shown in the pages list. */
  blurb: string
  page: NotebookPage
}

/** Three short original example pages, one per level. Never written to storage by autosave. */
export const EXAMPLES: readonly ExamplePage[] = [
  {
    id: 'example-1',
    blurb: 'Lớp 1 · chuỗi hạt nhạc',
    page: {
      title: 'Bài mẫu: Chuỗi hạt cầu vồng',
      level: 1,
      bpm: 76,
      piece: pieceOf('2/4', [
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
      ]),
    },
  },
  {
    id: 'example-2',
    blurb: 'Lớp 2 · khuông nhạc, nhịp 2/4',
    page: {
      title: 'Bài mẫu: Bước chân nhỏ',
      level: 2,
      bpm: 80,
      piece: pieceOf('2/4', [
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
      ]),
    },
  },
  {
    id: 'example-3',
    blurb: 'Lớp 3 · khuông nhạc, nhịp 3/4',
    page: {
      title: 'Bài mẫu: Điệu nhảy nhỏ',
      level: 3,
      bpm: 88,
      piece: pieceOf('3/4', [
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
      ]),
    },
  },
]
